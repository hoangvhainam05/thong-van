"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, Search } from "lucide-react";
import { api, loadToken, resolveUrl } from "@/lib/api";
import { useStore } from "@/lib/store";
import ChatConversationMenu from "@/components/ChatConversationMenu";
import ChatMessageItem from "@/components/ChatMessageItem";
import ChatComposer from "@/components/ChatComposer";

const timeLabel = (value) => value ? new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "";
const dateLabel = (value) => value ? new Date(value).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : "";
const sameMessages = (current, next) => current.length === next.length && current.every((item, index) =>
  String(item.id) === String(next[index]?.id) && item.body === next[index]?.body && item.editedAt === next[index]?.editedAt);

export default function StaffMessagesPage() {
  const { user } = useStore();
  const [threads, setThreads] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sendingRef = useRef(false);
  const socketRef = useRef(null);
  const listRef = useRef(null);
  const deletedMessageIdsRef = useRef(new Set());
  const token = loadToken();

  useEffect(() => () => { if (imagePreview) URL.revokeObjectURL(imagePreview); }, [imagePreview]);
  useEffect(() => { setImageFile(null); setImagePreview(""); }, [selected?.customerId]);

  const loadThreads = useCallback(async () => {
    try { setThreads(await api("/api/chat/threads", { token })); }
    catch (e) { setError(e.message); }
  }, [token]);

  const loadMessages = useCallback(async (customerId, refreshSidebar = true) => {
    try { const next = await api(`/api/chat/messages?customerId=${customerId}`, { token }); const visible = (next || []).filter((item) => !deletedMessageIdsRef.current.has(String(item.id))); setMessages((current) => sameMessages(current, visible) ? current : visible); setError(""); if (refreshSidebar) await loadThreads(); }
    catch (e) { setError(e.message); }
  }, [token, loadThreads]);

  useEffect(() => { loadThreads(); const interval = setInterval(loadThreads, 12000); return () => clearInterval(interval); }, [loadThreads]);

  useEffect(() => {
    if (!selected) return;
    loadMessages(selected.customerId);
    const refreshInterval = setInterval(() => {
      if (socketRef.current?.readyState !== WebSocket.OPEN) loadMessages(selected.customerId, false);
    }, 15000);
    const socketUrl = new URL(resolveUrl("/api/chat/socket"), window.location.href);
    socketUrl.protocol = socketUrl.protocol === "https:" ? "wss:" : "ws:";
    let disposed = false;
    let reconnectTimer;
    let reconnectDelay = 1500;
    let activeSocket = null;
    const scheduleReconnect = () => {
      if (disposed) return;
      reconnectTimer = setTimeout(connect, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 30000);
    };
    const connect = () => {
      if (disposed) return;
      let socket;
      try { socket = new WebSocket(socketUrl.toString(), ["thongvan-chat", `bearer.${token}`]); }
      catch { scheduleReconnect(); return; }
      activeSocket = socket;
      socketRef.current = socket;
      socket.addEventListener("open", () => { reconnectDelay = 1500; });
      socket.addEventListener("open", () => socket.send(JSON.stringify({ type: "subscribe", customerId: selected.customerId })));
      socket.addEventListener("message", (event) => {
        try { const payload = JSON.parse(event.data); if (payload.type === "message") { if (!deletedMessageIdsRef.current.has(String(payload.message.id))) setMessages((current) => current.some((item) => String(item.id) === String(payload.message.id)) ? current : [...current, payload.message]); if (payload.message.senderRole === "CUSTOMER") api("/api/chat/read", { method: "POST", token, body: { customerId: selected.customerId } }).then(loadThreads); else loadThreads(); } if (payload.type === "message_updated") setMessages((current) => current.map((item) => String(item.id) === String(payload.message.id) ? payload.message : item)); if (payload.type === "message_deleted") { deletedMessageIdsRef.current.add(String(payload.id)); setMessages((current) => current.filter((item) => String(item.id) !== String(payload.id))); } if (payload.type === "subscribed") loadMessages(payload.customerId); if (payload.type === "error") setError(payload.message); }
        catch {}
      });
      socket.addEventListener("close", () => { if (socketRef.current === socket) socketRef.current = null; scheduleReconnect(); });
      socket.addEventListener("error", () => socket.close());
    };
    connect();
    return () => { disposed = true; clearInterval(refreshInterval); if (reconnectTimer) clearTimeout(reconnectTimer); activeSocket?.close(); if (socketRef.current === activeSocket) socketRef.current = null; };
  }, [selected?.customerId, token, loadMessages, loadThreads]);

  useEffect(() => { if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; }, [messages]);

  async function sendMessage(event) {
    event.preventDefault(); const body = draft.trim(); if ((!body && !imageFile) || !selected || busy || sendingRef.current) return;
    sendingRef.current = true; setBusy(true); setError("");
    try {
      let saved;
      if (imageFile) {
        const form = new FormData();
        form.append("image", imageFile);
        form.append("body", body);
        form.append("customerId", String(selected.customerId));
        saved = await api("/api/chat/messages/image", { method: "POST", token, body: form });
      } else saved = await api("/api/chat/messages", { method: "POST", token, body: { body, customerId: selected.customerId } });
      setMessages((current) => current.some((item) => item.id === saved.id) ? current : [...current, saved]); setDraft(""); setImageFile(null); setImagePreview(""); await loadThreads();
    }
    catch (e) { setError(e.message); }
    finally { sendingRef.current = false; setBusy(false); }
  }

  function selectImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!new Set(["image/jpeg", "image/png", "image/webp"]).has(file.type) || file.size > 5 * 1024 * 1024) {
      setError("Chọn ảnh JPEG, PNG hoặc WebP tối đa 5 MB.");
      return;
    }
    setError("");
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  }

  function removeSelectedImage() { setImageFile(null); setImagePreview(""); }

  async function clearConversation() {
    if (!selected) return;
    setError("");
    try { await api("/api/chat/clear", { method: "POST", token, body: { customerId: selected.customerId } }); setMessages([]); await loadThreads(); }
    catch (e) { setError(e.message || "Chưa xóa được đoạn chat."); }
  }

  function updateMessage(updated) { setMessages((current) => current.map((item) => String(item.id) === String(updated.id) ? updated : item)); }
  function removeMessage(id) { deletedMessageIdsRef.current.add(String(id)); setMessages((current) => current.filter((item) => String(item.id) !== String(id))); }

  const visibleThreads = threads.filter((thread) => `${thread.customerName} ${thread.phone}`.toLowerCase().includes(query.toLowerCase()));
  return <main className="staff-messages-page">
    <div className="staff-messages-title"><div><span className="eyebrow">HỖ TRỢ</span><h1>Tin nhắn khách hàng</h1><p>Nhân viên bán hàng và hỗ trợ cùng tiếp nhận trong một hộp thư.</p></div><span className="staff-message-count">{threads.length} cuộc trò chuyện</span></div>
    <div className="staff-chat-workspace">
      <aside className="staff-chat-inbox"><div className="staff-inbox-heading"><strong>Khách hàng</strong><span>{threads.length}</span></div><label className="staff-inbox-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm tên hoặc số điện thoại" /></label>
        {visibleThreads.length ? visibleThreads.map((thread) => <button key={thread.customerId} className={`staff-thread ${selected?.customerId === thread.customerId ? "active" : ""}`} onClick={() => setSelected(thread)}><span className="staff-avatar-wrap"><span className="staff-thread-avatar">{thread.customerName?.slice(0, 1) || "K"}</span>{Number(thread.unread) > 0 && <span className="staff-thread-dot" aria-label="Có tin nhắn mới" />}</span><span className="staff-thread-copy"><strong>{thread.customerName}</strong><small>{thread.lastSender}: {thread.lastMessage}</small></span><time>{dateLabel(thread.lastSentAt)}</time></button>) : <div className="staff-inbox-empty">Chưa có tin nhắn mới.</div>}
      </aside>
      <section className="staff-chat-room">{selected ? <><header className="staff-room-head"><span className="staff-thread-avatar">{selected.customerName?.slice(0, 1) || "K"}</span><div><strong>{selected.customerName}</strong><small>{selected.phone}</small></div><ChatConversationMenu onClear={clearConversation} /></header><div className="staff-room-messages" ref={listRef} aria-live="polite">{messages.map((message) => <ChatMessageItem key={message.id} message={message} token={token} mine={Number(message.senderId) === Number(user?.id)} senderLabel={message.senderRole === "CUSTOMER" ? message.senderName : `${message.senderName} · Nhân viên`} onUpdated={updateMessage} onDeleted={removeMessage} />)}{!messages.length && <div className="staff-room-empty">Bắt đầu cuộc trò chuyện với {selected.customerName}.</div>}</div>{error && <div className="support-chat-error" role="status">{error}</div>}<ChatComposer draft={draft} setDraft={setDraft} imageFile={imageFile} imagePreview={imagePreview} onImageChange={selectImage} onRemoveImage={removeSelectedImage} onSubmit={sendMessage} busy={busy} placeholder="Trả lời khách hàng..." /></> : <div className="staff-room-placeholder"><MessageCircle size={34} /><strong>Chọn một khách hàng</strong><p>Các tin nhắn của đội ngũ hỗ trợ sẽ hiện chung trong cuộc trò chuyện này.</p></div>}</section>
    </div>
  </main>;
}

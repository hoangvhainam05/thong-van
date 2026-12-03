"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, MessageCircle, X, Sparkles } from "lucide-react";
import { useStore } from "@/lib/store";
import { api, loadToken, resolveUrl } from "@/lib/api";
import ChatConversationMenu from "./ChatConversationMenu";
import ChatMessageItem from "./ChatMessageItem";
import ChatComposer from "./ChatComposer";
import ShoppingAssistant from "./ShoppingAssistant";

const STAFF = new Set(["ADMIN", "MANAGER", "SALES"]);
const zaloUrl = process.env.NEXT_PUBLIC_ZALO_URL || "https://zalo.me/0376535333";
const MAX_CHAT_IMAGE_BYTES = 5 * 1024 * 1024;

async function optimizeChatImage(file) {
  if (file.size <= 700 * 1024 || typeof createImageBitmap !== "function") return file;

  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { return file; }
  try {
    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 1.2 * 1024 * 1024) return file;

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const toWebp = (quality) => new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
    let quality = 0.82;
    let compressed = await toWebp(quality);
    while (compressed && compressed.size > 1.2 * 1024 * 1024 && quality > 0.62) {
      quality -= 0.1;
      compressed = await toWebp(quality);
    }
    if (!compressed || compressed.type !== "image/webp" || compressed.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, "") || "chat-image";
    return new File([compressed], `${baseName}.webp`, { type: "image/webp", lastModified: file.lastModified });
  } finally {
    bitmap.close?.();
  }
}

const sameMessages = (current, next) => current.length === next.length && current.every((item, index) =>
  String(item.id) === String(next[index]?.id) && item.body === next[index]?.body && item.editedAt === next[index]?.editedAt);

export default function SupportChat() {
  const { user } = useStore();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [imageOriginalSize, setImageOriginalSize] = useState(0);
  const [imagePreview, setImagePreview] = useState("");
  const [processingImage, setProcessingImage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const sendingRef = useRef(false);
  const socketRef = useRef(null);
  const listRef = useRef(null);
  const deletedMessageIdsRef = useRef(new Set());
  const openRef = useRef(open);
  openRef.current = open;
  const isStaff = STAFF.has(user?.role);
  const hideWidget = ["/admin", "/driver", "/login", "/register", "/forgot-password"].some((route) => pathname === route || pathname?.startsWith(`${route}/`));

  useEffect(() => () => { if (imagePreview) URL.revokeObjectURL(imagePreview); }, [imagePreview]);

  useEffect(() => {
    if (!user || (!isStaff && user.role !== "CUSTOMER")) return;
    let live = true;
    const token = loadToken();
    const refreshUnread = () => api("/api/chat/unread", { token }).then((result) => { if (live) setUnreadCount(Number(result?.count || 0)); }).catch(() => {});
    refreshUnread();
    const interval = setInterval(refreshUnread, 15000);
    if (isStaff || !token) return () => { live = false; clearInterval(interval); };
    const wsUrl = new URL(resolveUrl("/api/chat/socket"), window.location.href);
    wsUrl.protocol = wsUrl.protocol === "https:" ? "wss:" : "ws:";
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
      try { socket = new WebSocket(wsUrl.toString(), ["thongvan-chat", `bearer.${token}`]); }
      catch { scheduleReconnect(); return; }
      activeSocket = socket;
      socketRef.current = socket;
      socket.addEventListener("open", () => { reconnectDelay = 1500; });
      socket.addEventListener("message", (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === "message") {
          if (openRef.current) setMessages((current) => current.some((item) => item.id === payload.message.id) ? current : [...current, payload.message]);
          if (payload.message.senderRole !== "CUSTOMER") {
            if (openRef.current) api("/api/chat/read", { method: "POST", token, body: {} }).catch(() => {});
            else setUnreadCount((count) => count + 1);
          }
        }
        if (payload.type === "message_updated") setMessages((current) => current.map((item) => String(item.id) === String(payload.message.id) ? payload.message : item));
        if (payload.type === "message_deleted") {
          deletedMessageIdsRef.current.add(String(payload.id));
          setMessages((current) => current.filter((item) => String(item.id) !== String(payload.id)));
        }
        if (payload.type === "ready" && openRef.current) api("/api/chat/messages", { token }).then((items) => setMessages((current) => { const ids = new Set(current.map((item) => item.id)); return [...current, ...(items || []).filter((item) => !ids.has(item.id))]; })).catch(() => {});
        if (payload.type === "error") setError(payload.message);
      } catch {}
      });
      socket.addEventListener("close", () => {
        if (socketRef.current === socket) socketRef.current = null;
        scheduleReconnect();
      });
      socket.addEventListener("error", () => socket.close());
    };
    if (!isStaff && token) connect();
    return () => { live = false; disposed = true; clearInterval(interval); if (reconnectTimer) clearTimeout(reconnectTimer); activeSocket?.close(); if (socketRef.current === activeSocket) socketRef.current = null; };
  }, [user?.id, user?.role, isStaff]);

  useEffect(() => {
    if (!open || !user || isStaff) return;
    let live = true;
    const refresh = () => api("/api/chat/messages", { token: loadToken() }).then((items) => { if (live) { const next = (items || []).filter((item) => !deletedMessageIdsRef.current.has(String(item.id))); setMessages((current) => sameMessages(current, next) ? current : next); setUnreadCount(0); } }).catch((e) => { if (live) setError(e.message); });
    refresh();
    const interval = setInterval(() => {
      if (socketRef.current?.readyState !== WebSocket.OPEN) refresh();
    }, 15000);
    return () => { live = false; clearInterval(interval); };
  }, [open, user?.id, isStaff]);

  useEffect(() => { if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; }, [messages, open]);

  async function sendMessage(event) {
    event.preventDefault();
    const body = draft.trim();
    if ((!body && !imageFile) || busy || processingImage || sendingRef.current) return;
    sendingRef.current = true; setBusy(true); setError("");
    try {
      let saved;
      if (imageFile) {
        const form = new FormData();
        form.append("image", imageFile);
        form.append("body", body);
        saved = await api("/api/chat/messages/image", { method: "POST", token: loadToken(), body: form });
      } else saved = await api("/api/chat/messages", { method: "POST", token: loadToken(), body: { body } });
      setMessages((current) => current.some((item) => item.id === saved.id) ? current : [...current, saved]);
      setUnreadCount(0);
      setDraft("");
      setImageFile(null);
      setImageOriginalSize(0);
      setImagePreview("");
    } catch (e) { setError(e.message || "Chưa gửi được tin nhắn."); }
    finally { sendingRef.current = false; setBusy(false); }
  }

  async function selectImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!new Set(["image/jpeg", "image/png", "image/webp"]).has(file.type) || file.size > 20 * 1024 * 1024) {
      setError("Chọn ảnh JPEG, PNG hoặc WebP tối đa 20 MB để hệ thống tối ưu trước khi gửi.");
      return;
    }
    setError("");
    setImageFile(null);
    setImageOriginalSize(file.size);
    setImagePreview("");
    setProcessingImage(true);
    try {
      const optimized = await optimizeChatImage(file);
      if (optimized.size > MAX_CHAT_IMAGE_BYTES) throw new Error("Ảnh sau khi tối ưu vẫn lớn hơn 5 MB. Hãy chọn ảnh khác.");
      setImageFile(optimized);
      setImagePreview(URL.createObjectURL(optimized));
    } catch (e) {
      setImageOriginalSize(0);
      setError(e.message || "Chưa tối ưu được ảnh. Hãy thử chọn ảnh khác.");
    } finally {
      setProcessingImage(false);
    }
  }

  function removeSelectedImage() { setImageFile(null); setImageOriginalSize(0); setImagePreview(""); }

  async function clearConversation() {
    setError("");
    try { await api("/api/chat/clear", { method: "POST", token: loadToken(), body: {} }); setMessages([]); setUnreadCount(0); }
    catch (e) { setError(e.message || "Chưa xóa được đoạn chat."); }
  }

  const closeAssistant = useCallback(() => setAssistantOpen(false), []);

  function updateMessage(updated) { setMessages((current) => current.map((item) => String(item.id) === String(updated.id) ? updated : item)); }
  function removeMessage(id) { deletedMessageIdsRef.current.add(String(id)); setMessages((current) => current.filter((item) => String(item.id) !== String(id))); }

  return (
    <>
      {!hideWidget && <div className={`support-float-actions ${open || assistantOpen ? "is-hidden" : ""}`}>
        <a className="support-zalo-button" href={zaloUrl} target="_blank" rel="noreferrer" aria-label="Mở Zalo để liên hệ">
          <img className="support-zalo-logo" src="/zalo-logo.png" alt="" aria-hidden="true" />
        </a>
        <button className="assistant-launch-button" type="button" onClick={() => { setOpen(false); setAssistantOpen(true); }} aria-label="Mở trợ lý tư vấn mua hàng" aria-expanded={assistantOpen}>
          <Sparkles size={24} aria-hidden="true" />
        </button>
        {(user?.role === "CUSTOMER" || isStaff || !user) && <button className="support-chat-button" type="button" onClick={() => { setAssistantOpen(false); setOpen((value) => !value); }} aria-label={`${unreadCount ? "Có tin nhắn mới. " : ""}${open ? "Đóng tin nhắn hỗ trợ" : "Mở tin nhắn hỗ trợ"}`} aria-expanded={open}>
          {unreadCount > 0 && <span className="support-unread-dot" aria-label="Có tin nhắn mới" />} {open ? <X size={23} aria-hidden="true" /> : <MessageCircle size={23} aria-hidden="true" />}
        </button>}
      </div>}
      {!hideWidget && <ShoppingAssistant
        open={assistantOpen}
        onClose={closeAssistant}
        canChatStaff={user?.role === "CUSTOMER"}
        zaloUrl={zaloUrl}
        onHandoff={() => { setAssistantOpen(false); setOpen(true); }}
      />}
      {open && !hideWidget && <section className="support-chat-panel" aria-label="Tin nhắn hỗ trợ">
        <header className="support-chat-head"><div><strong>{isStaff ? "Hỗ trợ khách hàng" : "Chat với Thông Vân"}</strong><small>{isStaff ? "Mở hộp thư để chọn khách hàng" : user ? "Nhân viên hỗ trợ sẽ phản hồi sớm" : "Đăng nhập để nhắn với nhân viên"}</small></div>{!isStaff && user && <ChatConversationMenu onClear={clearConversation} />}<button type="button" onClick={() => setOpen(false)} aria-label="Đóng"><X size={20} /></button></header>
        {isStaff ? <div className="support-staff-shortcut"><p>Nhân viên dùng chung hộp thư, có thể tiếp nhận và trả lời tin nhắn từ đây.</p><Link href="/admin/messages" onClick={() => setOpen(false)}>Mở hộp thư khách hàng <ExternalLink size={15} /></Link></div> : !user ? <div className="support-chat-guest"><MessageCircle size={28} aria-hidden="true" /><p>Đăng nhập hoặc tạo tài khoản khách hàng để trò chuyện với nhân viên Thông Vân.</p><div><Link href={`/login?next=${encodeURIComponent(pathname || "/")}`} onClick={() => setOpen(false)}>Đăng nhập</Link><Link href="/register" onClick={() => setOpen(false)}>Tạo tài khoản</Link></div></div> : <>
          <div className="support-chat-messages" ref={listRef} aria-live="polite">
            {messages.length === 0 && <div className="support-chat-empty"><MessageCircle size={25} /><p>Chào {user?.name?.split(" ").at(-1) || "bạn"}! Bạn cần Thông Vân hỗ trợ gì?</p></div>}
            {messages.map((message) => <ChatMessageItem key={message.id} message={message} token={loadToken()} mine={Number(message.senderId) === Number(user?.id)} senderLabel={message.senderRole !== "CUSTOMER" ? message.senderName : ""} onUpdated={updateMessage} onDeleted={removeMessage} />)}
          </div>
          {error && <div className="support-chat-error" role="status">{error}</div>}
          <ChatComposer draft={draft} setDraft={setDraft} imageFile={imageFile} imagePreview={imagePreview} imageOriginalSize={imageOriginalSize} processingImage={processingImage} onImageChange={selectImage} onRemoveImage={removeSelectedImage} onSubmit={sendMessage} busy={busy} placeholder="Nhập tin nhắn..." />
        </>}
      </section>}
    </>
  );
}

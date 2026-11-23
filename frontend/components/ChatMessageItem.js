"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";

const timeLabel = (value) => value ? new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "";

export default function ChatMessageItem({ message, mine, token, onUpdated, onDeleted, senderLabel }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.body || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [imageOpen, setImageOpen] = useState(false);
  const pressTimer = useRef(null);
  const imageTriggerRef = useRef(null);
  const imageCloseRef = useRef(null);

  useEffect(() => {
    if (!imageOpen) return undefined;
    const closeOnEscape = (event) => { if (event.key === "Escape") setImageOpen(false); };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    imageCloseRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
      imageTriggerRef.current?.focus();
    };
  }, [imageOpen]);

  function openMenu(event) {
    if (!mine) return;
    event.preventDefault();
    setMenuOpen(true);
  }
  function startPress() {
    if (!mine) return;
    pressTimer.current = window.setTimeout(() => setMenuOpen(true), 480);
  }
  function clearPress() {
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
  }
  async function saveEdit(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || body === message.body || busy) { if (body === message.body) setEditing(false); return; }
    setBusy(true); setError("");
    try { const updated = await api(`/api/chat/messages/${message.id}`, { method: "PATCH", token, body: { body } }); onUpdated(updated); setEditing(false); }
    catch (e) { setError(e.message || "Chưa sửa được tin nhắn."); }
    finally { setBusy(false); }
  }
  async function deleteMessage() {
    setMenuOpen(false); setBusy(true); setError("");
    try { await api(`/api/chat/messages/${message.id}`, { method: "DELETE", token }); onDeleted(message.id); }
    catch (e) { setError(e.message || "Chưa xóa được tin nhắn."); }
    finally { setBusy(false); }
  }

  return <article className={`support-message ${mine ? "mine" : "theirs"}`} onContextMenu={openMenu} onTouchStart={startPress} onTouchEnd={clearPress} onTouchMove={clearPress} onTouchCancel={clearPress}>
    {senderLabel && <div className="support-message-name">{senderLabel}{message.editedAt && <span className="support-message-edited"> · Đã sửa</span>}</div>}
    {editing ? <form className="support-message-edit" onSubmit={saveEdit}><textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={4000} aria-label="Sửa nội dung tin nhắn" autoFocus /><div><button type="button" aria-label="Hủy sửa" onClick={() => { setEditing(false); setDraft(message.body); }}><X size={16} /></button><button type="submit" aria-label="Lưu tin nhắn" disabled={busy || !draft.trim()}><Check size={16} /></button></div></form> : <>
      {message.attachmentUrl && <button ref={imageTriggerRef} className="support-message-image-link" type="button" onClick={() => setImageOpen(true)} aria-label="Mở ảnh đính kèm" aria-haspopup="dialog">
        <img className="support-message-image" src={message.attachmentUrl} alt="Ảnh được đính kèm trong tin nhắn" loading="lazy" />
      </button>}
      {!!message.body && <p>{message.body}{message.editedAt && !senderLabel && <span className="support-message-edited"> · Đã sửa</span>}</p>}
    </>}
    {!editing && <time>{timeLabel(message.sentAt)}</time>}
    {menuOpen && mine && !editing && <div className="support-message-menu" role="menu" onClick={(event) => event.stopPropagation()}><button type="button" role="menuitem" onClick={() => { setDraft(message.body); setEditing(true); setMenuOpen(false); }}><Pencil size={14} />Sửa tin nhắn</button><button type="button" role="menuitem" disabled={busy} onClick={deleteMessage}><Trash2 size={14} />Xóa cho mọi người</button><button type="button" role="menuitem" className="chat-menu-cancel" onClick={() => setMenuOpen(false)}>Đóng</button></div>}
    {imageOpen && <div className="chat-image-lightbox" role="dialog" aria-modal="true" aria-label="Xem ảnh đính kèm" onMouseDown={(event) => { if (event.target === event.currentTarget) setImageOpen(false); }} onClick={(event) => event.stopPropagation()}>
      <button ref={imageCloseRef} className="chat-image-lightbox-close" type="button" onClick={() => setImageOpen(false)} aria-label="Đóng ảnh"><X size={24} /></button>
      <img src={message.attachmentUrl} alt="Ảnh đính kèm được phóng to" />
    </div>}
    {error && <span className="support-message-action-error" role="status">{error}</span>}
    {busy && !editing && <span className="support-message-busy" aria-live="polite">Đang lưu…</span>}
  </article>;
}

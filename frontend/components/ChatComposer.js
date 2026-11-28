"use client";

import { ImagePlus, LoaderCircle, Send, X } from "lucide-react";

export default function ChatComposer({ draft, setDraft, imageFile, imagePreview, imageOriginalSize, processingImage, onImageChange, onRemoveImage, onSubmit, busy, placeholder }) {
  return <form className="support-chat-compose" onSubmit={onSubmit}>
    {processingImage && <div className="chat-image-processing" role="status">Đang tối ưu ảnh để gửi nhanh hơn…</div>}
    {imageFile && <div className="chat-attachment-preview">
      <img src={imagePreview} alt="Xem trước ảnh đính kèm" />
      <span><strong>Ảnh đính kèm</strong><small>{imageFile.name} · {Math.max(1, Math.round(imageFile.size / 1024))} KB{imageOriginalSize > imageFile.size ? ` (đã nén từ ${Math.max(1, Math.round(imageOriginalSize / 1024))} KB)` : ""}</small></span>
      <button type="button" disabled={busy} onClick={onRemoveImage} aria-label="Bỏ ảnh đính kèm"><X size={16} /></button>
    </div>}
    <div className="support-chat-compose-row">
      <label className="chat-attach-button" title="Đính kèm ảnh" aria-label="Đính kèm ảnh">
        <ImagePlus size={19} />
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onImageChange} disabled={busy} aria-label="Chọn ảnh đính kèm" />
      </label>
      <input disabled={busy} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={placeholder} maxLength={4000} aria-label="Nội dung tin nhắn" />
      <button type="submit" disabled={busy || processingImage || (!draft.trim() && !imageFile)} aria-label={processingImage ? "Đang tối ưu ảnh" : busy ? "Đang gửi tin nhắn" : "Gửi tin nhắn"}>{busy ? <LoaderCircle size={18} className="chat-send-spinner" aria-hidden="true" /> : <Send size={18} />}</button>
    </div>
  </form>;
}

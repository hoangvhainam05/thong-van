"use client";

import { useEffect, useRef, useState } from "react";
import { MoreVertical, Trash2 } from "lucide-react";

export default function ChatConversationMenu({ onClear, disabled = false }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return <div className="chat-conversation-menu" ref={rootRef}>
    <button className="chat-more-button" type="button" aria-label="Tùy chọn đoạn chat" aria-haspopup="menu" aria-expanded={open} disabled={disabled} onClick={() => setOpen((value) => !value)}><MoreVertical size={19} /></button>
    {open && <div className="chat-more-popover" role="menu"><button type="button" role="menuitem" onClick={async () => { setOpen(false); await onClear?.(); }}><Trash2 size={15} />Xóa đoạn chat ở phía tôi</button></div>}
  </div>;
}

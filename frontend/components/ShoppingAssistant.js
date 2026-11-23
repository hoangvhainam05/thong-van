"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Headset, PackageSearch, RotateCcw, Scale, Search, Send, Sparkles, X } from "lucide-react";
import { api } from "@/lib/api";
import { vnd } from "@/lib/format";

// Hội thoại chỉ lưu trong phiên của tab (sessionStorage); backend không lưu nội dung.
const SESSION_KEY = "tv_assistant_session_v1";
const MAX_SENT_TURNS = 12;
const MAX_INPUT = 800;

const STARTERS = [
  { icon: Search, label: "Tìm sản phẩm theo tên/model", text: "Shop có mẫu " },
  { icon: Sparkles, label: "Tư vấn theo nhu cầu", text: "Tư vấn giúp mình chọn " },
  { icon: Scale, label: "So sánh sản phẩm", text: "So sánh giúp mình " },
];

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function loadSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => item && !item.pending) : [];
  } catch {
    return [];
  }
}

function saveSession(messages) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(messages.filter((item) => !item.pending).slice(-40))); } catch {}
}

export default function ShoppingAssistant({ open, onClose, onHandoff, canChatStaff, zaloUrl }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (!open || loadedRef.current) return;
    loadedRef.current = true;
    setMessages(loadSession());
    api("/api/assistant/status").then((status) => setMode(status?.aiEnabled ? "ai" : "search")).catch(() => {});
  }, [open]);

  useEffect(() => { if (loadedRef.current) saveSession(messages); }, [messages]);
  useEffect(() => { if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; }, [messages, open]);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 60); }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  async function ask(history) {
    const pendingId = newId();
    setBusy(true);
    setMessages([...history, { id: pendingId, role: "assistant", pending: true }]);
    const turns = history
      .filter((item) => !item.error && item.content)
      // Kèm ID các thẻ đã hiện để trợ lý hiểu "mẫu thứ 2", "rẻ hơn", "hãng khác"... ở lượt sau.
      .map((item) => ({
        role: item.role,
        content: item.content,
        ...(item.role === "assistant" && item.products?.length ? { productIds: item.products.map((product) => product.id) } : {}),
      }))
      .slice(-MAX_SENT_TURNS);
    try {
      const result = await api("/api/assistant/chat", { method: "POST", body: { messages: turns } });
      if (result?.mode) setMode(result.mode);
      setMessages([...history, {
        id: result?.requestId || pendingId,
        role: "assistant",
        content: result?.reply || "",
        products: result?.products || [],
        handoff: Boolean(result?.handoffSuggested),
        searchOnly: result?.mode === "search",
      }]);
    } catch (error) {
      setMessages([...history, {
        id: pendingId,
        role: "assistant",
        error: true,
        content: error?.message && !/^Lỗi \d+$/.test(error.message) && error.message !== "Failed to fetch"
          ? error.message
          : "Trợ lý tư vấn tạm thời chưa trả lời được. Bạn thử lại hoặc chat với nhân viên nhé.",
      }]);
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const text = draft.trim().slice(0, MAX_INPUT);
    if (!text || busy) return;
    setDraft("");
    ask([...messages.filter((item) => !item.error), { id: newId(), role: "user", content: text }]);
  }

  function retry() {
    if (busy) return;
    const history = messages.filter((item) => !item.error);
    if (history.at(-1)?.role === "user") ask(history);
  }

  function reset() {
    if (busy) return;
    setMessages([]);
    setDraft("");
    try { sessionStorage.removeItem(SESSION_KEY); } catch {}
    inputRef.current?.focus();
  }

  function applyStarter(text) {
    setDraft(text);
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(text.length, text.length);
    });
  }

  if (!open) return null;

  return (
    <section className="assistant-panel" role="dialog" aria-label="Tư vấn mua hàng">
      <header className="assistant-head">
        <span className="assistant-head-mark" aria-hidden="true"><Sparkles size={18} /></span>
        <div className="assistant-head-copy">
          <strong>Tư vấn mua hàng</strong>
          <small>{mode === "search" ? "Tra cứu nhanh từ kho hàng Thông Vân" : "Trợ lý AI · dựa trên dữ liệu cửa hàng"}</small>
        </div>
        <button type="button" onClick={reset} disabled={busy || !messages.length} aria-label="Làm mới cuộc trò chuyện" title="Làm mới cuộc trò chuyện"><RotateCcw size={17} /></button>
        <button type="button" onClick={onClose} aria-label="Đóng tư vấn"><X size={19} /></button>
      </header>

      <div className="assistant-messages" ref={listRef} aria-live="polite" aria-busy={busy}>
        {messages.length === 0 && (
          <div className="assistant-welcome">
            <p className="assistant-welcome-title">Chào bạn! Mình giúp bạn tìm và chọn sản phẩm phù hợp.</p>
            <p className="assistant-welcome-sub">Hỏi theo tên, mã model, hãng — hoặc kể nhu cầu như “nhà 4 người, khoảng 12 triệu, nên mua tủ lạnh nào?”.</p>
            <div className="assistant-starters">
              {STARTERS.map(({ icon: Icon, label, text }) => (
                <button key={label} type="button" onClick={() => applyStarter(text)}><Icon size={16} />{label}</button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => {
          if (message.role === "user") return <div key={message.id} className="assistant-bubble is-user"><p>{message.content}</p></div>;
          if (message.pending) {
            return (
              <div key={message.id} className="assistant-bubble is-bot is-pending" role="status">
                <span className="assistant-dots" aria-hidden="true"><i /><i /><i /></span>
                <span>Đang tra cứu dữ liệu cửa hàng…</span>
              </div>
            );
          }
          if (message.error) {
            return (
              <div key={message.id} className="assistant-bubble is-bot is-error" role="alert">
                <p>{message.content}</p>
                <div className="assistant-actions">
                  <button type="button" onClick={retry} disabled={busy}><RotateCcw size={14} /> Thử lại</button>
                  <HandoffButton canChatStaff={canChatStaff} onHandoff={onHandoff} zaloUrl={zaloUrl} />
                </div>
              </div>
            );
          }
          return (
            <div key={message.id} className="assistant-bot-turn">
              <div className="assistant-bubble is-bot"><p>{message.content}</p></div>
              {message.products?.length > 0 && (
                <div className="assistant-cards">
                  {message.products.map((product) => <AssistantProductCard key={product.id} product={product} />)}
                </div>
              )}
              {message.handoff && (
                <div className="assistant-actions">
                  <HandoffButton canChatStaff={canChatStaff} onHandoff={onHandoff} zaloUrl={zaloUrl} primary />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <form className="assistant-compose" onSubmit={submit}>
        <div className="assistant-compose-row">
          <input
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Hỏi về sản phẩm, giá, bảo hành…"
            maxLength={MAX_INPUT}
            aria-label="Câu hỏi cho trợ lý tư vấn"
            disabled={busy}
          />
          <button type="submit" disabled={busy || !draft.trim()} aria-label="Gửi câu hỏi"><Send size={18} /></button>
        </div>
        <p className="assistant-disclaimer">
          Câu trả lời dựa trên dữ liệu cửa hàng và có thể chưa đầy đủ.{" "}
          <HandoffButton canChatStaff={canChatStaff} onHandoff={onHandoff} zaloUrl={zaloUrl} inline />
        </p>
      </form>
    </section>
  );
}

function HandoffButton({ canChatStaff, onHandoff, zaloUrl, primary, inline }) {
  const className = inline ? "assistant-link" : `assistant-action${primary ? " is-primary" : ""}`;
  if (canChatStaff) {
    return <button type="button" className={className} onClick={onHandoff}>{!inline && <Headset size={14} />} Chat với nhân viên</button>;
  }
  return <a className={className} href={zaloUrl} target="_blank" rel="noreferrer">{!inline && <Headset size={14} />} Nhắn nhân viên qua Zalo</a>;
}

function AssistantProductCard({ product }) {
  const off = product.oldPrice ? Math.round((1 - product.price / product.oldPrice) * 100) : 0;
  return (
    <article className="assistant-card">
      <div className="assistant-card-media">
        {product.imageUrl
          ? <img src={product.imageUrl} alt="" loading="lazy" />
          : <PackageSearch size={26} aria-hidden="true" />}
      </div>
      <div className="assistant-card-body">
        <h4 title={product.name}>{product.name}</h4>
        <div className="assistant-card-meta">
          {product.brand && <span>{product.brand}</span>}
          {product.sku && <span>{product.sku}</span>}
        </div>
        {product.specs?.length > 0 && (
          <ul className="assistant-card-specs" aria-label="Thông số chính">
            {product.specs.map((spec) => <li key={spec.label} title={spec.label}>{spec.display}</li>)}
          </ul>
        )}
        <div className="assistant-card-price">
          <strong>{vnd(product.price)}</strong>
          {off > 0 && <><s>{vnd(product.oldPrice)}</s><em>-{off}%</em></>}
        </div>
        <div className="assistant-card-foot">
          <span className={`assistant-stock ${product.inStock ? "is-in" : "is-out"}`}>{product.inStock ? "Còn hàng" : "Hết hàng"}</span>
          <Link href={product.url} className="assistant-card-link">Xem sản phẩm <ArrowRight size={14} /></Link>
        </div>
      </div>
    </article>
  );
}

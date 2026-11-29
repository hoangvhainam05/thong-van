"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export default function FilterSelect({ label, value, onChange, options }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const selected = options.find((option) => option.value === value);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  const handleKeys = (event) => {
    if (event.key === "Escape") { setOpen(false); root.current?.querySelector("button")?.focus(); }
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const buttons = [...root.current.querySelectorAll('[role="option"]')];
      if (!buttons.length) { setOpen(true); return; }
      const current = buttons.indexOf(document.activeElement);
      const index = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : event.key === "ArrowDown" ? (current + 1) % buttons.length : (current <= 0 ? buttons.length - 1 : current - 1);
      buttons[index].focus();
    }
  };
  return <div className="delivery-select" ref={root} onKeyDown={handleKeys}>
    <button type="button" className="input delivery-select-trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span>{selected?.label || label}</span><ChevronDown size={18} aria-hidden="true" />
    </button>
    {open && <div className="delivery-select-menu" role="listbox" aria-label={label}>
      {options.map((option) => <button key={option.value} type="button" role="option" aria-selected={option.value === value} className="delivery-select-option" onClick={() => { onChange(option.value); setOpen(false); root.current?.querySelector("button")?.focus(); }}>
        <span>{option.label}</span>{option.value === value && <Check size={16} aria-hidden="true" />}
      </button>)}
    </div>}
  </div>;
}

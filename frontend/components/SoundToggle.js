"use client";

import { useEffect, useState } from "react";
import { isSoundEnabled, setSoundEnabled } from "@/lib/audio-juice";
import { Volume2, VolumeX } from "lucide-react";

export default function SoundToggle({ className = "", compact = false }) {
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    setEnabled(isSoundEnabled());
    const handler = (e) => setEnabled(e.detail.enabled);
    window.addEventListener("thongvan_sound_change", handler);
    return () => window.removeEventListener("thongvan_sound_change", handler);
  }, []);

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    setSoundEnabled(next);
  };

  return (
    <button
      type="button"
      className={`sound-toggle-btn ${enabled ? "is-active" : "is-muted"} ${compact ? "compact" : ""} ${className}`}
      onClick={toggle}
      title={enabled ? "Âm thanh giao diện (Game Juice): Bật" : "Âm thanh giao diện: Đã tắt"}
      aria-label="Bật/Tắt âm thanh hiệu ứng giao diện"
    >
      <span className="sound-toggle-icon">
        {enabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
      </span>
      {enabled && (
        <span className="sound-equalizer" aria-hidden="true">
          <span className="eq-bar eq-bar-1" />
          <span className="eq-bar eq-bar-2" />
          <span className="eq-bar eq-bar-3" />
        </span>
      )}
      {!compact && (
        <span className="sound-toggle-label">{enabled ? "Âm thanh" : "Tắt âm"}</span>
      )}
    </button>
  );
}

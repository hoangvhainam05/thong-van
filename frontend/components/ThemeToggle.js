"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme, THEMES } from "@/lib/theme";
import { Sun, Moon, Laptop, Check } from "lucide-react";

export default function ThemeToggle({ variant = "dropdown", className = "", showLabel = false }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  // Avoid hydration mismatch by rendering a stable placeholder until mounted
  if (!mounted) {
    return (
      <div className={`theme-toggle-placeholder ${className}`} aria-hidden="true">
        <button
          type="button"
          className="btn-tactile theme-toggle-btn"
          aria-label="Chuyển chế độ giao diện"
          disabled
        >
          <Sun size={17} />
        </button>
      </div>
    );
  }

  // Segmented 3-button control (ideal for Settings & Mobile Sidebar Drawer)
  if (variant === "segmented") {
    const options = [
      { id: THEMES.LIGHT, label: "Sáng", icon: Sun, title: "Giao diện sáng cố định" },
      { id: THEMES.DARK, label: "Tối", icon: Moon, title: "Giao diện tối dịu mắt" },
      { id: THEMES.SYSTEM, label: "Theo thiết bị", icon: Laptop, title: "Tự động theo thiết bị" },
    ];

    return (
      <div
        className={`theme-segmented-group ${className}`}
        role="group"
        aria-label="Tuỳ chọn giao diện sáng tối"
      >
        {options.map((opt) => {
          const Icon = opt.icon;
          const active = theme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              className={`theme-seg-btn btn-tactile ${active ? "is-active" : ""}`}
              onClick={() => setTheme(opt.id)}
              aria-pressed={active}
              title={opt.title}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  // Quick Cycle Mode (toggles light -> dark -> system on click)
  if (variant === "cycle") {
    const cycleNext = () => {
      if (theme === THEMES.LIGHT) setTheme(THEMES.DARK);
      else if (theme === THEMES.DARK) setTheme(THEMES.SYSTEM);
      else setTheme(THEMES.LIGHT);
    };

    const currentTitle =
      theme === THEMES.DARK
        ? "Đang dùng chế độ Tối (bấm để đổi)"
        : theme === THEMES.LIGHT
        ? "Đang dùng chế độ Sáng (bấm để đổi)"
        : "Đang tự động theo thiết bị (bấm để đổi)";

    return (
      <button
        type="button"
        className={`btn-tactile theme-toggle-btn ${className}`}
        onClick={cycleNext}
        title={currentTitle}
        aria-label={currentTitle}
      >
        {resolvedTheme === THEMES.DARK ? (
          <Moon size={17} className="theme-icon-dark" />
        ) : (
          <Sun size={17} className="theme-icon-light" />
        )}
        {showLabel && (
          <span className="theme-toggle-label">
            {theme === THEMES.DARK ? "Tối" : theme === THEMES.LIGHT ? "Sáng" : "Thiết bị"}
          </span>
        )}
      </button>
    );
  }

  // Default dropdown menu with tooltip and checkmarks
  const currentLabel =
    theme === THEMES.SYSTEM
      ? `Theo thiết bị (${resolvedTheme === THEMES.DARK ? "Tối" : "Sáng"})`
      : theme === THEMES.DARK
      ? "Giao diện Tối"
      : "Giao diện Sáng";

  return (
    <div className={`theme-toggle-dropdown-wrap ${className}`} ref={dropdownRef}>
      <button
        type="button"
        className={`btn-tactile theme-toggle-btn ${showLabel ? "has-label" : ""} ${open ? "is-open" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Giao diện: ${currentLabel}`}
        title={`Chuyển chế độ giao diện: ${currentLabel}`}
      >
        <span className="theme-icon-wrapper" aria-hidden="true">
          {resolvedTheme === THEMES.DARK ? (
            <Moon size={17} className="theme-icon-dark animate-spin-once" />
          ) : (
            <Sun size={17} className="theme-icon-light animate-spin-once" />
          )}
        </span>
        {showLabel && <span className="theme-toggle-label">{currentLabel}</span>}
      </button>

      {open && (
        <div
          className="theme-dropdown-menu animate-pop-in"
          role="listbox"
          aria-label="Lựa chọn giao diện"
        >
          <button
            type="button"
            className={`theme-dropdown-item ${theme === THEMES.LIGHT ? "selected" : ""}`}
            role="option"
            aria-selected={theme === THEMES.LIGHT}
            onClick={() => {
              setTheme(THEMES.LIGHT);
              setOpen(false);
            }}
          >
            <span className="row" style={{ gap: 10, alignItems: "center" }}>
              <Sun size={16} className="theme-item-icon" />
              <span>Giao diện Sáng</span>
            </span>
            {theme === THEMES.LIGHT && <Check size={15} className="theme-check-icon" />}
          </button>

          <button
            type="button"
            className={`theme-dropdown-item ${theme === THEMES.DARK ? "selected" : ""}`}
            role="option"
            aria-selected={theme === THEMES.DARK}
            onClick={() => {
              setTheme(THEMES.DARK);
              setOpen(false);
            }}
          >
            <span className="row" style={{ gap: 10, alignItems: "center" }}>
              <Moon size={16} className="theme-item-icon" />
              <span>Giao diện Tối</span>
            </span>
            {theme === THEMES.DARK && <Check size={15} className="theme-check-icon" />}
          </button>

          <button
            type="button"
            className={`theme-dropdown-item ${theme === THEMES.SYSTEM ? "selected" : ""}`}
            role="option"
            aria-selected={theme === THEMES.SYSTEM}
            onClick={() => {
              setTheme(THEMES.SYSTEM);
              setOpen(false);
            }}
          >
            <span className="row" style={{ gap: 10, alignItems: "center" }}>
              <Laptop size={16} className="theme-item-icon" />
              <span>Theo thiết bị</span>
            </span>
            {theme === THEMES.SYSTEM && <Check size={15} className="theme-check-icon" />}
          </button>
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

function removeAccents(str) {
  return (str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export default function CategoryCombobox({
  categories = [],
  value = "",
  onChange,
  placeholder = "Chọn danh mục",
  includeAll = false,
  allLabel = "Mọi danh mục",
  full = false,
  disabled = false,
  id,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const rootRef = useRef(null);
  const searchInputRef = useRef(null);
  const optionsListRef = useRef(null);
  const uniqueId = useId();
  const comboboxId = id || `cat-combobox-${uniqueId}`;
  const listboxId = `cat-listbox-${uniqueId}`;

  const allOptions = useMemo(() => {
    if (includeAll) {
      return [{ id: "", name: allLabel }, ...categories];
    }
    return categories;
  }, [includeAll, allLabel, categories]);

  const selectedOption = useMemo(() => {
    return allOptions.find((opt) => opt.id === value) || null;
  }, [allOptions, value]);

  const filteredOptions = useMemo(() => {
    const query = removeAccents(search.trim());
    if (!query) return allOptions;
    return allOptions.filter((opt) => removeAccents(opt.name).includes(query));
  }, [allOptions, search]);

  // Click outside to close
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleClickOutside);
    return () => document.removeEventListener("pointerdown", handleClickOutside);
  }, [open]);

  // Auto focus search input when opened
  useEffect(() => {
    if (open) {
      setSearch("");
      setHighlightedIndex(0);
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [open]);

  // Keep highlighted index in bounds
  useEffect(() => {
    if (highlightedIndex >= filteredOptions.length) {
      setHighlightedIndex(Math.max(0, filteredOptions.length - 1));
    }
  }, [filteredOptions.length, highlightedIndex]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (!open || !optionsListRef.current) return;
    const activeItem = optionsListRef.current.children[highlightedIndex];
    if (activeItem) {
      activeItem.scrollIntoView({ block: "nearest" });
    }
  }, [highlightedIndex, open]);

  const selectOption = (opt) => {
    onChange?.(opt.id);
    setOpen(false);
    setSearch("");
  };

  const handleKeyDown = (e) => {
    if (disabled) return;

    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => (filteredOptions.length ? (prev + 1) % filteredOptions.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => (filteredOptions.length ? (prev - 1 + filteredOptions.length) % filteredOptions.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filteredOptions[highlightedIndex]) {
        selectOption(filteredOptions[highlightedIndex]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className={`category-select ${full ? "full" : ""} ${open ? "is-open" : ""}`}
      onKeyDown={handleKeyDown}
    >
      <button
        id={comboboxId}
        type="button"
        className="input category-select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={`category-select-label ${!selectedOption && !includeAll ? "placeholder" : ""}`}>
          {selectedOption ? selectedOption.name : placeholder}
        </span>
        <ChevronDown size={16} className="category-select-chevron" aria-hidden="true" />
      </button>

      {open && (
        <div id={listboxId} className="category-select-menu" role="listbox" aria-label="Danh sách danh mục">
          <div className="category-select-search-wrap" onClick={(e) => e.stopPropagation()}>
            <Search size={14} className="category-select-search-icon" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              className="category-select-search-input"
              placeholder="Tìm danh mục…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setHighlightedIndex(0);
              }}
              aria-label="Tìm danh mục"
            />
            {search && (
              <button
                type="button"
                className="category-select-search-clear"
                onClick={() => {
                  setSearch("");
                  searchInputRef.current?.focus();
                }}
                aria-label="Xóa tìm kiếm"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div ref={optionsListRef} className="category-select-options-list">
            {filteredOptions.length === 0 ? (
              <div className="category-select-empty">
                Không tìm thấy danh mục {search ? `"${search}"` : ""}
              </div>
            ) : (
              filteredOptions.map((opt, index) => {
                const isSelected = opt.id === value;
                const isHighlighted = index === highlightedIndex;
                return (
                  <button
                    key={opt.id || "__all__"}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`category-select-option ${isSelected ? "selected" : ""} ${isHighlighted ? "highlighted" : ""}`}
                    onClick={() => selectOption(opt)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                  >
                    <span className="category-select-option-text">{opt.name}</span>
                    {isSelected && <Check size={14} className="category-select-check" aria-hidden="true" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

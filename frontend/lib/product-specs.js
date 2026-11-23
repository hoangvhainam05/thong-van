"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// Bộ thông số chuẩn do backend định nghĩa (backend/src/products/product-specs.ts); tải một lần mỗi phiên.
let cache = null;
let pending = null;

export function useSpecDefinitions() {
  const [definitions, setDefinitions] = useState(cache);
  const [error, setError] = useState("");
  useEffect(() => {
    if (cache) return;
    pending ??= api("/api/products/spec-definitions").then((data) => { cache = data || {}; return cache; }).finally(() => { pending = null; });
    pending.then(setDefinitions).catch((e) => setError(e.message || "Không tải được bộ thông số."));
  }, []);
  return { definitions: definitions || {}, ready: Boolean(definitions), error };
}

/** Chỉ giữ thông số thuộc danh mục hiện tại và có giá trị; backend kiểm tra lại kiểu/khoảng. */
export function cleanSpecs(definitions, category, specs) {
  const allowed = new Set((definitions[category] || []).map((definition) => definition.key));
  const entries = Object.entries(specs || {}).filter(([key, value]) => allowed.has(key) && value !== "" && value != null);
  return entries.length ? Object.fromEntries(entries) : null;
}

"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import RemoteTracking from "@/components/RemoteTracking";
import { Field, Loading } from "@/components/ui";
import { playRadarPing } from "@/lib/audio-juice";
import { Search, PackageSearch, Phone, ShieldCheck, Sparkles, Compass } from "lucide-react";

function Tracker() {
  const params = useSearchParams();
  const [code, setCode] = useState(params.get("code") || "");
  const [phone, setPhone] = useState(params.get("phone") || "");
  const [query, setQuery] = useState(null);
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!query) return;
    let active = true;
    async function fetchTracking(initial = false) {
      if (initial) setLoading(true);
      try {
        const result = await api(`/api/tracking/${encodeURIComponent(query.code)}`, {
          method: "POST",
          body: { phone: query.phone },
        });
        if (active) {
          setTracking(result);
          setError("");
          if (initial) playRadarPing();
        }
      } catch (e) {
        if (active) {
          setTracking(null);
          setError(
            e.status === 404
              ? "Không tìm thấy đơn với mã và số điện thoại này."
              : "Chưa tra cứu được đơn. Vui lòng kiểm tra lại kết nối và thử lại."
          );
        }
      } finally {
        if (active && initial) setLoading(false);
      }
    }
    fetchTracking(true);
    const timer = setInterval(() => fetchTracking(), 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [query]);

  // If URL params exist on initial mount, trigger lookup
  useEffect(() => {
    const initialCode = params.get("code");
    const initialPhone = params.get("phone");
    if (initialCode && initialPhone) {
      setQuery({
        code: initialCode.trim().toUpperCase(),
        phone: initialPhone.replace(/\s/g, ""),
      });
    }
  }, [params]);

  function lookup(e) {
    e.preventDefault();

    const q = { code: code.trim().toUpperCase(), phone: phone.replace(/\s/g, "") };
    if (!q.code || !q.phone) {
      setQuery(null);
      setTracking(null);
      setError("Nhập cả mã đơn và số điện thoại đã dùng khi đặt hàng.");
      return;
    }
    setTracking(null);
    setQuery(q);
  }

  return (
    <div className="stack" style={{ gap: 24, maxWidth: 1000, margin: "0 auto" }}>
      <div>
        <div className="row" style={{ gap: 10, alignItems: "center", marginBottom: 6 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: "linear-gradient(135deg, #f59e0b, #d97706)",
              display: "grid",
              placeItems: "center",
              color: "#fff",
              boxShadow: "0 4px 12px rgba(245, 158, 11, 0.35)",
            }}
          >
            <Compass size={20} />
          </div>
          <h1 style={{ margin: 0 }}>Tra cứu đơn hàng trực tiếp</h1>
        </div>
        <p className="muted">
          Không cần đăng nhập. Nhập mã đơn và số điện thoại để xem trực tiếp vị trí xe, thứ tự điểm giao và thời gian dự kiến xe tới nhà bạn.
        </p>
      </div>

      <form
        className="panel panel-pad track-search-form"
        style={{
          background: "linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)",
          boxShadow: "0 8px 24px -4px rgba(15, 23, 42, 0.06)",
          borderRadius: "var(--r-lg)",
        }}
        onSubmit={lookup}
      >
        <div className="track-search-inputs">
          <div className="track-search-field">
            <Field label="Mã đơn hàng">
              <input
                className="input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="VD: TV101435"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck="false"
                required
              />
            </Field>
          </div>
          <div className="track-search-field">
            <Field label="Số điện thoại đặt hàng">
              <input
                className="input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09xx xxx xxx"
                inputMode="tel"
                required
              />
            </Field>
          </div>
        </div>
        <button
          className="btn lg btn-glow btn-tactile track-search-btn"
          disabled={loading}
        >
          <Search size={16} />
          <span>{loading ? "Đang tra cứu…" : "Tra cứu"}</span>
        </button>
      </form>

      {error && <div className="notice bad animate-pop-in">{error}</div>}

      {tracking && query && (
        <RemoteTracking
          key={tracking.code}
          tracking={tracking}
          proofRequest={{
            path: `/api/tracking/${encodeURIComponent(query.code)}/proof`,
            options: { method: "POST", body: { phone: query.phone } },
          }}
        />
      )}
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense fallback={<Loading message="Đang khởi tạo công cụ tra cứu…" />}>
      <Tracker />
    </Suspense>
  );
}

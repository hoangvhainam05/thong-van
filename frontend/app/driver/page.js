"use client";

import { useEffect, useState } from "react";
import confetti from "canvas-confetti";
import { api, loadToken, hhmm } from "@/lib/api";
import { QRCodeSVG } from "qrcode.react";
import { useStore } from "@/lib/store";
import { vnd, ymd } from "@/lib/format";
import { DriverRouteSkeleton, Empty, Modal, RouteBadge } from "@/components/ui";
import { playSuccess, playRadarPing } from "@/lib/audio-juice";
import {
  Phone,
  Navigation,
  CheckCircle2,
  AlertOctagon,
  Play,
  Truck,
  Check,
  MapPin,
  Clock,
  ShieldCheck,
  CreditCard,
  Compass,
} from "lucide-react";

const FAIL = [
  "Khách không có nhà",
  "Không liên lạc được khách",
  "Khách hẹn giao lại ngày khác",
  "Sai địa chỉ",
  "Không đủ chỗ lắp đặt",
  "Hàng lỗi, khách từ chối nhận",
];
const MAX_PROOF_BYTES = 4 * 1024 * 1024;

export default function DriverToday() {
  const { can } = useStore();
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [completingStop, setCompletingStop] = useState(null);
  const [error, setError] = useState("");
  const [fail, setFail] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [cash, setCash] = useState(false);
  const [completionErrors, setCompletionErrors] = useState({});
  const [uploadErrors, setUploadErrors] = useState({});
  const [payos, setPayos] = useState(null);
  const token = loadToken();

  function routesUrl() {
    const routeId = new URLSearchParams(window.location.search).get("route");
    return routeId ? "/api/driver/routes" : "/api/driver/routes?route_date=" + ymd();
  }

  function selectedRoutes(rows) {
    const routeId = new URLSearchParams(window.location.search).get("route");
    return routeId ? rows.filter((route) => String(route.id) === routeId) : rows;
  }

  async function refresh() {
    try {
      setRoutes(selectedRoutes(await api(routesUrl(), { token })));
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function run(path, body) {
    setBusy(true);
    setError("");
    try {
      await api(path, { method: "POST", token, body });
      await refresh();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function showPayosQr(stop) {
    setBusy(true);
    setError("");
    try {
      const payment = await api(`/api/driver/stops/${stop.stop_id}/payos`, { method: "POST", token });
      setPayos({ ...payment, stop });
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancelPayosQr(stop) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/driver/stops/${stop.stop_id}/payos/cancel`, { method: "POST", token });
      setPayos(null);
      setCash(false);
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!payos) return;
    const timer = setInterval(() => {
      api(routesUrl(), { token }).then((rows) => setRoutes(selectedRoutes(rows))).catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [payos, token]);

  async function upload(stop) {
    if (!photos.length) return true;
    if (photos.some((photo) => photo.size > MAX_PROOF_BYTES)) {
      setUploadErrors((previous) => ({ ...previous, [stop.stop_id]: "Ảnh quá lớn. Vui lòng chọn ảnh không quá 4 MB hoặc giảm dung lượng ảnh trước khi tải lên." }));
      return false;
    }
    setBusy(true);
    setUploadErrors((previous) => ({ ...previous, [stop.stop_id]: "" }));
    let uploaded = 0;
    try {
      for (const photo of photos) {
        const form = new FormData();
        form.append("file", photo);
        await api(`/api/driver/stops/${stop.stop_id}/proof`, { method: "POST", token, body: form });
        uploaded++;
      }
      return true;
    } catch (e) {
      const message = e.status === 413 ? "Ảnh quá lớn để tải lên. Vui lòng chọn ảnh không quá 4 MB hoặc giảm dung lượng ảnh." : e.message;
      setUploadErrors((previous) => ({ ...previous, [stop.stop_id]: `Tải ảnh không thành công: ${message}` }));
      return false;
    } finally {
      setPhotos((previous) => previous.slice(uploaded));
      await refresh();
      setBusy(false);
    }
  }

  if (loading) return <DriverRouteSkeleton />;

  if (!routes.length) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        {error && <div className="notice bad">{error}</div>}
        <div className="panel">
          <Empty title="Hôm nay bạn chưa có tuyến">
            Không tìm thấy tuyến được chọn hoặc hôm nay bạn chưa có tuyến được phân công.
          </Empty>
        </div>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      {error && <div className="notice bad animate-pop-in">{error}</div>}

      {routes.map((route) => {
        const done = route.stops.filter((s) => s.completed_at).length;
        const next = route.stops.find((s) => !s.completed_at);
        const cod =
          next?.payment_method === "COD" && next?.payment_status !== "PAID" ? next.total : 0;
        const payosPending = !!next?.payos_pending;
        const progressPct = route.stops.length ? Math.round((done / route.stops.length) * 100) : 0;

        return (
          <div className="stack" key={route.id} style={{ gap: 16 }}>
            {/* Mission Header Card */}
            <section
              className="panel panel-pad modern-game-card stack-sm"
              style={{
                borderLeft: "5px solid var(--road)",
              }}
            >
              <div className="row between" style={{ alignItems: "flex-start" }}>
                <div>
                  <div className="row" style={{ gap: 8, alignItems: "center" }}>
                    <Truck size={18} color="var(--road)" />
                    <b style={{ fontSize: 16 }}>
                      Tuyến {route.code} · {route.shift === "AFTERNOON" ? "Ca chiều" : "Ca sáng"}
                    </b>
                  </div>
                  <div className="small muted" style={{ marginTop: 2 }}>
                    Xe <b>{route.vehicle}</b> · {route.stops.length} điểm giao · {route.total_km} km
                  </div>
                </div>
                <RouteBadge status={route.status} />
              </div>

              {/* Mission Progress Meter */}
              <div style={{ marginTop: 8 }}>
                <div className="row between small" style={{ marginBottom: 4 }}>
                  <span>
                    Tiến độ hoàn thành: <b>{done}/{route.stops.length} điểm</b>
                  </span>
                  <span className="strong" style={{ color: "var(--road)" }}>
                    {progressPct}%
                  </span>
                </div>
                <div className="cargo-meter">
                  <div
                    className="cargo-meter-fill normal"
                    style={{ width: `${progressPct}%`, transition: "width 0.4s ease" }}
                  />
                </div>
              </div>
            </section>

            {/* Start Route Action */}
            {route.status === "LOCKED" && (
              <button
                className="btn lg block btn-glow btn-tactile row"
                style={{ gap: 8, justifyContent: "center", minHeight: 52 }}
                disabled={busy || !can("delivery.update")}
                onClick={() => {

                  run(`/api/driver/routes/${route.id}/start`);
                }}
              >
                <Play size={20} />
                <span style={{ fontSize: 16, fontWeight: 700 }}>Bắt đầu xuất phát tuyến</span>
              </button>
            )}

            {route.status === "DONE" && (
              <div className="notice ok animate-pop-in row" style={{ gap: 8, alignItems: "center" }}>
                <CheckCircle2 size={18} />
                <span>Đã hoàn tất toàn bộ điểm giao. Bàn giao tiền thu hộ (COD) và ký biên bản khi về kho.</span>
              </div>
            )}

            {/* Current Target Checkpoint (Next Stop) */}
            {route.status === "IN_PROGRESS" && next && (
              <section
                className="next-stop modern-game-card animate-pop-in"
                style={{
                  border: "2px solid var(--signal)",
                  boxShadow: "0 12px 28px -4px rgba(245, 158, 11, 0.2)",
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                <div className="ns-head row between">
                  <span className="row" style={{ gap: 6, alignItems: "center" }}>
                    <Compass size={16} />
                    <b>Điểm tiếp theo: Số {next.sequence}</b>
                  </span>
                  <span>Kế hoạch: {hhmm(next.planned_arrival)}</span>
                </div>

                <div className="ns-body stack-sm">
                  <div className="addr" style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>
                    {next.address}
                  </div>
                  <div className="small muted">
                    Khung hẹn khách: <b>{next.time_window}</b>
                  </div>

                  <div className="row between" style={{ padding: "8px 0" }}>
                    <div>
                      <b style={{ fontSize: 15 }}>{next.customer_name}</b>
                      <div className="small muted">{next.phone}</div>
                    </div>
                    <a
                      className="btn secondary row btn-tactile"
                      style={{ gap: 6 }}
                      href={`tel:${next.phone}`}
                    >
                      <Phone size={15} />
                      <span>Gọi khách</span>
                    </a>
                  </div>

                  <div
                    className="small stack-sm"
                    style={{
                      background: "var(--ground)",
                      padding: 12,
                      borderRadius: "var(--r-md)",
                      border: "1px solid var(--line)",
                    }}
                  >
                    {next.items.map((item, i) => (
                      <div key={i} className="row between">
                        <span>
                          <b>{item.quantity} ×</b> {item.name}
                        </span>
                        {item.install_minutes ? (
                          <span className="badge move">Lắp ~{item.install_minutes * item.quantity}p</span>
                        ) : null}
                      </div>
                    ))}
                    {next.note && (
                      <div className="muted" style={{ fontStyle: "italic", marginTop: 4 }}>
                        Ghi chú: {next.note}
                      </div>
                    )}
                    <div className="divider" style={{ margin: "6px 0" }} />
                    <div className="row between" style={{ fontSize: 14 }}>
                      <span>Hình thức thanh toán:</span>
                      <b style={{ color: cod ? "var(--stop)" : "var(--go)" }}>
                        {cod ? `Thu COD ${vnd(cod)}` : "Đã thanh toán trước"}
                      </b>
                    </div>
                  </div>

                  {next.lat != null && next.lng != null && (
                    <a
                      className="btn secondary block row btn-tactile"
                      style={{ gap: 8, justifyContent: "center", minHeight: 46 }}
                      target="_blank"
                      rel="noreferrer"
                      href={`https://www.google.com/maps/dir/?api=1&destination=${next.lat},${next.lng}`}
                    >
                      <Navigation size={17} color="var(--road)" />
                      <span>Dẫn đường Google Maps</span>
                    </a>
                  )}

                  {!next.actual_arrival ? (
                    <button
                      className="btn lg block signal btn-tactile row"
                      style={{ gap: 8, justifyContent: "center", minHeight: 52 }}
                      disabled={busy || !can("delivery.update")}
                      onClick={() => {
                        playRadarPing();
                        run(`/api/driver/stops/${next.stop_id}/arrive`);
                      }}
                    >
                      <Navigation size={20} />
                      <span style={{ fontSize: 16, fontWeight: 700 }}>Tôi đã đến nơi</span>
                    </button>
                  ) : (
                    <div className="stack-sm" style={{ marginTop: 8 }}>
                      <div className="stack-sm">
                        <label className="small strong">Ảnh chụp bằng chứng nghiệm thu (tối đa 4 MB mỗi ảnh):</label>
                        {next.has_proof && (
                          <div className="notice ok row" style={{ gap: 6, alignItems: "center" }}>
                            <CheckCircle2 size={16} />
                            <span>Đã có ảnh minh chứng. Có thể tải thêm ảnh (tối đa 5 ảnh).</span>
                          </div>
                        )}
                        <div className="row" style={{ gap: 8 }}>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            onChange={(e) => {
                              const selected = Array.from(e.target.files || []);
                              const valid = selected.filter((photo) => photo.size <= MAX_PROOF_BYTES);
                              setPhotos((previous) => [...previous, ...valid].slice(0, 5));
                              const messages = [];
                              if (valid.length !== selected.length) messages.push("Ảnh quá 4 MB không được thêm. Vui lòng chọn ảnh nhỏ hơn hoặc giảm dung lượng ảnh.");
                              if (photos.length + valid.length > 5) messages.push("Chỉ có thể chọn tối đa 5 ảnh.");
                              setUploadErrors((previous) => ({ ...previous, [next.stop_id]: messages.join(" ") }));
                              e.target.value = "";
                            }}
                            style={{ flex: 1 }}
                          />
                        </div>
                        {photos.length > 0 && <div className="stack-sm"><div className="tiny muted">Đã chọn {photos.length} ảnh. Ảnh sẽ được tải lên khi xác nhận giao thành công.</div>{photos.map((photo, index) => <div className="row small" key={`${photo.name}-${index}`}><span>{photo.name}</span><button type="button" className="btn ghost sm" disabled={busy} onClick={() => setPhotos((previous) => previous.filter((_, i) => i !== index))}>Xóa</button></div>)}</div>}
                        {uploadErrors[next.stop_id] && <div className="notice bad small" role="alert">{uploadErrors[next.stop_id]}</div>}
                      </div>

                      {cod > 0 && (
                        <div className="stack-sm">
                          <button
                            className="btn secondary block row btn-tactile"
                            style={{ gap: 8, justifyContent: "center", minHeight: 46 }}
                            disabled={busy || !can("delivery.update")}
                            onClick={() => showPayosQr(next)}
                          >
                            <CreditCard size={17} />
                            <span>{payosPending ? "Hiển thị mã QR PayOS" : "Khách muốn chuyển khoản · Thanh toán online"}</span>
                          </button>
                          {payosPending ? (
                            <div className="notice warn small">Đang chờ PayOS xác nhận. Chưa xác nhận giao hàng cho đến khi thanh toán hoàn tất.</div>
                          ) : (
                            <label className="row small check" style={{ padding: "8px 0" }}>
                              <input
                                type="checkbox"
                                checked={cash}
                                onChange={(e) => setCash(e.target.checked)}
                              />
                              <span>
                                Xác nhận <b>đã thu đủ {vnd(cod)} tiền mặt</b> của khách
                              </span>
                            </label>
                          )}
                        </div>
                      )}

                      {completionErrors[next.stop_id]?.length > 0 && (
                        <div className="notice warn small" role="alert">
                          <b>Chưa thể xác nhận giao thành công:</b>
                          <ul>{completionErrors[next.stop_id].map((message) => <li key={message}>{message}</li>)}</ul>
                        </div>
                      )}
                      <div className="big-actions" style={{ marginTop: 8 }}>
                        <button
                          className="btn danger row btn-tactile"
                          style={{ gap: 6, justifyContent: "center", minHeight: 48 }}
                          disabled={busy || completingStop !== null || !can("delivery.update") || payosPending}
                          onClick={() => {

                            setFail({ stop: next, reason: FAIL[0] });
                          }}
                        >
                          <AlertOctagon size={17} />
                          <span>Không giao được</span>
                        </button>
                        <button
                          className="btn go btn-glow row btn-tactile"
                          style={{ gap: 6, justifyContent: "center", minHeight: 48 }}
                          disabled={busy || completingStop !== null || !can("delivery.update")}
                          aria-busy={completingStop === next.stop_id}
                          onClick={async () => {
                            const missing = [];
                            if (!next.has_proof && !photos.length) missing.push("Vui lòng chọn ít nhất một ảnh nghiệm thu.");
                            if (photos.some((photo) => photo.size > MAX_PROOF_BYTES)) missing.push("Mỗi ảnh phải không quá 4 MB.");
                            if (cod > 0 && payosPending) missing.push("Vui lòng chờ PayOS xác nhận thanh toán hoặc hủy yêu cầu thanh toán online.");
                            else if (cod > 0 && !cash) missing.push(`Vui lòng xác nhận đã thu đủ ${vnd(cod)} tiền mặt của khách.`);
                            setCompletionErrors((previous) => ({ ...previous, [next.stop_id]: missing }));
                            if (missing.length) return;
                            setCompletingStop(next.stop_id);
                            try {
                              if (!(await upload(next))) return;
                              if (await run(`/api/driver/stops/${next.stop_id}/complete`, {
                                success: true, cod_collected: cod,
                              })) {
                                setCash(false);
                                setPhotos([]);
                                setCompletionErrors((previous) => ({ ...previous, [next.stop_id]: [] }));
                                playSuccess();
                                try {
                                  confetti({ particleCount: 90, spread: 65, origin: { y: 0.7 } });
                                } catch {}
                              }
                            } finally {
                              setCompletingStop(null);
                            }
                          }}
                        >
                          {completingStop === next.stop_id ? <span className="spinner" aria-hidden="true" style={{ width: 18, height: 18, borderWidth: 2, borderColor: "rgba(255,255,255,.4)", borderTopColor: "#fff" }} /> : <CheckCircle2 size={18} />}
                          <span style={{ fontWeight: 700 }}>{completingStop === next.stop_id ? "Đang xác nhận…" : "Giao thành công"}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Stops Order / Waypoint List */}
            <section className="panel modern-game-card">
              <div className="panel-head">
                <h3>Thứ tự các điểm giao ({route.stops.length})</h3>
              </div>
              {route.stops.map((s) => (
                <div
                  key={s.stop_id}
                  className="d-stop"
                  style={{
                    opacity: s.completed_at ? 0.65 : 1,
                    background: next?.stop_id === s.stop_id ? "var(--road-soft)" : "transparent",
                    transition: "background 0.2s ease",
                  }}
                >
                  <span className={`seq ${s.completed_at ? "done" : next?.stop_id === s.stop_id ? "here" : ""}`}>
                    {s.completed_at ? "✓" : s.sequence}
                  </span>
                  <div className="small grow">
                    <div className="row between">
                      <b>{s.customer_name}</b>
                      <span>{hhmm(s.actual_arrival || s.planned_arrival)}</span>
                    </div>
                    <div className="muted">{s.address}</div>
                    <div className="tiny muted" style={{ marginTop: 2 }}>
                      {s.time_window}
                      {s.result === "FAILED"
                        ? ` · Thất bại: ${s.result_note}`
                        : s.result === "DELIVERED"
                        ? " · Đã giao thành công"
                        : ""}
                    </div>
                  </div>
                </div>
              ))}
            </section>
          </div>
        );
      })}

      {fail && (
        <Modal
          title="Không giao được"
          onClose={() => setFail(null)}
          footer={
            <>
              <button className="btn secondary btn-tactile" onClick={() => setFail(null)}>
                Quay lại
              </button>
              <button
                className="btn danger btn-tactile"
                disabled={busy}
                onClick={async () => {
                  if (
                    await run(`/api/driver/stops/${fail.stop.stop_id}/complete`, {
                      success: false,
                      note: fail.reason,
                      cod_collected: 0,
                    })
                  ) {
                    setFail(null);
                    setCash(false);
                    setPhotos([]);
                  }
                }}
              >
                Xác nhận
              </button>
            </>
          }
        >
          <div className="choice">
            {FAIL.map((r) => (
              <label key={r}>
                <input
                  type="radio"
                  name="fail"
                  checked={fail.reason === r}
                  onChange={() => setFail({ ...fail, reason: r })}
                />
                <span>{r}</span>
              </label>
            ))}
          </div>
        </Modal>
      )}

      {payos && (
        <Modal
          title="Khách thanh toán PayOS"
          onClose={() => setPayos(null)}
          footer={(
            <>
              <button className="btn secondary" disabled={busy} onClick={() => setPayos(null)}>Đóng</button>
              {routes.flatMap((route) => route.stops).find((stop) => stop.order_id === payos.stop.order_id)?.payment_status !== "PAID" && (
                <button className="btn danger" disabled={busy} onClick={() => cancelPayosQr(payos.stop)}>
                  {busy ? "Đang xử lý…" : "Hủy QR, thu tiền mặt"}
                </button>
              )}
            </>
          )}
        >
          <div className="stack" style={{ alignItems: "center", textAlign: "center" }}>
            <p className="small muted">Đơn {payos.stop.order_code || ""} · {payos.stop.customer_name}</p>
            <b style={{ fontSize: 24 }}>{vnd(payos.stop.total)}</b>
            {payos.qrCode ? (
              <div style={{ background: "#fff", padding: 16, borderRadius: 12, border: "1px solid var(--line)" }}>
                <QRCodeSVG value={payos.qrCode} size={240} level="M" includeMargin />
              </div>
            ) : (
              <div className="notice warn">PayOS chưa trả mã QR. Hãy mở trang thanh toán bằng nút bên dưới.</div>
            )}
            <div className="small">Khách dùng ứng dụng ngân hàng để quét mã và thanh toán đúng số tiền trên.</div>
            {payos.details?.transferContent && <div className="small muted">Nội dung chuyển khoản: <b>{payos.details.transferContent}</b></div>}
            <a className="btn block" href={payos.checkoutUrl} target="_blank" rel="noreferrer">Mở trang thanh toán PayOS</a>
            {routes.flatMap((route) => route.stops).find((stop) => stop.order_id === payos.stop.order_id)?.payment_status === "PAID" ? (
              <div className="notice ok row" style={{ gap: 6, alignItems: "center" }}><CheckCircle2 size={17} />PayOS đã xác nhận thanh toán. Có thể hoàn tất giao hàng.</div>
            ) : (
              <div className="tiny muted">Màn hình tự kiểm tra trạng thái thanh toán mỗi 5 giây.</div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

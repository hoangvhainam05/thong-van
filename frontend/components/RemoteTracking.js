"use client";

import { useEffect, useState } from "react";
import PaymentSupport from "@/components/PaymentSupport";
import { QRCodeSVG } from "qrcode.react";
import { api, vnd } from "@/lib/api";
import { dateLabel, dateTime, scheduledTime } from "@/lib/format";
import { OrderBadge } from "@/components/ui";
import RouteStrip from "@/components/RouteStrip";
import Logistics3DSimulation from "./Logistics3DSimulation";
import { playRadarPing } from "@/lib/audio-juice";
import {
  Truck,
  Clock,
  MapPin,
  CreditCard,
  Package,
  History,
  ShieldCheck,
  FileCheck,
  ExternalLink,
  Navigation,
  Compass,
  CheckCircle2,
  AlertCircle,
  Radio,
} from "lucide-react";

export default function RemoteTracking({ tracking, proofRequest, paymentRequest }) {
  const [proof, setProof] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentLink, setPaymentLink] = useState(null);
  const [paymentSeconds, setPaymentSeconds] = useState(0);
  const externalPayosReady = tracking.delivery_region !== "OUTSIDE" || tracking.external_shipping_status === "AWAITING_PAYMENT";

  async function loadPayment() {
    setPaymentBusy(true);
    setPaymentError("");
    try {
      const result = await api(paymentRequest.path, paymentRequest.options);
      setPaymentLink(result);
    } catch (e) {
      setPaymentError(e.message);
    } finally {
      setPaymentBusy(false);
    }
  }

  useEffect(() => {
    if (
      paymentRequest &&
      tracking.payment_method === "PAYOS" &&
      externalPayosReady &&
      tracking.payment_status !== "PAID" &&
      tracking.status !== "CANCELLED"
    ) {
      loadPayment();
    }
  }, [tracking.code, tracking.payment_method, tracking.payment_status, tracking.status, tracking.external_shipping_status, externalPayosReady]);

  useEffect(() => {
    if (!paymentLink?.expiresAt) return undefined;
    const tick = () =>
      setPaymentSeconds(
        Math.max(0, Math.ceil((new Date(paymentLink.expiresAt).getTime() - Date.now()) / 1000))
      );
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [paymentLink?.expiresAt]);

  const [view3D, setView3D] = useState(false);
  const time = (value) =>
    scheduledTime(value);
  const instructions = tracking.payment_instructions;
  const distanceLabel = formatDistance(tracking.distance_remaining_km);
  const strip =
    tracking.route_points?.length
      ? tracking.route_points
      : tracking.position == null
      ? []
      : Array.from({ length: tracking.total_stops }, (_, i) => ({
          seq: i + 1,
          me: i + 1 === tracking.position,
          // Chỉ đưa xe lên tuyến sau khi đơn đã chuyển sang trạng thái đang giao.
          // Nếu đánh dấu điểm đầu ở mọi trạng thái, đơn mới xếp lịch sẽ làm xe
          // xuất hiện ngay tại điểm giao (đặc biệt dễ thấy khi tuyến có 1 điểm).
          here: tracking.status === "OUT_FOR_DELIVERY" && i === 0,
          done: false,
        }));

  async function showProof() {
    setBusy(true);
    setError("");
    try {
      const data = await api(proofRequest.path, proofRequest.options);
      setProof(data.images?.length ? data.images : (data.url ? [{ url: data.url }] : []));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const isLiveDelivery = tracking.status === "OUT_FOR_DELIVERY";

  return (
    <div className="two-col animate-pop-in">
      <div className="stack" style={{ gap: 20 }}>
        {/* Main Status Panel with Game HUD / Tactical Styling */}
        <section
          className="panel panel-pad stack"
          style={{
            gap: 16,
            position: "relative",
            overflow: "hidden",
            boxShadow: "0 8px 26px -4px rgba(15, 23, 42, 0.08)",
          }}
        >
          {isLiveDelivery && <div className="radar-ping-ring" />}

          <div className="tracking-head-row">
            <div className="tracking-head-content">
              <div className="tracking-head-meta">
                <span className="small muted">
                  Đơn <b>{tracking.code}</b> · Giao ngày {dateLabel(tracking.delivery_date)} · Khung hẹn {tracking.time_window}
                </span>
              </div>
              {!isLiveDelivery && (
                <h2 className="tracking-head-title">
                  {tracking.message}
                </h2>
              )}
            </div>
            <div className="tracking-head-badge">
              <OrderBadge status={tracking.status} />
            </div>
          </div>

          {tracking.position != null && (
            <>
              {/* Delivery estimate */}
              <div
                className="kpis"
                style={{
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  position: "relative",
                  zIndex: 2,
                }}
              >
                {distanceLabel && (
                  <div className="kpi modern-kpi">
                    <div className="label">Quãng đường còn lại</div>
                    <div className="value" style={{ fontSize: 20, color: "var(--road)" }}>{distanceLabel}</div>
                    <div className="tiny muted">từ vị trí xe ước tính</div>
                  </div>
                )}

                <div className="kpi modern-kpi">
                  <div className="label">Dự kiến xe tới</div>
                  <div className="value" style={{ fontSize: 18, color: "var(--ink)" }}>
                    {time(tracking.eta_start)} – {time(tracking.eta_end)}
                  </div>
                </div>
              </div>

              {/* Delivery Waypoint Switcher */}
              <div className="tracking-switcher-row">
                <span className="small muted row" style={{ gap: 6, alignItems: "center" }}>
                  <Truck size={15} color="var(--signal)" />
                  <b>Hành trình giao hàng</b>
                </span>
                <div className="hud-pill-group game-seg">
                  <button
                    type="button"
                    className={`hud-pill ${!view3D ? "on" : ""}`}
                    onClick={() => {
                      setView3D(false);

                    }}
                  >
                    🚚 Tuyến đường
                  </button>
                  <button
                    type="button"
                    className={`hud-pill ${view3D ? "on" : ""}`}
                    onClick={() => {
                      setView3D(true);
                      playRadarPing();
                    }}
                  >
                    🌐 Sa bàn 3D
                  </button>
                </div>
              </div>

              {view3D ? (
                <div
                  style={{
                    marginTop: 8,
                    borderRadius: "var(--r-lg)",
                    overflow: "hidden",
                    border: "1px solid rgba(15, 23, 42, 0.12)",
                  }}
                >
                  <Logistics3DSimulation
                    height={320}
                    showControls={true}
                    routePoints={strip}
                    vehiclePositionLabel={tracking.vehicle_position_label}
                    distanceRemainingKm={tracking.distance_remaining_km}
                    etaStart={tracking.eta_start}
                    etaEnd={tracking.eta_end}
                  />
                </div>
              ) : (
                <RouteStrip strip={strip} deliveryStatus={tracking.status} />
              )}

              <div className="route-distance-note" role="status">
                <span className="route-distance-dot" aria-hidden="true" />
                <div>
                  <b>
                    {distanceLabel
                      ? `Từ ${tracking.vehicle_position_label || "vị trí xe"} đến điểm giao của bạn còn ${distanceLabel}`
                      : `${tracking.vehicle_position_label || "Vị trí xe"} · Chưa có dữ liệu quãng đường cho tuyến này`}
                  </b>
                  <div className="small muted">
                    Dự kiến giao {time(tracking.eta_start)}–{time(tracking.eta_end)} · Vị trí xe ước tính theo điểm giao đã xác nhận, không phải GPS.
                  </div>
                </div>
              </div>

              {!tracking.route_locked && (
                <div className="notice warn">
                  Lịch giao đang được điều phối linh hoạt và có thể điều chỉnh trước khi chốt tuyến.
                </div>
              )}
            </>
          )}

          {tracking.requested_info?.length > 0 && (
            <div className="notice warn stack-sm">
              <b>Cửa hàng cần bạn bổ sung thông tin:</b>
              {tracking.requested_info.map((x, i) => (
                <div key={i}>{x.message}</div>
              ))}
            </div>
          )}

          {tracking.proof_available && (
            <div className="stack-sm" style={{ marginTop: 10 }}>
              <button
                className="btn secondary row btn-tactile"
                style={{ gap: 8 }}
                disabled={busy}
                onClick={showProof}
              >
                <FileCheck size={16} />
                <span>Xem ảnh bàn giao nghiệm thu</span>
              </button>
              {proof?.map((image, index) => (
                <a
                  key={image.url}
                  href={image.url}
                  target="_blank"
                  rel="noreferrer"
                  className="small row"
                  style={{ gap: 6, color: "var(--road)" }}
                >
                  <span>Mở ảnh minh chứng {proof.length > 1 ? index + 1 : ""} (liên kết có hạn 5 phút)</span>
                  <ExternalLink size={13} />
                </a>
              ))}
              {error && <div className="notice bad">{error}</div>}
            </div>
          )}
        </section>

        {/* Products Panel */}
        <section className="panel panel-pad stack-sm">
          <div className="row" style={{ gap: 8, alignItems: "center" }}>
            <Package size={18} color="var(--road)" />
            <h3>Sản phẩm trong đơn</h3>
          </div>
          {tracking.items?.map((item, i) => (
            <div
              key={i}
              className="row between small"
              style={{ padding: "8px 0", borderBottom: "1px solid var(--line-soft)" }}
            >
              <span>
                <b>{item.name}</b> × {item.quantity}
                {tracking.status === "DELIVERED" && (
                  <span className="tiny muted" style={{ display: "block" }}>
                    {item.warranty_months == null
                      ? "Chưa có dữ liệu thời hạn bảo hành"
                      : item.warranty_months === 0
                      ? "Không có thời hạn bảo hành"
                      : `Bảo hành ${item.warranty_months} tháng, đến trước ${item.warranty_end_exclusive
                          ?.split("-")
                          .reverse()
                          .join("/")}`}
                  </span>
                )}
              </span>
              <span className="price nowrap">{vnd(item.unit_price * item.quantity)}</span>
            </div>
          ))}
          <div className="row between small">
            <span className="muted">Phí giao hàng</span>
            <span>{vnd(tracking.shipping_fee)}</span>
          </div>
          <div className="divider" />
          <div className="row between">
            <b>Tổng cộng</b>
            <b className="price" style={{ fontSize: 18 }}>
              {vnd(tracking.total)}
            </b>
          </div>
        </section>

        {/* Timeline Panel */}
        <section className="panel panel-pad">
          <h3 style={{ marginBottom: 16 }}>Tiến trình đơn hàng</h3>
          <ul className="timeline">
            {tracking.timeline.map((item) => (
              <li key={item.status} className={item.state}>
                <span className="dot" />
                <div className="t-title">{item.label}</div>
              </li>
            ))}
          </ul>
        </section>

        {/* Update History */}
        <section className="panel panel-pad stack-sm">
          <div className="row" style={{ gap: 8, alignItems: "center" }}>
            <History size={17} color="var(--muted)" />
            <h3>Lịch sử cập nhật</h3>
          </div>
          {tracking.history?.length ? (
            tracking.history.map((event) => (
              <div
                key={event.id}
                className="small"
                style={{ padding: "6px 0", borderBottom: "1px solid var(--line-soft)" }}
              >
                <b>{event.label}</b> · <span className="muted">{dateTime(event.at)}</span>
                {event.note && <div className="muted">{event.note}</div>}
              </div>
            ))
          ) : (
            <p className="small muted">Chưa có lịch sử cập nhật.</p>
          )}
        </section>
      </div>

      {/* Right Column / Aside */}
      <aside className="stack" style={{ gap: 16 }}>
        {tracking.status === "DELIVERED" && (
          <section className="panel panel-pad stack-sm small">
            <div className="row" style={{ gap: 8, alignItems: "center" }}>
              <ShieldCheck size={18} color="var(--go)" />
              <h3>Liên hệ bảo hành</h3>
            </div>
            <div>{tracking.warranty_contact || "Liên hệ cửa hàng để được hỗ trợ bảo hành tận nhà."}</div>
          </section>
        )}

        <section className="panel panel-pad stack-sm small">
          <div className="row" style={{ gap: 8, alignItems: "center" }}>
            <MapPin size={18} color="var(--road)" />
            <h3>Địa chỉ giao hàng</h3>
          </div>
          <b>{tracking.recipient_name}</b>
          <div className="muted">{tracking.address}</div>
        </section>

        <section className="panel panel-pad stack-sm small">
          <div className="row" style={{ gap: 8, alignItems: "center" }}>
            <CreditCard size={18} color="var(--signal)" />
            <h3>Hình thức thanh toán</h3>
          </div>
          <div>
            <b>
              {tracking.payment_method === "PAYOS"
                ? "PayOS (Quét QR)"
                : tracking.payment_method === "BANK_TRANSFER"
                ? "Chuyển khoản ngân hàng"
                : tracking.payment_method === "COUNTER_CASH"
                ? "Tiền mặt tại quầy"
                : "Tiền mặt khi nhận hàng (COD)"}
            </b>
            {" · "}
            <span
              style={{
                color:
                  tracking.payment_status === "PAID"
                    ? "var(--go)"
                    : tracking.payment_status === "PENDING"
                    ? "var(--move)"
                    : "var(--stop)",
                fontWeight: 600,
              }}
            >
              {tracking.payment_status === "PAID"
                ? "Đã thanh toán"
                : tracking.payment_status === "PENDING"
                ? "Chờ thanh toán"
                : "Chưa thanh toán"}
            </span>
          </div>
        </section>

        {paymentRequest &&
          ["PAYOS", "BANK_TRANSFER"].includes(tracking.payment_method) &&
          externalPayosReady &&
          tracking.payment_status !== "PAID" &&
          tracking.status !== "CANCELLED" && (
            <section className="panel panel-pad stack-sm">
              <h3>Thanh toán qua PayOS</h3>
              {tracking.payment_method === "BANK_TRANSFER" && !paymentLink && (
                <>
                  <p className="small muted">
                    Nếu đã chuyển khoản theo hướng dẫn cũ, liên hệ cửa hàng để đối soát trước khi tạo mã mới.
                  </p>
                  <button className="btn btn-tactile" disabled={paymentBusy} onClick={loadPayment}>
                    Tạo mã QR thanh toán
                  </button>
                </>
              )}
              {paymentBusy && <p className="small muted">Đang tạo mã thanh toán…</p>}
              {paymentLink?.qrCode && (!paymentLink.expiresAt || paymentSeconds > 0) && (
                <>
                  <p className="small muted">
                    Quét mã bằng ứng dụng ngân hàng để thanh toán {vnd(tracking.total)}.
                  </p>
                  <div
                    style={{
                      background: "#fff",
                      padding: 16,
                      borderRadius: 12,
                      alignSelf: "center",
                      boxShadow: "0 4px 14px rgba(0,0,0,0.06)",
                    }}
                  >
                    <QRCodeSVG value={paymentLink.qrCode} size={200} title="Mã QR thanh toán PayOS" />
                  </div>
                  {paymentLink.expiresAt && (
                    <div className="notice warn">
                      {`Mã QR còn hiệu lực ${Math.floor(paymentSeconds / 60)}:${String(
                            paymentSeconds % 60
                          ).padStart(2, "0")}`}
                    </div>
                  )}
                </>
              )}
              {paymentLink?.expiresAt && paymentSeconds <= 0 && <div className="notice bad">Mã thanh toán đã hết hạn. Vui lòng liên hệ cửa hàng nếu bạn đã chuyển tiền.</div>}
              {paymentLink?.details && (!paymentLink.expiresAt || paymentSeconds > 0) && (
                <div className="stack-sm small">
                  <div>
                    Ngân hàng: <b>{paymentLink.details.bankCode}</b>
                  </div>
                  <div>
                    Số tài khoản: <b>{paymentLink.details.accountNumber}</b>
                  </div>
                  {paymentLink.accountName && (
                    <div>
                      Chủ tài khoản: <b>{paymentLink.accountName}</b>
                    </div>
                  )}
                  <div>
                    Số tiền: <b>{vnd(tracking.total)}</b>
                  </div>
                  <div>
                    Nội dung chuyển khoản: <b>{paymentLink.details.transferContent}</b>
                  </div>
                  <p className="muted">Nhập đúng số tiền và nội dung để hệ thống đối soát tự động.</p>
                </div>
              )}
              {paymentLink?.checkoutUrl && (!paymentLink.expiresAt || paymentSeconds > 0) && (
                <a
                  className="btn secondary btn-tactile"
                  href={paymentLink.checkoutUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Mở trang thanh toán PayOS
                </a>
              )}
              {paymentError && (
                <>
                  <div className="notice bad">{paymentError}</div>
                  <button className="btn secondary btn-tactile" disabled={paymentBusy} onClick={loadPayment}>
                    Thử lại
                  </button>
                </>
              )}
            </section>
          )}

        {paymentRequest &&
          ["PAYOS", "BANK_TRANSFER"].includes(tracking.payment_method) &&
          externalPayosReady &&
          tracking.payment_status !== "PAID" && (
            <PaymentSupport orderId={tracking.id || paymentRequest.path.split("/")[3]} />
          )}

        {tracking.payment_method === "BANK_TRANSFER" && !paymentLink && tracking.payment_status === "PENDING" && (
          <section className="panel panel-pad stack-sm small">
            <h3>Hướng dẫn chuyển khoản</h3>
            {instructions?.configured ? (
              <>
                <div>
                  Ngân hàng: <b>{instructions.bank_name}</b>
                </div>
                <div>
                  Tên tài khoản: <b>{instructions.account_name}</b>
                </div>
                <div>
                  Số tài khoản: <b>{instructions.account_number}</b>
                </div>
                <div>
                  Số tiền: <b>{vnd(instructions.amount)}</b>
                </div>
                <div>
                  Nội dung: <b>{instructions.transfer_content}</b>
                </div>
              </>
            ) : (
              <div className="notice warn">Cửa hàng chưa cấu hình thông tin nhận chuyển khoản.</div>
            )}
          </section>
        )}
      </aside>
    </div>
  );
}

function formatDistance(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  if (value < 1) return `${Math.round(value * 1000)} m`;
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(value)} km`;
}

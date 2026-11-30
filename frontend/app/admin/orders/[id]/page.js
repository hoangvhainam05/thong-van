"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { PAYMENT_METHOD, useStore } from "@/lib/store";
import { dateLabel, dateTime, vnd, ymd } from "@/lib/format";
import { api, loadToken } from "@/lib/api";
import { Can, RequirePerm } from "@/components/Guard";
import { PageHead } from "@/components/AdminShell";
import LocationPicker from "@/components/LocationPicker";
import CancelOrderModal from "@/components/CancelOrderModal";
import OrderTimeline from "@/components/OrderTimeline";
import { AdminOrderDetailSkeleton, Empty, Field, Loading, Modal, OrderBadge } from "@/components/ui";
import { useCategories } from "@/lib/categories";

const formatMoneyInput = (value) => String(value ?? "").replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");

function Detail() {
  const { id } = useParams();
  const { state, actions } = useStore();
  const { categories } = useCategories();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => { actions.loadOrder(Number(id)).then(ok => { setFailed(!ok); setLoading(false); }); }, [id]);
  const [cancel, setCancel] = useState(null);
  const [infoRequest, setInfoRequest] = useState(null);
  const [loc, setLoc] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [qrPayment, setQrPayment] = useState(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState("");
  const [clock, setClock] = useState(Date.now());
  const [editDetails, setEditDetails] = useState(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState("");
  const [externalForm, setExternalForm] = useState({ shipping_fee: "", carrier: "", tracking_code: "", delivery_estimate: "", staff_note: "" });
  const [externalError, setExternalError] = useState("");
  const [externalMessage, setExternalMessage] = useState("");
  const [externalBusy, setExternalBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState("");
  const [viewingProduct, setViewingProduct] = useState(null);
  const [productModalLoading, setProductModalLoading] = useState(false);
  const [productModalError, setProductModalError] = useState("");
  async function saveExternalQuote(event) {
    event.preventDefault(); setExternalBusy(true); setExternalError(""); setExternalMessage("");
    try {
      const result = await api(`/api/orders/${id}/external-shipping`, { method: "PATCH", token: loadToken(), body: { ...externalForm, shipping_fee: Number(externalForm.shipping_fee.replace(/\./g, "")) } });
      await actions.loadOrder(Number(id));
      setExternalMessage(result.external_quote_email_status === "sent" ? (result.payment_method === "PAYOS" ? "Đã lưu phí, tạo mã QR PayOS và gửi email thanh toán cho khách." : "Đã lưu và gửi email báo phí cho khách.") : "Đã lưu báo phí nhưng chưa gửi được email. Vui lòng liên hệ khách để xác nhận.");
    } catch (error) { setExternalError(error.message); } finally { setExternalBusy(false); }
  }
  async function changeExternalPayment(method) {
    setExternalError(""); setExternalMessage(""); setExternalBusy(true);
    try {
      const result = await api(`/api/orders/${id}/external-payment-method/staff`, { method: "PATCH", token: loadToken(), body: { method } });
      await actions.loadOrder(Number(id));
      const methodLabel = method === "PAYOS" ? "PayOS" : "COD";
      setExternalMessage(result.payment ? (result.payment.emailStatus === "sent" ? `Đã đổi sang ${methodLabel}, tạo mã QR và gửi email cho khách.` : `Đã đổi sang ${methodLabel}, nhưng chưa gửi được email QR. Liên hệ khách để báo.`) : `Đã đổi sang ${methodLabel}. Khách cần xác nhận phí vận chuyển trước khi thanh toán.`);
    } catch (error) { setExternalError(error.message); } finally { setExternalBusy(false); }
  }
  const o = state.orders.find((x) => x.id === Number(id));
  async function updateOrderStatus(status) {
    if (!o || statusBusy) return;
    setStatusBusy(status);
    try {
      if (status === "READY") await actions.markReady([o.id]);
      else await actions.confirmOrders([o.id]);
      // Always resync after a status action so stale screens reflect the server,
      // including when the server rejected a conflicting transition.
      await actions.loadOrder(o.id);
    } finally {
      setStatusBusy("");
    }
  }
  async function openProductDetails(item) {
    setProductModalError("");
    const cached = state.products.find((product) => String(product.id) === String(item.productId));
    if (cached) { setViewingProduct(cached); return; }
    setViewingProduct({ id: item.productId, name: item.name });
    setProductModalLoading(true);
    try {
      const products = await api("/api/products/admin", { token: loadToken() });
      const product = Array.isArray(products) ? products.find((entry) => String(entry.id) === String(item.productId)) : null;
      if (product) setViewingProduct(product);
      else setProductModalError("Không tìm thấy thông tin đầy đủ của sản phẩm.");
    } catch (error) {
      setProductModalError(error.message || "Không tải được thông tin sản phẩm.");
    } finally {
      setProductModalLoading(false);
    }
  }
  useEffect(() => {
    if (!o?.externalCarrier) return;
    setExternalForm({ shipping_fee: formatMoneyInput(o.shippingFee), carrier: o.externalCarrier, tracking_code: o.externalTrackingCode, delivery_estimate: o.externalDeliveryEstimate, staff_note: o.externalStaffNote || "" });
  }, [o?.serverId, o?.externalCarrier, o?.externalTrackingCode, o?.externalDeliveryEstimate]);
  useEffect(() => {
    if (!o?.serverId || o.source !== "COUNTER" || !["BANK", "PAYOS"].includes(o.payment.method) || o.payment.status === "PAID" || o.status === "CANCELLED") return;
    let active = true;
    setQrLoading(true);
    api(`/api/orders/${o.serverId}/payos/counter`, { method: "POST", token: loadToken() })
      .then((payment) => { if (active) { setQrPayment(payment); setQrError(""); } })
      .catch((error) => { if (active) setQrError(error.message || "Không tạo được mã QR thanh toán."); })
      .finally(() => { if (active) setQrLoading(false); });
    return () => { active = false; };
  }, [o?.serverId, o?.source, o?.payment.method, o?.payment.status, o?.status]);
  useEffect(() => {
    if (!o?.serverId || o.source !== "COUNTER" || !["BANK", "PAYOS"].includes(o.payment.method) || o.payment.status === "PAID" || o.status === "CANCELLED") return;
    const timer = setInterval(() => actions.loadOrder(Number(id)), 10000);
    return () => clearInterval(timer);
  }, [id, o?.serverId, o?.source, o?.payment.method, o?.payment.status, o?.status, actions]);
  useEffect(() => {
    if (!qrPayment?.expiresAt) return;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [qrPayment?.expiresAt]);
  if (loading) return <AdminOrderDetailSkeleton />;
  if (failed || !o || !o.serverId) return <div className="panel"><Empty title="Không tìm thấy đơn" action={<Link className="btn" href="/admin/orders">Về danh sách</Link>} /></div>;
  const install = o.items.reduce((s, it) => s + (it.install || 0) * it.qty, 0);
  const canEditLoc = !["SCHEDULED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"].includes(o.status);
  const canCancel = ["PENDING", "CONFIRMED", "READY", "SCHEDULED", "FAILED"].includes(o.status);
  const canConfirmOrder = o.status === "PENDING" && (!["BANK", "PAYOS"].includes(o.payment.method) || o.payment.status === "PAID") && (o.deliveryRegion !== "OUTSIDE" || o.externalShippingStatus === "APPROVED");
  const paymentSeconds = qrPayment?.expiresAt ? Math.max(0, Math.ceil((new Date(qrPayment.expiresAt).getTime() - clock) / 1000)) : 0;
  const refreshPaymentCode = async () => {
    setQrLoading(true);
    setQrError("");
    try {
      const payment = await api(`/api/orders/${o.serverId}/payos/counter`, { method: "POST", token: loadToken() });
      setQrPayment(payment);
      setClock(Date.now());
    } catch (error) { setQrError(error.message || "Không tạo được mã QR thanh toán."); }
    finally { setQrLoading(false); }
  };
  const saveOrderDetails = async () => {
    setEditBusy(true);
    setEditError("");
    try {
      await api(`/api/orders/${o.serverId}/details`, {
        method: "PATCH",
        token: loadToken(),
        body: {
          customer_name: editDetails.customerName.trim(),
          phone: editDetails.phone.trim(),
          address: editDetails.address.trim(),
          delivery_date: editDetails.deliveryDate,
          time_window_start: editDetails.start,
          time_window_end: editDetails.end,
          note: editDetails.note,
        },
      });
      await actions.loadOrder(o.id);
      setEditDetails(null);
    } catch (error) { setEditError(error.message || "Không lưu được thông tin đơn."); }
    finally { setEditBusy(false); }
  };
  const displayName = o?.isGift ? o.customerName : (o?.recipientName || o?.customerName);
  const displayPhone = o?.isGift ? o.phone : (o?.recipientPhone || o?.phone);

  return (
    <>
      <Link href="/admin/orders" className="small muted">‹ Đơn hàng</Link>
      <PageHead title={`Đơn ${o.code}`} sub={`Đặt lúc ${dateTime(o.createdAt)}, giao ${dateLabel(o.deliveryDate).toLowerCase()} khung ${o.window.start}–${o.window.end}`}>
        <OrderBadge status={o.status} />
        <Can perm="order.confirm">
          {["PENDING", "CONFIRMED", "READY"].includes(o.status) && !o.routeId && <button className="btn secondary" onClick={() => { setEditError(""); setEditDetails({ customerName: o.recipientName || o.customerName, phone: o.recipientPhone || o.phone, address: o.address, deliveryDate: o.deliveryDate, start: o.window.start, end: o.window.end, note: o.note || "" }); }}>Sửa thông tin đơn</button>}
          {o.status !== "CANCELLED" && o.payment.method === "BANK" && o.payment.status === "PENDING" && <button className="btn go" onClick={() => actions.markOrderPaid(o.id)}>Xác nhận đã nhận tiền</button>}
          {canConfirmOrder && <button className="btn" disabled={Boolean(statusBusy)} aria-busy={statusBusy === "CONFIRMED"} onClick={() => updateOrderStatus("CONFIRMED")}>{statusBusy === "CONFIRMED" ? <><span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} aria-hidden="true" /> Đang xử lý…</> : "Xác nhận đơn"}</button>}
          {o.status === "PENDING" && o.deliveryRegion === "OUTSIDE" && o.externalShippingStatus !== "APPROVED" && <span className="small muted">Đang chờ khách xác nhận phí vận chuyển</span>}
          {o.status === "CONFIRMED" && <button className="btn" disabled={Boolean(statusBusy)} aria-busy={statusBusy === "READY"} onClick={() => updateOrderStatus("READY")}>{statusBusy === "READY" ? <><span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} aria-hidden="true" /> Đang xử lý…</> : "Đã chuẩn bị hàng"}</button>}
          {["PENDING", "CONFIRMED"].includes(o.status) && <button className="btn secondary" onClick={() => setInfoRequest("")}>Yêu cầu bổ sung</button>}
        </Can>
        <Can perm="order.cancel">
          {canCancel && <button className="btn secondary" onClick={() => setCancel(true)}>Huỷ đơn</button>}
        </Can>
      </PageHead>

      <div className="grid-3">
        <div className="stack">
          {o.deliveryRegion === "OUTSIDE" && <section className="panel panel-pad stack-sm">
            <h3>Vận chuyển ngoài tỉnh</h3>
            <p className="small muted">Nhập thông tin từ đơn vị vận chuyển; khách cần xác nhận phí trước khi xử lý đơn.</p>
            {o.externalCarrier && <p className="small">{o.externalCarrier} · {o.externalTrackingCode} · {vnd(o.shippingFee)} · {o.externalDeliveryEstimate}</p>}
            {o.status === "PENDING" && o.payment.status !== "PAID" && o.externalCarrier && <Can perm="order.confirm"><div className="row"><span className="small muted">Thanh toán: {o.payment.method === "PAYOS" ? "Thanh toán online" : "COD"}</span><button type="button" className="btn secondary sm" disabled={externalBusy} onClick={() => changeExternalPayment(o.payment.method === "PAYOS" ? "COD" : "PAYOS")}>Đổi sang {o.payment.method === "PAYOS" ? "COD" : "thanh toán online"}</button></div></Can>}
            {o.status === "PENDING" && o.payment.status !== "PAID" && !(o.payment.method === "PAYOS" && o.externalShippingStatus === "AWAITING_PAYMENT") && <Can perm="order.confirm"><form className="stack-sm" onSubmit={saveExternalQuote}>
              <label className="field"><span>Phí giao hàng (₫)</span><input className="input" type="text" inputMode="numeric" required value={externalForm.shipping_fee} onChange={(e) => setExternalForm({ ...externalForm, shipping_fee: formatMoneyInput(e.target.value) })} /></label>
              <label className="field"><span>Đơn vị vận chuyển</span><input className="input" required maxLength={120} value={externalForm.carrier} onChange={(e) => setExternalForm({ ...externalForm, carrier: e.target.value })} /></label>
              <label className="field"><span>Mã vận đơn</span><input className="input" required maxLength={120} value={externalForm.tracking_code} onChange={(e) => setExternalForm({ ...externalForm, tracking_code: e.target.value })} /></label>
              <label className="field"><span>Thời gian giao dự kiến</span><input className="input" required maxLength={255} value={externalForm.delivery_estimate} onChange={(e) => setExternalForm({ ...externalForm, delivery_estimate: e.target.value })} /></label>
              <label className="field"><span>Ghi chú gửi khách</span><textarea className="input" maxLength={1000} value={externalForm.staff_note} onChange={(e) => setExternalForm({ ...externalForm, staff_note: e.target.value })} /></label>
              {externalError && <div className="notice bad">{externalError}</div>}{externalMessage && <div className="notice">{externalMessage}</div>}<button className="btn" disabled={externalBusy}>{externalBusy ? "Đang lưu…" : "Lưu báo phí"}</button>
            </form></Can>}
          </section>}
          <section className="panel">
            <div className="panel-head"><h3>Sản phẩm</h3><span className="small muted">Lắp đặt dự kiến {install} phút</span></div>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Sản phẩm</th><th className="num">Đơn giá</th><th className="num">SL</th><th className="num">Thành tiền</th></tr></thead>
                <tbody>
                  {o.items.map((it) => (
                    <tr key={it.productId}><td><button type="button" onClick={() => openProductDetails(it)} style={{ padding: 0, border: 0, background: "none", color: "var(--road)", font: "inherit", textAlign: "left", textDecoration: "none", cursor: "pointer" }}>{it.name}</button></td><td className="num">{vnd(it.price)}</td><td className="num">{it.qty}</td><td className="num">{vnd(it.price * it.qty)}</td></tr>
                  ))}
                  <tr><td colSpan={3} className="muted">Phí giao hàng</td><td className="num">{o.shippingFee ? vnd(o.shippingFee) : "Miễn phí"}</td></tr>
                  <tr><td colSpan={3}><b>Tổng cộng</b></td><td className="num"><b className="price">{vnd(o.total)}</b></td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h3>Vị trí giao hàng</h3>
              <Can perm="order.edit_location">{canEditLoc && <button className="btn secondary sm" onClick={() => setLoc({ lat: o.lat ?? "", lng: o.lng ?? "", address: o.address })}>Sửa vị trí</button>}</Can>
            </div>
            <div className="panel-body stack">
              <div className="small"><b>{o.address}</b>{o.district && <span className="muted">, {o.district}</span>}</div>
              {o.lat == null ? (
                <div className="notice warn">Chưa xác định được toạ độ từ địa chỉ khách nhập. Có thể chuẩn bị hàng, nhưng cần cập nhật vị trí trước khi xếp tuyến.</div>
              ) : (
                <>
                  <div className="small muted">Toạ độ {o.lat}, {o.lng}.</div>
                  <a className="btn secondary" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lng}`}>Xem trên Google Maps</a>
                </>
              )}
            </div>
          </section>

          {o.routeId && <section className="panel panel-pad small"><b>Tuyến {o.routeId} · điểm {o.sequence}</b><Can perm="dispatch.view"><div><Link href={`/admin/routes/${o.routeId}`}>Xem tuyến giao</Link></div></Can></section>}
        </div>

        <div className="stack">
          {o.source === "COUNTER" && ["BANK", "PAYOS"].includes(o.payment.method) && o.payment.status !== "PAID" && o.status !== "CANCELLED" && (
            <section className="panel panel-pad stack-sm">
              <h3>Thanh toán chuyển khoản</h3>
              {qrPayment?.qrCode && paymentSeconds > 0 ? <>
                <p className="small muted">Quét mã QR để thanh toán <b>{vnd(o.total)}</b>. Mã còn hiệu lực {Math.floor(paymentSeconds / 60)}:{String(paymentSeconds % 60).padStart(2, "0")}.</p>
                <div style={{ width: "fit-content", background: "#fff", padding: 12, borderRadius: 12, border: "1px solid var(--line, #dbe3ed)" }}><QRCodeSVG value={qrPayment.qrCode} size={220} title={`Mã QR thanh toán ${o.code}`} /></div>
                {qrPayment.details && <div className="small stack-sm"><div>Ngân hàng: <b>{qrPayment.details.bankCode}</b></div><div>Số tài khoản: <b>{qrPayment.details.accountNumber}</b></div>{qrPayment.accountName && <div>Chủ tài khoản: <b>{qrPayment.accountName}</b></div>}<div>Nội dung: <b>{qrPayment.details.transferContent}</b></div></div>}
                <a className="btn secondary" href={qrPayment.checkoutUrl} target="_blank" rel="noreferrer">Mở trang thanh toán PayOS</a>
              </> : <>
                <p className="small muted">{qrPayment?.expiresAt ? "Mã thanh toán đã hết hạn mà đơn chưa được thanh toán." : "Tạo mã QR để khách thanh toán đơn hàng."}</p>
                <button className="btn" disabled={qrLoading} onClick={refreshPaymentCode}>{qrLoading ? "Đang tạo mã…" : "Tạo lại mã thanh toán"}</button>
              </>}
              {qrError && <div className="notice bad">{qrError}</div>}
            </section>
          )}
          <section className="panel panel-pad stack-sm small">
            <h3>Khách hàng</h3>
            <div><b>{displayName}</b></div>
            <div><a href={`tel:${displayPhone}`} style={{ color: "var(--road)" }}>{displayPhone}</a></div>
            <div className="muted">{PAYMENT_METHOD[o.payment.method]}, {o.payment.status === "PAID" ? "đã thanh toán" : "chưa thanh toán"}</div>
            {o.isGift && <div className="notice">Đơn đặt hộ · Người nhận: <b>{o.recipientName}</b> · <a href={`tel:${o.recipientPhone}`}>{o.recipientPhone}</a></div>}
            {o.source === "COUNTER" && <div className="tiny muted">Đơn nhập tại quầy</div>}
            {o.note && <div className="notice">Ghi chú: {o.note}</div>}
            {o.failReason && <div className="notice bad">Lý do giao thất bại: {o.failReason}</div>}
          </section>
          <section className="panel panel-pad">
            <h3 style={{ marginBottom: 14 }}>Lịch sử</h3>
            {o.history.filter((event) => event.note?.startsWith("CẢNH BÁO ĐỐI SOÁT PayOS")).map((event, index) => <div className="notice bad" key={`payment-alert-${index}`} style={{ marginBottom: 10 }}><b>Cần đối soát PayOS</b><div className="small">{event.note}</div><div className="tiny muted">{dateTime(event.at)}</div></div>)}
            <OrderTimeline order={o} showActor />
          </section>
        </div>
      </div>

      {cancel && <CancelOrderModal order={o} onClose={() => setCancel(null)} />}

      {editDetails && <Modal title={`Sửa thông tin ${o.code}`} onClose={() => !editBusy && setEditDetails(null)} footer={<><button className="btn secondary" disabled={editBusy} onClick={() => setEditDetails(null)}>Huỷ</button><button className="btn" disabled={editBusy} onClick={saveOrderDetails}>{editBusy ? "Đang lưu…" : "Lưu thay đổi"}</button></>}>
        <div className="form-grid">
          <Field label="Tên khách nhận hàng"><input className="input" maxLength={120} value={editDetails.customerName} onChange={(event) => setEditDetails({ ...editDetails, customerName: event.target.value })} /></Field>
          <Field label="Số điện thoại"><input className="input" type="tel" maxLength={11} value={editDetails.phone} onChange={(event) => setEditDetails({ ...editDetails, phone: event.target.value })} /></Field>
          <Field label="Địa chỉ giao" full><input className="input" maxLength={255} value={editDetails.address} onChange={(event) => setEditDetails({ ...editDetails, address: event.target.value })} /></Field>
          <Field label="Ngày giao"><input className="input" type="date" min={ymd()} value={editDetails.deliveryDate} onChange={(event) => setEditDetails({ ...editDetails, deliveryDate: event.target.value })} /></Field>
          <div className="form-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="Từ"><input className="input" type="time" value={editDetails.start} onChange={(event) => setEditDetails({ ...editDetails, start: event.target.value })} /></Field>
            <Field label="Đến"><input className="input" type="time" value={editDetails.end} onChange={(event) => setEditDetails({ ...editDetails, end: event.target.value })} /></Field>
          </div>
          <Field label="Ghi chú" full><textarea className="input" rows={3} maxLength={255} value={editDetails.note} onChange={(event) => setEditDetails({ ...editDetails, note: event.target.value })} /></Field>
          {editError && <div className="notice bad full">{editError}</div>}
          <p className="small muted full">Đổi địa chỉ sẽ xóa vị trí ghim hiện tại; hãy ghim lại trước khi xếp tuyến.</p>
        </div>
      </Modal>}

      {infoRequest != null && (
        <Modal title={`Yêu cầu bổ sung cho ${o.code}`} onClose={() => setInfoRequest(null)}
          footer={<><button className="btn secondary" onClick={() => setInfoRequest(null)}>Đóng</button><button className="btn" disabled={infoRequest.trim().length < 5} onClick={async () => { const ok = await actions.requestOrderInfo(o.id, infoRequest.trim()); if (ok) setInfoRequest(null); }}>Gửi yêu cầu</button></>}>
          <Field label="Thông tin cần khách xác nhận" full><textarea className="input" rows={4} maxLength={255} value={infoRequest} onChange={(e) => setInfoRequest(e.target.value)} placeholder="Ví dụ: vui lòng xác nhận số nhà hoặc thời gian có thể nhận hàng" /></Field>
          <p className="small muted" style={{ marginTop: 8 }}>Yêu cầu được lưu vào lịch sử đơn. Nhân viên cần liên hệ khách qua kênh hiện có.</p>
        </Modal>
      )}

      {pickerOpen && loc && <LocationPicker initial={loc} onClose={() => setPickerOpen(false)} onSelect={(location) => { setLoc((current) => ({ ...current, ...location, address: location.address || current.address })); setPickerOpen(false); }} />}
      {loc && (
        <Modal title="Sửa vị trí giao hàng" onClose={() => setLoc(null)}
          footer={<><button className="btn secondary" onClick={() => setLoc(null)}>Huỷ</button><button className="btn" disabled={!Number.isFinite(Number(loc.lat)) || !Number.isFinite(Number(loc.lng)) || !Number(loc.lat) || !Number(loc.lng)} onClick={() => {
            const lat = Number(loc.lat), lng = Number(loc.lng);
            if (!lat || !lng) return;
            actions.setOrderLocation(o.id, lat, lng, loc.address);
            setLoc(null);
          }}>Lưu vị trí</button></>}>
          <div className="form-grid">
            <Field label="Địa chỉ" full><input className="input" value={loc.address} onChange={(e) => setLoc({ ...loc, address: e.target.value })} /></Field>
            <Field label="Vĩ độ"><input className="input" value={loc.lat} onChange={(e) => setLoc({ ...loc, lat: e.target.value })} placeholder="21.0xxx" /></Field>
            <Field label="Kinh độ"><input className="input" value={loc.lng} onChange={(e) => setLoc({ ...loc, lng: e.target.value })} placeholder="105.8xxx" /></Field>
            <button type="button" className="btn secondary full" onClick={() => setPickerOpen(true)}>Chọn vị trí trên bản đồ</button>
            <p className="small muted full">Cần có tọa độ vị trí giao hàng. Gọi khách xác nhận và kiểm tra lại địa chỉ trước khi lưu.</p>
          </div>
        </Modal>
      )}
      {viewingProduct && (
        <Modal wide title={viewingProduct.name} onClose={() => { setViewingProduct(null); setProductModalError(""); }} footer={<button className="btn secondary" onClick={() => { setViewingProduct(null); setProductModalError(""); }}>Đóng</button>}>
          {productModalLoading ? <Loading /> : productModalError ? <div className="notice warn">{productModalError}</div> : <>
            <div className="row" style={{ alignItems: "flex-start", gap: 24, flexWrap: "wrap" }}>
              <div style={{ width: 220, minHeight: 180, flex: "none", display: "grid", placeItems: "center", border: "1px solid var(--line)", borderRadius: 12, padding: 12 }}>
                {viewingProduct.imageUrl ? <img src={viewingProduct.imageUrl} alt={viewingProduct.name} style={{ width: "100%", maxHeight: 220, objectFit: "contain" }} /> : <span className="muted">Chưa có hình ảnh</span>}
              </div>
              <div style={{ flex: "1 1 300px" }}>
                <div className="tiny muted">Mã sản phẩm: {viewingProduct.sku || "—"}</div>
                <h3 style={{ margin: "8px 0" }}>{viewingProduct.name}</h3>
                <div className="small muted">{viewingProduct.brand || "Chưa có hãng"} · {categories.find((category) => category.id === viewingProduct.category)?.name || viewingProduct.category || "Chưa phân loại"}</div>
                <div className="row" style={{ marginTop: 14, gap: 18 }}><strong>{vnd(viewingProduct.price)}</strong>{viewingProduct.oldPrice > viewingProduct.price && <span className="strike">{vnd(viewingProduct.oldPrice)}</span>}</div>
                <p style={{ whiteSpace: "pre-wrap" }}>{viewingProduct.description || "Chưa có mô tả sản phẩm."}</p>
                {(viewingProduct.images || []).length > 1 && <div className="row" style={{ flexWrap: "wrap", marginTop: 12 }}>{viewingProduct.images.map((image, index) => <img key={`${image.imageUrl}-${index}`} src={image.imageUrl} alt={`${viewingProduct.name} ${index + 1}`} style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }} />)}</div>}
              </div>
            </div>
            <div className="form-grid" style={{ marginTop: 20 }}>
              <div><span className="tiny muted">Giá nhập</span><div>{viewingProduct.costPrice == null ? "—" : vnd(viewingProduct.costPrice)}</div></div>
              <div><span className="tiny muted">Tồn kho</span><div>{viewingProduct.stock ?? 0}</div></div>
              <div><span className="tiny muted">Trạng thái</span><div>{viewingProduct.active ? "Đang bán" : "Đã ẩn"}</div></div>
              <div><span className="tiny muted">Bảo hành</span><div>{viewingProduct.warranty ? `${viewingProduct.warranty} tháng` : "—"}</div></div>
              <div><span className="tiny muted">Thể tích</span><div>{viewingProduct.volume ?? "—"} m³</div></div>
              <div><span className="tiny muted">Trọng lượng</span><div>{viewingProduct.weight == null ? "—" : `${viewingProduct.weight} kg`}</div></div>
              <div><span className="tiny muted">Lắp đặt</span><div>{viewingProduct.install ? `${viewingProduct.install} phút` : "—"}</div></div>
              <div><span className="tiny muted">Chu kỳ bảo dưỡng</span><div>{viewingProduct.maintenanceIntervalMonths ? `${viewingProduct.maintenanceIntervalMonths} tháng` : "—"}</div></div>
              <div><span className="tiny muted">Kích thước kiện (D × R × C)</span><div>{[viewingProduct.packageLengthCm, viewingProduct.packageWidthCm, viewingProduct.packageHeightCm].some((value) => value != null) ? `${viewingProduct.packageLengthCm ?? "—"} × ${viewingProduct.packageWidthCm ?? "—"} × ${viewingProduct.packageHeightCm ?? "—"} cm` : "—"}</div></div>
              <div><span className="tiny muted">Trọng lượng kiện</span><div>{viewingProduct.packageWeightKg == null ? "—" : `${viewingProduct.packageWeightKg} kg`}</div></div>
            </div>
            <h4 style={{ margin: "20px 0 8px" }}>Thông số kỹ thuật</h4>
            {(viewingProduct.specificationRows || []).length ? <div className="form-grid">{viewingProduct.specificationRows.map((row) => <div key={row.key}><span className="tiny muted">{row.label}</span><div>{row.display}</div></div>)}</div> : <p className="small muted">Chưa nhập thông số kỹ thuật.</p>}
            {viewingProduct.specificationsSource && <p className="tiny muted">Nguồn: {viewingProduct.specificationsSource}</p>}
          </>}
        </Modal>
      )}
    </>
  );
}

export default function AdminOrderDetail() {
  return <RequirePerm perm="order.view_all"><Detail /></RequirePerm>;
}

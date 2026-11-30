"use client";

import CancelOrderModal from "@/components/CancelOrderModal";
import LocationPicker from "@/components/LocationPicker";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, loadToken, resolveUrl } from "@/lib/api";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ORDER_STATUS, useStore } from "@/lib/store";
import { addDays, dateLabel, vnd, ymd } from "@/lib/format";
import { Can, RequirePerm } from "@/components/Guard";
import { PageHead } from "@/components/AdminShell";
import { AdminTableSkeleton, Empty, OrderBadge, Seg, Tabs } from "@/components/ui";

const PAGE = 30;

function Orders() {
  const router = useRouter();
  const { state, can, actions } = useStore();
  const params = useSearchParams();
  const expressOnly = params.get("delivery") === "express";
  const [supportRequests, setSupportRequests] = useState([]), [supportError, setSupportError] = useState('');
  useEffect(() => { api('/api/orders/payment-support', { token: loadToken() }).then(setSupportRequests).catch(e => setSupportError(e.message)); }, []);
  async function showSupportImage(id) {
    try { const response = await fetch(resolveUrl(`/api/orders/payment-support/${id}/image`), { headers: { Authorization: `Bearer ${loadToken()}` }, cache: 'no-store' }); if (!response.ok) throw new Error('Không tải được ảnh.'); const url = URL.createObjectURL(await response.blob()); window.open(url, '_blank', 'noopener,noreferrer'); setTimeout(() => URL.revokeObjectURL(url), 60000); } catch (e) { setSupportError(e.message); }
  }
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState(false);
  const [tab, setTab] = useState(params.get("status") || (expressOnly ? "PENDING" : "ALL"));
  const [day, setDay] = useState("all");
  const [region, setRegion] = useState(params.get("region") || "all");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState([]);
  const [page, setPage] = useState(1);
  const [cancelOrder, setCancelOrder] = useState(null);
  const [locationOrder, setLocationOrder] = useState(null);
  const [busyOrderIds, setBusyOrderIds] = useState(() => new Set());
  const orderActionLock = useRef(new Set());
  const today = ymd();

  useEffect(() => { actions.loadOrders().then(ok => { setOrdersError(!ok); setOrdersLoading(false); }); }, []);
  useEffect(() => { setTab(expressOnly ? "PENDING" : (params.get("status") || "ALL")); setRegion(params.get("region") || "all"); setPage(1); setSel([]); }, [expressOnly, params]);

  const base = useMemo(() => {
    let l = [...state.orders];
    if (expressOnly) l = l.filter((o) => o.deliveryType === "EXPRESS");
    if (region !== "all") l = l.filter((o) => o.deliveryRegion === region);
    if (day === "today") l = l.filter((o) => o.deliveryDate === today);
    if (day === "tomorrow") l = l.filter((o) => o.deliveryDate === addDays(today, 1));
    if (day === "upcoming") l = l.filter((o) => o.deliveryDate >= today);
    if (q) {
      const k = q.toLowerCase();
      l = l.filter((o) => o.code.toLowerCase().includes(k) || o.customerName.toLowerCase().includes(k) || o.phone.includes(k) || o.address.toLowerCase().includes(k));
    }
    return l.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [state.orders, day, q, today, expressOnly, region]);

  const list = tab === "ALL" ? base : tab === "NOLOC" ? base.filter((o) => o.lat == null && !["CANCELLED", "DELIVERED"].includes(o.status)) : base.filter((o) => o.status === tab);
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE));
  const shown = list.slice((page - 1) * PAGE, page * PAGE);
  const count = (st) => base.filter((o) => o.status === st).length;
  const selected = list.filter((o) => sel.includes(o.id));
  const canConfirm = (o) => o.status === "PENDING" && (!["BANK", "PAYOS"].includes(o.payment.method) || o.payment.status === "PAID") && (o.deliveryRegion !== "OUTSIDE" || o.externalShippingStatus === "APPROVED");
  const confirmable = selected.filter(canConfirm);
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const runOrderAction = async (ids, action) => {
    if (!ids.length || ids.some((id) => orderActionLock.current.has(id))) return;
    ids.forEach((id) => orderActionLock.current.add(id));
    setBusyOrderIds(new Set(orderActionLock.current));
    try { await action(ids); }
    finally {
      ids.forEach((id) => orderActionLock.current.delete(id));
      setBusyOrderIds(new Set(orderActionLock.current));
    }
  };
  const renderActionLabel = (id, label) => busyOrderIds.has(id)
    ? <><span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} aria-hidden="true" /> Đang xử lý…</>
    : label;

  if (ordersLoading) return <AdminTableSkeleton title="Đơn hàng" />;
  if (ordersError) return <div className="notice bad">Không tải được đơn từ máy chủ. Vui lòng tải lại trang.</div>;
  return (
    <>
      <PageHead title={expressOnly ? "Đơn hàng hỏa tốc" : "Đơn hàng"} sub="Xác nhận đơn, chuẩn bị hàng và theo dõi tình trạng giao.">
        <input className="input" style={{ width: 260 }} placeholder="Tìm mã đơn, tên, SĐT, địa chỉ" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Tìm đơn" />
        <select className="input" aria-label="Khu vực giao hàng" value={region} onChange={(e) => { setRegion(e.target.value); setPage(1); }}><option value="all">Tất cả khu vực</option><option value="LOCAL">Trong tỉnh</option><option value="OUTSIDE">Ngoài tỉnh</option></select>
        <Seg value={day} onChange={(v) => { setDay(v); setPage(1); }} items={[
          { value: "all", label: "Tất cả ngày" }, { value: "today", label: "Hôm nay" },
          { value: "tomorrow", label: "Ngày mai" }, { value: "upcoming", label: "Sắp giao" },
        ]} />
      </PageHead>

      {(supportRequests.length > 0 || supportError) && <section className="panel panel-pad stack-sm"><h3>Yêu cầu hỗ trợ thanh toán</h3>{supportError && <div className="notice bad">{supportError}</div>}{supportRequests.map(r => <div key={r.id} className="notice"><Link href={`/admin/orders/${r.order_id}`}><b>Đơn {r.code}</b></Link><div>{r.message}</div>{r.has_image && <button className="btn secondary sm" onClick={() => showSupportImage(r.id)}>Xem ảnh giao dịch</button>}</div>)}</section>}
      <div className="panel">
        <div style={{ padding: "0 12px" }}>
          <Tabs value={tab} onChange={(v) => { setTab(v); setSel([]); setPage(1); }} items={[
            { value: "ALL", label: "Tất cả", count: base.length },
            ...["PENDING", "CONFIRMED", "READY", "SCHEDULED", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED", "CANCELLED"].map((s) => ({ value: s, label: ORDER_STATUS[s].label, count: count(s) })),
            { value: "NOLOC", label: "Thiếu vị trí", count: base.filter((o) => o.lat == null && !["CANCELLED", "DELIVERED"].includes(o.status)).length },
          ]} />
        </div>
        {selected.length > 0 && (
          <div className="row" style={{ padding: "10px 16px", background: "var(--road-soft)", borderBottom: "1px solid var(--line)" }}>
            <b className="small">Đã chọn {selected.length} đơn</b>
            <Can perm="order.confirm">
              <button className="btn sm" disabled={!confirmable.length || confirmable.some((o) => busyOrderIds.has(o.id))} aria-busy={confirmable.some((o) => busyOrderIds.has(o.id))} onClick={async () => { await runOrderAction(confirmable.map((o) => o.id), actions.confirmOrders); setSel([]); }}>{confirmable.some((o) => busyOrderIds.has(o.id)) ? renderActionLabel(confirmable.find((o) => busyOrderIds.has(o.id)).id, "Xác nhận") : <>Xác nhận {confirmable.length ? `(${confirmable.length})` : ""}</>}</button>
              <button className="btn sm secondary" disabled={!selected.some((o) => o.status === "CONFIRMED") || selected.some((o) => busyOrderIds.has(o.id))} aria-busy={selected.some((o) => busyOrderIds.has(o.id))} onClick={async () => { await runOrderAction(selected.filter((o) => o.status === "CONFIRMED").map((o) => o.id), actions.markReady); setSel([]); }}>{selected.some((o) => busyOrderIds.has(o.id)) ? "Đang xử lý…" : "Đã chuẩn bị hàng"}</button>
            </Can>
            <button className="btn ghost sm" onClick={() => setSel([])}>Bỏ chọn</button>
          </div>
        )}
        {list.length === 0 ? (
          <Empty title="Không có đơn nào">Thử đổi bộ lọc ngày hoặc trạng thái.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {can("order.confirm") && <th style={{ width: 36 }}><input type="checkbox" aria-label="Chọn tất cả" checked={shown.length > 0 && shown.every((o) => sel.includes(o.id))} onChange={(e) => setSel(e.target.checked ? shown.map((o) => o.id) : [])} /></th>}
                  <th>Mã đơn</th><th>Khách hàng</th><th>Giao</th><th>Sản phẩm</th><th className="num">Tổng</th><th>Trạng thái</th><th></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((o) => {
                  return (
                    <tr
                      key={o.id}
                      className={`order-row-clickable ${sel.includes(o.id) ? "selected" : ""}`}
                      role="link"
                      tabIndex={0}
                      aria-label={`Mở chi tiết đơn ${o.code}`}
                      onClick={(event) => {
                        if (event.target.closest("a, button, input, select, textarea, label")) return;
                        router.push(`/admin/orders/${o.id}`);
                      }}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget || !["Enter", " "].includes(event.key)) return;
                        event.preventDefault();
                        router.push(`/admin/orders/${o.id}`);
                      }}
                    >
                      {can("order.confirm") && <td><input type="checkbox" aria-label={`Chọn ${o.code}`} checked={sel.includes(o.id)} onChange={() => toggle(o.id)} /></td>}
                      <td><Link href={`/admin/orders/${o.id}`} className="strong" style={{ color: "var(--road)" }}>{o.code}</Link></td>
                      <td>{o.customerName}<div className="tiny muted">{o.phone}</div></td>
                      <td className="nowrap">
                        {dateLabel(o.deliveryDate)}<div className="tiny muted">{o.window.start}–{o.window.end}</div>
                        {(o.lat == null || o.lng == null) && <Can perm="order.edit_location"><button type="button" className="tiny ghost" style={{ color: "var(--move)", fontWeight: 600, padding: 0, border: 0, background: "transparent", cursor: "pointer" }} onClick={() => setLocationOrder(o)} title="Thêm vị trí giao hàng">Chưa có vị trí</button></Can>}
                      </td>
                      <td className="small" style={{ maxWidth: 260 }}>{o.items.map((i) => i.name).join(", ")}</td>
                      <td className="num">{vnd(o.total)}<div className="tiny muted">{o.payment.method === "BANK" ? (o.payment.status === "PAID" ? "Đã chuyển khoản" : "Chờ chuyển khoản") : o.payment.method === "PAYOS" ? (o.payment.status === "PAID" ? "Đã thanh toán PayOS" : "Chờ PayOS xác nhận") : (o.payment.status === "PAID" ? "Đã thu tiền" : "COD")}</div></td>
                      <td><OrderBadge status={o.status} />{o.routeId && <div className="tiny muted" style={{ marginTop: 4 }}>Tuyến {o.routeId}, điểm {o.sequence}</div>}</td>
                      <td className="nowrap">
                        <Can perm="order.confirm">
                          {canConfirm(o) && <button className="btn sm" disabled={busyOrderIds.has(o.id)} aria-busy={busyOrderIds.has(o.id)} onClick={() => runOrderAction([o.id], actions.confirmOrders)}>{renderActionLabel(o.id, "Xác nhận")}</button>}
                          {o.status === "PENDING" && o.payment.method === "BANK" && o.payment.status !== "PAID" && <Link className="btn sm secondary" href={`/admin/orders/${o.id}`}>Đối soát</Link>}
                          {o.status === "PENDING" && o.payment.method === "PAYOS" && o.payment.status !== "PAID" && <Link className="btn sm secondary" href={`/admin/orders/${o.id}`}>Xem PayOS</Link>}
                          {o.status === "PENDING" && o.deliveryRegion === "OUTSIDE" && o.externalShippingStatus === "AWAITING_QUOTE" && <Link className="btn sm secondary" href={`/admin/orders/${o.id}`}>Cập nhật phí đơn hàng</Link>}
                          {o.status === "PENDING" && o.deliveryRegion === "OUTSIDE" && o.externalShippingStatus === "AWAITING_CUSTOMER" && <span className="tiny muted">Chờ khách xác nhận phí</span>}
                          {o.status === "PENDING" && o.deliveryRegion === "OUTSIDE" && o.externalShippingStatus === "AWAITING_PAYMENT" && <span className="tiny muted">Chờ khách thanh toán</span>}
                          {o.status === "CONFIRMED" && <button className="btn sm secondary" disabled={busyOrderIds.has(o.id)} aria-busy={busyOrderIds.has(o.id)} onClick={() => runOrderAction([o.id], actions.markReady)}>{renderActionLabel(o.id, "Sẵn sàng")}</button>}
                        </Can>
                        <Can perm="order.cancel">{["PENDING", "CONFIRMED", "READY", "SCHEDULED", "FAILED"].includes(o.status) && <button className="btn ghost sm" onClick={() => setCancelOrder(o)}>Huỷ đơn</button>}</Can>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {list.length > PAGE && (
          <div className="row between" style={{ padding: 14 }}>
            <span className="small muted">Hiển thị {(page - 1) * PAGE + 1}–{Math.min(page * PAGE, list.length)} / {list.length} đơn · Trang {page} / {pageCount}</span>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn secondary" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Trước</button>
              <button className="btn secondary" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>Sau</button>
            </div>
          </div>
        )}
      </div>

      {cancelOrder && <CancelOrderModal order={cancelOrder} onClose={() => setCancelOrder(null)} />}
      {locationOrder && <LocationPicker initial={{ lat: locationOrder.lat ?? "", lng: locationOrder.lng ?? "", address: locationOrder.address }} onClose={() => setLocationOrder(null)} onSelect={async (location) => { await actions.setOrderLocation(locationOrder.id, Number(location.lat), Number(location.lng), location.address || locationOrder.address); setLocationOrder(null); }} />}
    </>
  );
}

export default function OrdersPage() {
  return (
    <RequirePerm perm="order.view_all">
      <Suspense fallback={<AdminTableSkeleton title="Đơn hàng" />}><Orders /></Suspense>
    </RequirePerm>
  );
}

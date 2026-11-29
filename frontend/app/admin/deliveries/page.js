"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api, loadToken } from "@/lib/api";
import { dateLabel, ymd } from "@/lib/format";
import { RequirePerm } from "@/components/Guard";
import { PageHead } from "@/components/AdminShell";
import DatePickerModal from "@/components/DatePickerModal";
import FilterSelect from "@/components/FilterSelect";
import { CalendarDays } from "lucide-react";
import { Empty, OrderBadge, RouteBadge, SkeletonTable } from "@/components/ui";

const ORDER_FILTERS = [
  ["ALL", "Tất cả"], ["PENDING", "Chờ xác nhận"], ["CONFIRMED", "Đã xác nhận"],
  ["READY", "Sẵn sàng giao"], ["SCHEDULED", "Đã xếp lịch"], ["OUT_FOR_DELIVERY", "Đang giao"],
  ["DELIVERED", "Đã giao"], ["FAILED", "Giao thất bại"], ["CANCELLED", "Đã hủy"],
];
const ROUTE_LABELS = { DRAFT: "Bản nháp", LOCKED: "Đã chốt tuyến", IN_PROGRESS: "Đang giao", DONE: "Tuyến hoàn tất" };
const ROUTE_FILTERS = [["ALL", "Tất cả"], ...Object.entries(ROUTE_LABELS).map(([value, label]) => [value, label])];

function DeliveryManagement() {
  const [date, setDate] = useState(ymd());
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [routes, setRoutes] = useState([]);
  const [orders, setOrders] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [orderStatus, setOrderStatus] = useState("ALL");
  const [routeStatus, setRouteStatus] = useState("ALL");
  const [shift, setShift] = useState("ALL");
  const [driverId, setDriverId] = useState("ALL");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      api(`/api/routes?${date === "ALL" ? "" : `route_date=${encodeURIComponent(date)}`}`, { token: loadToken() }),
      api(`/api/orders?${date === "ALL" ? "" : `delivery_date=${encodeURIComponent(date)}`}`, { token: loadToken() }),
      api("/api/drivers", { token: loadToken() }),
    ]).then(([nextRoutes, nextOrders, nextDrivers]) => {
      if (!active) return;
      setRoutes(nextRoutes || []); setOrders(nextOrders || []);
      setDrivers(nextDrivers || []);
    }).catch((e) => { if (active) setError(e.message || "Không tải được dữ liệu giao hàng."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [date]);

  const rows = useMemo(() => {
    const routeById = new Map(routes.map((route) => [String(route.id), route]));
    const stopsByOrder = new Map();
    for (const route of routes) for (const stop of route.stops || []) stopsByOrder.set(String(stop.order_id), { route, stop });
    const term = query.trim().toLocaleLowerCase("vi");
    return orders.map((order) => {
      const linked = stopsByOrder.get(String(order.id));
      const route = linked?.route || (order.route_id ? routeById.get(String(order.route_id)) : null);
      const stop = linked?.stop;
      const driverName = route?.driver_name || "";
      const haystack = [order.code, order.customer_name, order.recipient_name, order.phone, order.address, route?.code, driverName, route?.vehicle].join(" ").toLocaleLowerCase("vi");
      return { order, route, stop, driverName, haystack };
    }).filter(({ order, route, driverName, haystack }) =>
      (orderStatus === "ALL" || order.status === orderStatus) &&
      (routeStatus === "ALL" || (route?.status || "UNASSIGNED") === routeStatus) &&
      (shift === "ALL" || route?.shift === shift) &&
      (driverId === "ALL" || String(route?.driver_id) === driverId) &&
      (!term || haystack.includes(term))
    ).sort((a, b) => (a.route?.route_date || (date === "ALL" ? "9999-12-31" : date)).localeCompare(b.route?.route_date || date) || (a.stop?.sequence || 999) - (b.stop?.sequence || 999) || String(a.order.code).localeCompare(String(b.order.code)));
  }, [orders, routes, orderStatus, routeStatus, shift, driverId, query, date]);

  const summary = useMemo(() => ({
    total: orders.length,
    assigned: orders.filter((order) => ["SCHEDULED", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED"].includes(order.status)).length,
    active: orders.filter((order) => order.status === "OUT_FOR_DELIVERY").length,
    delivered: orders.filter((order) => order.status === "DELIVERED").length,
    failed: orders.filter((order) => order.status === "FAILED").length,
  }), [orders]);

  return <>
    <PageHead title="Quản lý giao hàng" sub="Theo dõi trạng thái giao từng đơn và tuyến giao theo ngày.">
      <div className="delivery-head-actions">
        <div className="delivery-date-label"><span>Ngày giao</span><button type="button" className="input delivery-date-input delivery-date-trigger" onClick={() => setDatePickerOpen(true)} aria-label={`Chọn ngày giao, hiện tại ${date === "ALL" ? "tất cả ngày" : date.split("-").reverse().join("/")}`}><span>{date === "ALL" ? "Tất cả ngày" : date.split("-").reverse().join("/")}</span><CalendarDays size={18} aria-hidden="true" /></button>
          <div className="row" style={{ gap: 4, marginTop: 4 }}>
            <button type="button" className={`btn sm ${date === "ALL" ? "" : "ghost"}`} onClick={() => setDate("ALL")}>Tất cả</button>
            <button type="button" className={`btn sm ${date === ymd() ? "" : "ghost"}`} onClick={() => setDate(ymd())}>Hôm nay</button>
            <button type="button" className={`btn sm ${date === (() => { const d = new Date(); d.setDate(d.getDate() + 1); return ymd(d); })() ? "" : "ghost"}`} onClick={() => { const d = new Date(); d.setDate(d.getDate() + 1); setDate(ymd(d)); }}>Ngày mai</button>
          </div>
        </div>
        <Link className="btn secondary delivery-dispatch-link" href={date === "ALL" ? "/admin/dispatch" : `/admin/dispatch?date=${date}`}>Mở điều phối</Link>
      </div>
    </PageHead>
    {datePickerOpen && date !== "ALL" && <DatePickerModal value={date} onClose={() => setDatePickerOpen(false)} onApply={(nextDate) => { setDate(nextDate); setDatePickerOpen(false); }} />}
    <div className="kpis" style={{ marginBottom: 16 }}>
      <div className="kpi"><div className="label">Đơn trong ngày</div><div className="value">{summary.total}</div></div>
      <div className="kpi"><div className="label">Đã được xếp tuyến</div><div className="value">{summary.assigned}</div><div className="tiny muted">Chưa đồng nghĩa đã giao</div></div>
      <div className="kpi"><div className="label">Đang giao</div><div className="value">{summary.active}</div></div>
      <div className="kpi"><div className="label">Đã giao / Thất bại</div><div className="value">{summary.delivered} / {summary.failed}</div></div>
    </div>
    <section className="panel panel-pad delivery-filters">
      <input className="input" placeholder="Tìm mã đơn, mã tuyến, khách, SĐT, địa chỉ" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Tìm đơn giao hàng" />
      <FilterSelect label="Lọc trạng thái đơn" value={orderStatus} onChange={setOrderStatus} options={ORDER_FILTERS.map(([value, label]) => ({ value, label: `Đơn: ${label}` }))} />
      <FilterSelect label="Lọc trạng thái tuyến" value={routeStatus} onChange={setRouteStatus} options={ROUTE_FILTERS.map(([value, label]) => ({ value, label: `Tuyến: ${label}` }))} />
      <FilterSelect label="Lọc ca giao" value={shift} onChange={setShift} options={[{ value: "ALL", label: "Tất cả ca" }, { value: "MORNING", label: "Ca sáng" }, { value: "AFTERNOON", label: "Ca chiều" }]} />
      <FilterSelect label="Lọc tài xế" value={driverId} onChange={setDriverId} options={[{ value: "ALL", label: "Tất cả tài xế" }, ...drivers.map((driver) => ({ value: String(driver.id), label: driver.name }))]} />
      <span className="small muted">{rows.length} đơn phù hợp</span>
    </section>
    {error && <div className="notice bad" role="alert">{error}</div>}
    {loading ? <SkeletonTable rows={5} cols={7} /> : rows.length === 0 ? <div className="panel"><Empty title="Không tìm thấy đơn giao hàng">Hãy đổi ngày hoặc bộ lọc để tìm thêm kết quả.</Empty></div> : <div className="panel table-wrap"><table className="table delivery-table">
      <thead><tr><th>Đơn hàng</th><th>Khách và địa chỉ</th><th>Giờ hẹn</th><th>Tuyến / ca</th><th>Tài xế / xe</th><th>Tiến độ tuyến</th><th>Trạng thái đơn</th></tr></thead>
      <tbody>{rows.map(({ order, route, stop }) => <tr key={order.id}>
        <td><Link className="strong" href={`/admin/orders/${order.id}`}>{order.code}</Link><div className="tiny muted">{dateLabel(order.delivery_date)}</div></td>
        <td>{order.recipient_name || order.customer_name}<div className="tiny muted">{order.recipient_phone || order.phone}</div><div className="tiny muted delivery-address" title={order.address}>{order.address}</div></td>
        <td style={{ fontSize: "0.875rem", whiteSpace: "nowrap" }}>{String(order.time_window_start || "").slice(0, 5) || "—"}–{String(order.time_window_end || "").slice(0, 5) || "—"}</td>
        <td style={{ whiteSpace: "nowrap" }}>{route ? <><Link href={`/admin/routes/${route.id}`} className="strong" style={{ fontSize: "0.875rem" }}>{route.code}</Link><div className="tiny muted">{route.shift === "AFTERNOON" ? "Ca chiều" : "Ca sáng"} · điểm {stop?.sequence ?? order.sequence ?? "—"}</div></> : <span className="muted">Chưa xếp tuyến</span>}</td>
        <td>{route?.driver_name || "Chưa phân công"}<div className="tiny muted">{route?.vehicle || ""}</div></td>
        <td>{route ? <><RouteBadge status={route.status} /><div className="tiny muted">{(route.stops || []).filter((item) => item.result === "DELIVERED").length}/{(route.stops || []).length} điểm đã giao</div></> : <span className="muted">Chưa có tuyến</span>}</td>
        <td><OrderBadge status={order.status} />{stop?.result === "FAILED" && stop.result_note && <div className="tiny" title={stop.result_note}>Lý do: {stop.result_note}</div>}</td>
      </tr>)}</tbody>
    </table></div>}
  </>;
}

export default function DeliveryManagementPage() {
  return <RequirePerm perm="dispatch.view"><DeliveryManagement /></RequirePerm>;
}

"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { dateLabel, ymd } from "@/lib/format";
import { loadToken, resolveUrl } from "@/lib/api";
import { RequirePerm } from "./Guard";
import { Avatar, RoleChip } from "./ui";
import ThemeToggle from "./ThemeToggle";

import {
  LayoutDashboard,
  ShoppingBag,
  Store,
  Truck,
  ClipboardList,
  Package,
  Users,
  Warehouse,
  FileBarChart2,
  UserCheck,
  ShieldCheck,
  Settings,
  History,
  Clock,
  MessageCircle,
  ExternalLink,
  LogOut,
  Menu,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";

export const NAV = [
  {
    group: "Vận hành",
    items: [
      { href: "/admin", label: "Tổng quan", perm: "dashboard.view", exact: true, icon: LayoutDashboard },
      { href: "/admin/orders", label: "Đơn hàng", perm: "order.view_all", icon: ShoppingBag },
      { href: "/admin/orders?region=LOCAL", label: "Đơn hàng trong tỉnh", perm: "order.view_all", icon: MapPin, query: { region: "LOCAL" } },
      { href: "/admin/orders?region=OUTSIDE", label: "Đơn hàng ngoại tỉnh", perm: "order.view_all", icon: MapPin, query: { region: "OUTSIDE" } },
      { href: "/admin/orders?delivery=express", label: "Đơn hàng hỏa tốc", perm: "order.view_all", icon: Truck, query: { delivery: "express" }, count: (state) => state.orders.filter((order) => order.deliveryType === "EXPRESS" && order.status === "PENDING").length },
      { href: "/admin/counter-orders", label: "Đơn tại quầy", perm: "order.create_counter", icon: Store },
      { href: "/admin/dispatch", label: "Điều phối giao hàng", perm: "dispatch.view", icon: Truck },
      { href: "/admin/deliveries", label: "Quản lý giao hàng", perm: "dispatch.view", icon: ClipboardList },
      { href: "/admin/products", label: "Sản phẩm", perm: "product.manage", icon: Package },
      { href: "/admin/customers", label: "Khách hàng", perm: "customer.view", icon: Users },
      { href: "/admin/messages", label: "Tin nhắn hỗ trợ", perm: "customer.view", icon: MessageCircle },
      { href: "/admin/warehouse", label: "Kho xuất hàng", perm: "fleet.manage", icon: Warehouse },
      { href: "/admin/fleet", label: "Tài xế và xe", perm: "fleet.manage", icon: Truck },
      { href: "/admin/reports", label: "Báo cáo", perm: "report.view", icon: FileBarChart2 },
    ],
  },
  {
    group: "Hệ thống",
    items: [
      { href: "/admin/users", label: "Tài khoản", perm: "user.manage", icon: UserCheck },
      { href: "/admin/roles", label: "Phân quyền", perm: "role.manage", icon: ShieldCheck },
      { href: "/admin/settings", label: "Cài đặt", perm: "settings.manage", icon: Settings },
      { href: "/admin/audit", label: "Nhật ký thao tác", perm: "audit.view", icon: History },
    ],
  },
];

export default function AdminShell({ children }) {
  return (
    <RequirePerm perm="backoffice.access">
      <Frame>{children}</Frame>
    </RequirePerm>
  );
}

function Frame({ children }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { state, user, can, actions } = useStore();
  const [open, setOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [clock, setClock] = useState("");

  useEffect(() => {
    if (!user?.id || !can("order.view_all")) return;
    actions.loadOrders();
    const token = loadToken();
    if (!token) return;
    let disposed = false;
    let reconnectTimer;
    let reconnectDelay = 1500;
    let activeSocket = null;
    const scheduleReconnect = () => {
      if (disposed) return;
      reconnectTimer = setTimeout(connect, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, 30000);
    };
    const connect = () => {
      if (disposed) return;
      const socketUrl = new URL(resolveUrl("/api/chat/socket"), window.location.href);
      socketUrl.protocol = socketUrl.protocol === "https:" ? "wss:" : "ws:";
      try { activeSocket = new WebSocket(socketUrl.toString(), ["thongvan-chat", `bearer.${token}`]); }
      catch { scheduleReconnect(); return; }
      const socket = activeSocket;
      socket.addEventListener("open", () => { reconnectDelay = 1500; });
      socket.addEventListener("message", (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === "ready") socket.send(JSON.stringify({ type: "subscribe_orders" }));
          if (payload.type === "orders_subscribed" || payload.type === "orders_changed") actions.loadOrders();
        } catch {}
      });
      socket.addEventListener("close", scheduleReconnect);
      socket.addEventListener("error", () => socket.close());
    };
    connect();
    return () => { disposed = true; if (reconnectTimer) clearTimeout(reconnectTimer); activeSocket?.close(); };
  }, [user?.id]);

  useEffect(() => {
    const update = () => setClock(new Date().toLocaleTimeString("vi-VN"));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={`admin ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      {/* Mobile Drawer Backdrop */}
      <div
        className={`admin-sidebar-backdrop ${open ? "open" : ""}`}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      <aside id="admin-sidebar" className={`sidebar ${open ? "open" : ""}`} aria-label="Menu quản trị">
        <div className="sidebar-head row between" style={{ alignItems: "center", marginBottom: 12 }}>
          <Link href="/admin" className="logo" onClick={() => {  setOpen(false); }}>
            <img className="logo-image" src="/brand-logo.png" alt="Thông Vân — Quản trị" />
          </Link>
          <button
            type="button"
            className="sidebar-close-btn hide-desktop"
            onClick={() => setOpen(false)}
            aria-label="Đóng menu"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mobile Clock & Date in Drawer */}
        <div className="sidebar-clock-box hide-desktop">
          <div className="small muted">
            {dateLabel(ymd())}, {new Date().toLocaleDateString("vi-VN", { weekday: "short", day: "numeric", month: "numeric" })}
          </div>
          {clock && (
            <div className="admin-clock-badge row" style={{ gap: 6, alignItems: "center", width: "fit-content", marginTop: 4 }}>
              <Clock size={13} />
              <span>{clock}</span>
            </div>
          )}
        </div>

        {NAV.map((g) => {
          const items = g.items.filter((it) => can(it.perm));
          if (!items.length) return null;
          return (
            <div key={g.group} className="nav-group-wrap">
              <div className="group">{g.group}</div>
              {items.map((it) => {
                const queryMatches = !it.query || Object.entries(it.query).every(([key, value]) => searchParams.get(key) === value);
                const isOrderSubview = pathname === "/admin/orders" && (searchParams.has("delivery") || searchParams.has("region"));
                const on = it.exact ? pathname === it.href : pathname.startsWith(it.href.split("?")[0]) && queryMatches && !(it.href === "/admin/orders" && isOrderSubview);
                const n = it.count ? it.count(state) : 0;
                const IconComponent = it.icon;
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    className={on ? "on" : ""}
                    aria-current={on ? "page" : undefined}
                    onClick={() => {

                      setOpen(false);
                    }}
                  >
                    {IconComponent && <IconComponent size={16} className="nav-icon" />}
                    <span>{it.label}</span>
                    {n > 0 && <span className="count">{n}</span>}
                  </Link>
                );
              })}
            </div>
          );
        })}

        <div className="admin-sidebar-theme sidebar-foot-actions" style={{ padding: "12px 14px 4px" }}>
          <div className="tiny muted" style={{ marginBottom: 6, fontWeight: 600 }}>Giao diện:</div>
          <ThemeToggle variant="segmented" />
        </div>

        <div className="sidebar-foot-actions hide-desktop" style={{ paddingTop: 8 }}>
          <Link
            href="/"
            className="sidebar-foot-link row"
            style={{ color: "var(--muted)", gap: 8, padding: "8px 12px", borderRadius: "var(--r-sm)" }}
            onClick={() => {  setOpen(false); }}
          >
            <ExternalLink size={15} />
            <span>Vào cửa hàng</span>
          </Link>
        </div>

        <div className="me">
          <div className="user-avatar-wrap">
            <Avatar name={user.name} />
            <span className="user-online-dot" />
          </div>
          <div className="grow">
            <div className="truncate" style={{ color: "var(--ink)", fontWeight: 600, fontSize: 14 }} title={user.name}>
              {user.name}
            </div>
            <div className="tiny truncate" style={{ color: "var(--muted)" }} title={user.email}>
              {user.email}
            </div>
          </div>
          <button
            className="btn ghost sm hide-desktop"
            style={{ color: "var(--stop)", padding: "4px 8px" }}
            onClick={() => {

              actions.logout();
              router.push("/login");
            }}
            title="Đăng xuất"
            aria-label="Đăng xuất"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-top">
          <button
            className="btn ghost menu-toggle"
            onClick={() => {

              setOpen(true);
            }}
            aria-label="Mở menu quản trị"
          >
            <Menu size={20} />
          </button>

          <button
            type="button"
            className="btn ghost admin-sidebar-toggle"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            aria-label={sidebarCollapsed ? "Mở sidebar" : "Đóng sidebar"}
            aria-expanded={!sidebarCollapsed}
            aria-controls="admin-sidebar"
            title={sidebarCollapsed ? "Mở sidebar" : "Đóng sidebar"}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>

          <span className="admin-top-brand hide-desktop">Quản trị</span>

          <div className="admin-top-date hide-mobile">
            <span className="small muted">
              {dateLabel(ymd())}, {new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "numeric" })}
            </span>
            {clock && (
              <span className="admin-clock-badge row" style={{ gap: 6, alignItems: "center" }}>
                <Clock size={13} />
                <span>{clock}</span>
              </span>
            )}
          </div>

          <span className="grow" />

          <div className="admin-top-actions">
            <RoleChip role={user.role} />

            <div className="admin-header-theme">
              <ThemeToggle variant="dropdown" />
            </div>

            <Link
              href="/"
              className="btn ghost sm hide-mobile row"
              style={{ gap: 6 }}
              title="Vào trang cửa hàng"
            >
              <span>Cửa hàng</span>
              <ExternalLink size={13} />
            </Link>

            <button
              className="btn secondary sm admin-logout-btn"
              onClick={() => {

                actions.logout();
                router.push("/login");
              }}
              title="Đăng xuất"
              aria-label="Đăng xuất"
            >
              <LogOut size={14} />
              <span className="hide-mobile">Đăng xuất</span>
            </button>
          </div>
        </header>

        <div className="admin-content">{children}</div>
      </div>
    </div>
  );
}

export function PageHead({ title, sub, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}

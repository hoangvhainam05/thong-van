"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { useCategories } from "@/lib/categories";
import { homeFor, ROLES } from "@/lib/rbac";
import { api, loadToken } from "@/lib/api";
import { Avatar } from "./ui";
import { vnd } from "@/lib/format";

import {
  Search,
  ShoppingCart,
  Truck,
  Bell,
  Package,
  ShieldCheck,
  User,
  LogOut,
  Briefcase,
  X,
  Menu,
  ChevronRight,
  Sparkles,
} from "lucide-react";

function normalizeSearchText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .trim();
}

function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
}

function rankProductName(product, query) {
  const name = normalizeSearchText(product.name);
  if (!name) return -1;
  if (name === query) return 1000;
  if (name.startsWith(query)) return 900 - name.length * 0.01;
  const queryTokens = query.split(/\s+/).filter(Boolean);
  const nameTokens = name.split(/[^a-z0-9]+/).filter(Boolean);
  if (name.includes(query)) return 800 - name.indexOf(query) - name.length * 0.01;
  const compactQuery = query.replace(/\s+/g, "");
  const compactName = name.replace(/[^a-z0-9]/g, "");
  if (compactName.includes(compactQuery)) return 780 - compactName.indexOf(compactQuery) - name.length * 0.01;
  if (queryTokens.length > 1 && queryTokens.every((token) => name.includes(token))) return 700 - name.length * 0.01;
  if (queryTokens.length > 1 && queryTokens.every((token) => token.length >= 3)) {
    const tokenDistances = queryTokens.map((token) => Math.min(...nameTokens.map((nameToken) => editDistance(token, nameToken))));
    if (tokenDistances.every((distance) => distance <= 1)) {
      return 650 - tokenDistances.reduce((sum, distance) => sum + distance, 0) * 40 - name.length * 0.01;
    }
  }
  if (compactQuery.length < 3) return -1;

  const bestDistance = Math.min(...nameTokens.map((token) => editDistance(compactQuery, token)));
  const allowedDistance = compactQuery.length >= 7 ? 2 : 1;
  return bestDistance <= allowedDistance ? 500 - bestDistance * 50 - name.length * 0.01 : -1;
}

function CategoryBar({ hidden }) {
  const { categories } = useCategories();
  const params = useSearchParams();
  const pathname = usePathname();
  const current = pathname === "/products" ? params.get("cat") : null;
  return (
    <nav
      className={`shop-cats${hidden ? " is-hidden" : ""}`}
      aria-label="Danh mục sản phẩm"
      aria-hidden={hidden}
      inert={hidden}
    >
      <div className="shop-cats-inner">
        <Link
          href="/products"
          className={pathname === "/products" && !current ? "on" : ""}
        >
          <span>Tất cả</span>
        </Link>
        {categories.map((c) => (
          <Link
            key={c.id}
            href={`/products?cat=${c.id}`}
            className={current === c.id ? "on" : ""}
          >
            {c.name}
          </Link>
        ))}
      </div>
    </nav>
  );
}

function MobileSidebar({ open, onClose }) {
  const { categories } = useCategories();
  const { user, actions } = useStore();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [q, setQ] = useState("");
  const current = pathname === "/products" ? params.get("cat") : null;

  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <div
        className={`shop-sidebar-backdrop ${open ? "open" : ""}`}
        onClick={() => {

          onClose();
        }}
        aria-hidden="true"
      />
      <aside
        className={`shop-sidebar-drawer ${open ? "open" : ""}`}
        aria-label="Danh mục sản phẩm di động"
        aria-hidden={!open}
      >
        <div className="shop-sidebar-head">
          <div className="row" style={{ gap: 10, alignItems: "center" }}>
            <img className="shop-sidebar-logo" src="/brand-symbol.png" alt="" />
            <span style={{ fontWeight: 800, fontSize: 16, color: "#ffffff", letterSpacing: "-0.02em" }}>
              Thông Vân
            </span>
          </div>
          <button
            type="button"
            className="shop-sidebar-close btn-tactile"
            onClick={() => {

              onClose();
            }}
            aria-label="Đóng thanh điều hướng"
          >
            <X size={18} />
          </button>
        </div>

        <form
          className="shop-sidebar-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) {

              onClose();
              router.push(`/products?q=${encodeURIComponent(q.trim())}`);
            }
          }}
        >
          <Search size={15} className="sidebar-search-icon" aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm sản phẩm…"
            aria-label="Tìm sản phẩm"
          />
        </form>

        <div className="shop-sidebar-body">
          <div className="shop-sidebar-section-title">Danh mục sản phẩm</div>
          <nav className="shop-sidebar-nav">
            <Link
              href="/products"
              className={pathname === "/products" && !current ? "on" : ""}
              onClick={() => {

                onClose();
              }}
            >
              <span>Tất cả</span>
              <ChevronRight size={15} className="sidebar-chevron" />
            </Link>
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/products?cat=${c.id}`}
                className={current === c.id ? "on" : ""}
                onClick={() => {

                  onClose();
                }}
              >
                <span>{c.name}</span>
                <ChevronRight size={15} className="sidebar-chevron" />
              </Link>
            ))}
          </nav>

          <div className="shop-sidebar-divider" />
          <div className="shop-sidebar-section-title">Tiện ích & Mua sắm</div>
          <nav className="shop-sidebar-nav">
            <Link
              href="/track"
              className={pathname === "/track" ? "on" : ""}
              onClick={() => {

                onClose();
              }}
            >
              <div className="row" style={{ gap: 8, alignItems: "center" }}>
                <Truck size={16} />
                <span>Tra cứu đơn hàng</span>
              </div>
              <ChevronRight size={15} className="sidebar-chevron" />
            </Link>
            <Link
              href="/cart"
              className={pathname === "/cart" ? "on" : ""}
              onClick={() => {

                onClose();
              }}
            >
              <div className="row" style={{ gap: 8, alignItems: "center" }}>
                <ShoppingCart size={16} />
                <span>Giỏ hàng</span>
              </div>
              <ChevronRight size={15} className="sidebar-chevron" />
            </Link>
          </nav>

          <div className="shop-sidebar-divider" />
          <div className="shop-sidebar-section-title">Tài khoản</div>
          <nav className="shop-sidebar-nav">
            {user ? (
              <>
                <Link
                  href="/account/orders"
                  className={pathname === "/account/orders" ? "on" : ""}
                  onClick={() => {

                    onClose();
                  }}
                >
                  <div className="row" style={{ gap: 8, alignItems: "center" }}>
                    <Package size={16} />
                    <span>Đơn hàng của tôi</span>
                  </div>
                  <ChevronRight size={15} className="sidebar-chevron" />
                </Link>
                <Link
                  href="/account/profile"
                  className={pathname === "/account/profile" ? "on" : ""}
                  onClick={() => {

                    onClose();
                  }}
                >
                  <div className="row" style={{ gap: 8, alignItems: "center" }}>
                    <User size={16} />
                    <span>{user.name}</span>
                  </div>
                  <ChevronRight size={15} className="sidebar-chevron" />
                </Link>
                <button
                  type="button"
                  className="shop-sidebar-logout-btn"
                  onClick={() => {

                    actions.logout();
                    onClose();
                    router.push("/");
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    width: "100%",
                    textAlign: "left",
                    padding: "10px 14px",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    color: "var(--stop)",
                    fontSize: 14,
                    fontWeight: 600,
                  }}
                >
                  <div className="row" style={{ gap: 8, alignItems: "center" }}>
                    <LogOut size={16} />
                    <span>Đăng xuất</span>
                  </div>
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className={pathname === "/login" ? "on" : ""}
                  onClick={() => {

                    onClose();
                  }}
                >
                  <div className="row" style={{ gap: 8, alignItems: "center" }}>
                    <User size={16} />
                    <span>Đăng nhập</span>
                  </div>
                  <ChevronRight size={15} className="sidebar-chevron" />
                </Link>
                <Link
                  href="/register"
                  className={pathname === "/register" ? "on" : ""}
                  onClick={() => {

                    onClose();
                  }}
                >
                  <div className="row" style={{ gap: 8, alignItems: "center" }}>
                    <Sparkles size={16} color="var(--signal)" />
                    <span>Đăng ký tài khoản</span>
                  </div>
                  <ChevronRight size={15} className="sidebar-chevron" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </aside>
    </>
  );
}

function UserMenu() {
  const { user, state, actions, can } = useStore();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const notificationAllowed = !!user && can("notification.own");
  const ref = useRef(null);

  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  useEffect(() => {
    if (!notificationAllowed) {
      setUnread(0);
      return;
    }
    let active = true;
    const refresh = () =>
      api("/api/account/notifications", { token: loadToken() })
        .then((data) => {
          if (active) setUnread(data.unread);
        })
        .catch(() => {
          if (active) setUnread(0);
        });
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("thongvan-notifications", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("thongvan-notifications", refresh);
    };
  }, [user?.id, notificationAllowed]);

  if (!user) {
    return (
      <div className="shop-auth-actions">
        <Link href="/login" className="btn sm btn-tactile header-login-btn">
          Đăng nhập
        </Link>
        <Link href="/register" className="btn sm btn-tactile btn-glow header-register-btn">
          Đăng ký
        </Link>
      </div>
    );
  }

  const canTrack = can("order.track_own");
  return (
    <div className="user-menu" ref={ref}>
      <button
        onClick={() => {

          setOpen((v) => !v);
        }}
        aria-expanded={open}
        className="user-menu-trigger btn-tactile"
      >
        <div className="user-avatar-wrap">
          <Avatar name={user.name} />
          <span className="user-online-dot" />
        </div>
        <span className="label">{user.name.split(" ").slice(-1)[0]}</span>
        {unread > 0 && <span className="pill shimmer-badge">{unread}</span>}
      </button>
      {open && (
        <div className="menu animate-pop-in" onClick={() => setOpen(false)}>
          <div className="menu-head">
            <div className="strong truncate">{user.name}</div>
            <div className="small muted">{ROLES[user.role]?.label || user.role}</div>
          </div>
          {canTrack ? (
            <>
              <Link href="/account/orders">
                <Package size={15} /> Đơn hàng của tôi
              </Link>
              {notificationAllowed && (
                <Link href="/account/notifications">
                  <Bell size={15} /> Thông báo
                  {unread > 0 && <span className="badge move plain" style={{ marginLeft: "auto" }}>{unread} mới</span>}
                </Link>
              )}
              <Link href="/account/warranties">
                <ShieldCheck size={15} /> Bảo hành & bảo dưỡng
              </Link>
              <Link href="/account/profile">
                <User size={15} /> Tài khoản
              </Link>
            </>
          ) : (
            <Link href={homeFor(state.roleMatrix, user.role)}>
              <Briefcase size={15} /> Vào trang làm việc
            </Link>
          )}
          {canTrack && (can("backoffice.access") || can("delivery.app")) && (
            <Link href={homeFor(state.roleMatrix, user.role)}>
              <Briefcase size={15} /> Vào trang làm việc
            </Link>
          )}
          <div className="divider" style={{ margin: "4px 0" }} />
          <button
            onClick={() => {

              actions.logout();
              router.push("/");
            }}
            className="row"
            style={{ color: "var(--stop)", width: "100%", justifyContent: "flex-start", gap: 8 }}
          >
            <LogOut size={15} /> Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}

export default function ShopShell({ children }) {
  const { state } = useStore();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeSearchIndex, setActiveSearchIndex] = useState(-1);
  const [categoriesHidden, setCategoriesHidden] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const inputRef = useRef(null);
  const searchRef = useRef(null);
  const cartCount = state?.cart?.reduce((s, l) => s + l.qty, 0) || 0;
  const suggestions = useMemo(() => {
    const query = normalizeSearchText(q);
    if (!query) return [];
    return (state?.products || [])
      .filter((product) => product.active)
      .map((product) => ({ product, score: rankProductName(product, query) }))
      .filter(({ score }) => score >= 0)
      .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name, "vi"))
      .slice(0, 10)
      .map(({ product }) => product);
  }, [q, state?.products]);

  useEffect(() => {
    let lastScrollY = window.scrollY;
    let directionDistance = 0;
    let lastDirection = 0;
    const handleScroll = () => {
      const currentScrollY = Math.max(window.scrollY, 0);
      const scrollDelta = currentScrollY - lastScrollY;
      if (currentScrollY < 80) {
        setCategoriesHidden(false);
        directionDistance = 0;
        lastDirection = 0;
      } else if (scrollDelta !== 0) {
        const direction = Math.sign(scrollDelta);
        directionDistance = direction === lastDirection ? directionDistance + scrollDelta : scrollDelta;
        lastDirection = direction;
        if (directionDistance >= 8) setCategoriesHidden(true);
        if (directionDistance <= -8) setCategoriesHidden(false);
      }
      lastScrollY = currentScrollY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const closeOutside = (event) => {
      if (!searchRef.current?.contains(event.target)) setSearchOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  // Keyboard shortcut '/' to focus search
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  return (
    <>
      <div className="shop-header-sticky">
        <header className="shop-top">
        <div className="shop-top-inner">
          <button
            type="button"
            className="shop-menu-toggle btn-tactile"
            onClick={() => {

              setSidebarOpen((v) => !v);
            }}
            aria-label="Mở danh mục sản phẩm"
            aria-expanded={sidebarOpen}
          >
            <Menu size={20} />
          </button>

          <Link
            href="/"
            className="logo shop-logo-icon"
            aria-label="Thông Vân — Trang chủ"
          >
            <img className="shop-logo-symbol" src="/brand-symbol.png" alt="" />
          </Link>

          <form
            ref={searchRef}
            className="shop-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (!q.trim()) return;
              setSearchOpen(false);
              setActiveSearchIndex(-1);
              router.push(`/products?q=${encodeURIComponent(q.trim())}`);
            }}
          >
            <Search size={16} className="search-icon" aria-hidden="true" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setSearchOpen(true);
                setActiveSearchIndex(-1);
              }}
              onFocus={() => { if (q.trim()) setSearchOpen(true); }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" && suggestions.length) {
                  e.preventDefault();
                  setSearchOpen(true);
                  setActiveSearchIndex((index) => (index + 1) % suggestions.length);
                } else if (e.key === "ArrowUp" && suggestions.length) {
                  e.preventDefault();
                  setSearchOpen(true);
                  setActiveSearchIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
                } else if (e.key === "Escape") {
                  setSearchOpen(false);
                  setActiveSearchIndex(-1);
                }
              }}
              aria-autocomplete="list"
              aria-expanded={searchOpen && Boolean(q.trim())}
              aria-controls="shop-search-suggestions"
              aria-activedescendant={activeSearchIndex >= 0 ? `shop-search-option-${activeSearchIndex}` : undefined}
              placeholder="Tìm tủ lạnh, máy giặt, điều hoà…"
              aria-label="Tìm sản phẩm"
            />
            {q && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => {
                  setQ("");
                  setSearchOpen(false);
                  setActiveSearchIndex(-1);
                  inputRef.current?.focus();
                }}
                aria-label="Xoá tìm kiếm"
              >
                <X size={14} />
              </button>
            )}
            <kbd className="search-kbd" title="Nhấn phím / để tìm nhanh">/</kbd>
            {searchOpen && q.trim() && (
              <div className="shop-search-suggestions" id="shop-search-suggestions" role="listbox" aria-label="Sản phẩm phù hợp">
                {suggestions.length ? suggestions.map((product, index) => (
                  <button
                    key={product.id}
                    type="button"
                    id={`shop-search-option-${index}`}
                    role="option"
                    aria-selected={activeSearchIndex === index}
                    className={`shop-search-suggestion${activeSearchIndex === index ? " active" : ""}`}
                    onMouseEnter={() => setActiveSearchIndex(index)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setSearchOpen(false);
                      router.push(`/products/${product.id}`);
                    }}
                  >
                    <span className="shop-search-suggestion-image">
                      {product.imageUrl ? <img src={product.imageUrl} alt="" /> : <Search size={16} aria-hidden="true" />}
                    </span>
                    <span className="shop-search-suggestion-copy">
                      <span className="shop-search-suggestion-name">{product.name}</span>
                      <span className="shop-search-suggestion-meta">{product.brand || "Sản phẩm"} · {vnd(product.price)}</span>
                    </span>
                    <ChevronRight size={16} className="shop-search-suggestion-arrow" aria-hidden="true" />
                  </button>
                )) : (
                  <div className="shop-search-empty">Không tìm thấy sản phẩm gần tên “{q.trim()}”. Nhấn Enter để tìm rộng hơn.</div>
                )}
                {suggestions.length > 0 && (
                  <button
                    type="button"
                    className="shop-search-all-results"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setSearchOpen(false);
                      router.push(`/products?q=${encodeURIComponent(q.trim())}`);
                    }}
                  >
                    Xem tất cả kết quả cho “{q.trim()}”
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </form>

          <nav className="shop-nav">
            <Link
              href="/track"
              className="nav-link-track btn-tactile"
              title="Tra cứu đơn hàng"
              aria-label="Tra cứu đơn hàng"
            >
              <Truck size={17} />
              <span className="label">Tra cứu đơn</span>
            </Link>

            <Link href="/cart" className="nav-link-cart btn-tactile">
              <ShoppingCart size={17} />
              <span className="label">Giỏ hàng</span>
              {cartCount > 0 && <span className="pill cart-bounce">{cartCount}</span>}
            </Link>

            <div className="nav-divider" />

            <UserMenu />
          </nav>
        </div>
        </header>

        <Suspense fallback={null}>
          <CategoryBar hidden={categoriesHidden} />
        </Suspense>
      </div>

      <Suspense fallback={null}>
        <MobileSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      </Suspense>

      <main className="shop-main">{children}</main>

      <footer className="shop-foot">
        <div className="shop-foot-inner">
          <div className="foot-brand-col">
            <div className="logo" style={{ color: "var(--ink)", marginBottom: 12 }}>
              <img
                className="logo-image"
                src="/brand-logo.png"
                alt="Thông Vân — Điện tử thông minh, cuộc sống tiện nghi"
              />
            </div>
            <p>
              Hệ thống đặt hàng điện máy và tối ưu tuyến giao hàng thông minh. Khách hàng theo dõi chính xác từng phút còn bao nhiêu điểm giao trước bạn.
            </p>
            <div className="foot-trust-badges">
              <div className="foot-trust-item">
                <Truck size={16} color="var(--signal)" />
                <span>Giao hàng hẹn giờ chính xác</span>
              </div>
              <div className="foot-trust-item">
                <ShieldCheck size={16} color="var(--go)" />
                <span>Bảo hành chính hãng tại nhà</span>
              </div>
            </div>
          </div>

          <div>
            <h4>Hỗ trợ khách hàng</h4>
            <p><b>Tổng đài:</b> 1900 0000 (Miễn phí)</p>
            <p><b>Giờ phục vụ:</b> 8:00 – 18:00 hằng ngày</p>
            <p><b>Kỹ thuật & bảo hành:</b> support@thongvan.vn</p>
            <p style={{ marginTop: 12 }}>
              <Link href="/track" className="small strong" style={{ color: "var(--road)" }}>
                Tra cứu lộ trình đơn hàng →
              </Link>
            </p>
          </div>

          <div>
            <h4>Dành cho nhân viên</h4>
            <p>Khu vực nội bộ dành cho Điều phối viên, Bán hàng và Đội xe giao nhận:</p>
            <p style={{ marginTop: 10 }}>
              <Link href="/login" className="btn secondary sm btn-tactile">
                Đăng nhập trang làm việc
              </Link>
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}

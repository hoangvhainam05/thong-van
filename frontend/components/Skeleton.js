"use client";

/**
 * THÔNG VÂN DESIGN SYSTEM - SKELETON LOADING SYSTEM
 * Responsive, zero-CLS, accessible skeleton placeholders with smooth shimmer/pulse animation
 * and prefers-reduced-motion compliance.
 */

// 1. BASE SKELETON COMPONENT
export function Skeleton({
  variant = "rectangular", // "rectangular" | "circular" | "text"
  animation = "shimmer", // "shimmer" | "pulse" | "none"
  width,
  height,
  circle = false,
  rounded = "var(--r-sm)",
  className = "",
  style = {},
  children,
  ...props
}) {
  const isCircle = circle || variant === "circular";
  const inlineStyle = {
    ...(width != null ? { width: typeof width === "number" ? `${width}px` : width } : {}),
    ...(height != null ? { height: typeof height === "number" ? `${height}px` : height } : {}),
    borderRadius: isCircle ? "50%" : rounded,
    ...style,
  };

  const animClass =
    animation === "pulse" ? "skeleton-pulse" : animation === "none" ? "skeleton-none" : "skeleton-shimmer";

  return (
    <span
      className={`skeleton ${animClass} skeleton-${variant} ${className}`}
      style={inlineStyle}
      aria-hidden="true"
      role="presentation"
      {...props}
    >
      {children}
    </span>
  );
}

// 2. SKELETON TEXT COMPONENT
export function SkeletonText({
  lines = 3,
  gap = 8,
  size = "base", // "sm" | "base" | "lg" | "title"
  lastLineWidth = "65%",
  className = "",
  style = {},
}) {
  const heightMap = {
    sm: 12,
    base: 15,
    lg: 18,
    title: 24,
  };
  const h = heightMap[size] || 15;

  return (
    <div
      className={`skeleton-text-group ${className}`}
      style={{ display: "flex", flexDirection: "column", gap, ...style }}
      aria-hidden="true"
    >
      {Array.from({ length: lines }).map((_, i) => {
        const isLast = i === lines - 1;
        const width = isLast ? lastLineWidth : i % 2 === 1 ? "92%" : "100%";
        return (
          <Skeleton
            key={i}
            variant="text"
            height={h}
            width={width}
            rounded={size === "title" ? "var(--r-sm)" : "var(--r-xs)"}
          />
        );
      })}
    </div>
  );
}

// 3. SKELETON AVATAR COMPONENT
export function SkeletonAvatar({
  size = "md", // "sm" (32) | "md" (40) | "lg" (48) | "xl" (64) | number
  rounded = "full", // "full" | "sm" | "md"
  className = "",
  style = {},
}) {
  const sizeMap = {
    sm: 32,
    md: 40,
    lg: 48,
    xl: 64,
  };
  const px = typeof size === "number" ? size : sizeMap[size] || 40;
  const radius = rounded === "full" ? "50%" : rounded === "sm" ? "var(--r-sm)" : "var(--r-md)";

  return (
    <Skeleton
      variant="circular"
      width={px}
      height={px}
      rounded={radius}
      className={`skeleton-avatar ${className}`}
      style={style}
    />
  );
}

// 4. SKELETON IMAGE / MEDIA COMPONENT
export function SkeletonImage({
  aspectRatio = "4/3",
  width = "100%",
  height,
  rounded = "var(--r-md)",
  className = "",
  style = {},
}) {
  return (
    <div
      className={`skeleton-image-wrapper ${className}`}
      style={{
        width,
        ...(height ? { height } : { aspectRatio }),
        borderRadius: rounded,
        overflow: "hidden",
        position: "relative",
        ...style,
      }}
      aria-hidden="true"
    >
      <Skeleton
        width="100%"
        height="100%"
        rounded={rounded}
        style={{ display: "block" }}
      />
    </div>
  );
}

// 5. SKELETON CARD COMPONENT
export function SkeletonCard({
  variant = "product", // "product" | "kpi" | "info" | "panel"
  lines = 2,
  className = "",
  style = {},
}) {
  if (variant === "kpi") {
    return (
      <div className={`kpi skeleton-kpi-card ${className}`} style={style} aria-hidden="true">
        <div className="row between" style={{ alignItems: "flex-start", marginBottom: 12 }}>
          <Skeleton width="48%" height={14} />
          <Skeleton width={28} height={28} rounded="var(--r-sm)" />
        </div>
        <Skeleton width="65%" height={26} style={{ marginBottom: 10 }} />
        <Skeleton width="80%" height={13} />
      </div>
    );
  }

  if (variant === "product") {
    return (
      <div className={`product-card skeleton-product-card ${className}`} style={style} aria-hidden="true">
        <div className="art-box" style={{ background: "var(--paper-elevated)" }}>
          <Skeleton width="75%" height="75%" rounded="var(--r-sm)" />
        </div>
        <div className="body" style={{ padding: "16px", display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="row between" style={{ marginBottom: 2 }}>
            <Skeleton width="30%" height={12} />
            <Skeleton width="22%" height={12} />
          </div>
          <SkeletonText lines={lines} size="base" lastLineWidth="55%" />
          <div className="row between" style={{ marginTop: "auto", paddingTop: 8 }}>
            <Skeleton width="45%" height={20} />
            <Skeleton width="36px" height={36} rounded="var(--r-sm)" />
          </div>
        </div>
      </div>
    );
  }

  // Standard panel card
  return (
    <div className={`panel panel-pad skeleton-panel-card ${className}`} style={style} aria-hidden="true">
      <div className="row between" style={{ marginBottom: 16 }}>
        <Skeleton width="40%" height={20} />
        <Skeleton width="18%" height={16} />
      </div>
      <SkeletonText lines={lines || 3} size="base" />
    </div>
  );
}

// 6. SKELETON TABLE COMPONENT
export function SkeletonTable({
  rows = 5,
  columns = 5,
  hasHeader = true,
  className = "",
  style = {},
}) {
  const colWidths = ["20%", "30%", "18%", "18%", "14%"];
  return (
    <div className={`panel table-wrap skeleton-table-wrap ${className}`} style={style} aria-hidden="true">
      <table className="table">
        {hasHeader && (
          <thead>
            <tr>
              {Array.from({ length: columns }).map((_, c) => (
                <th key={c}>
                  <Skeleton width={colWidths[c % colWidths.length] || "25%"} height={14} />
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r}>
              {Array.from({ length: columns }).map((_, c) => (
                <td key={c}>
                  <Skeleton
                    width={
                      c === 0 ? "70%" : c === columns - 1 ? "40%" : colWidths[c % colWidths.length] || "60%"
                    }
                    height={16}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// 7. SKELETON LIST COMPONENT
export function SkeletonList({
  count = 4,
  hasAvatar = true,
  hasAction = true,
  lines = 2,
  className = "",
  style = {},
}) {
  return (
    <div
      className={`skeleton-list-container stack ${className}`}
      style={{ gap: 12, ...style }}
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="panel panel-pad row between"
          style={{ padding: "16px 20px", alignItems: "center" }}
        >
          <div className="row" style={{ gap: 14, flex: 1, minWidth: 0, alignItems: "center" }}>
            {hasAvatar && <SkeletonAvatar size="md" />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <SkeletonText lines={lines} size="sm" lastLineWidth="40%" />
            </div>
          </div>
          {hasAction && <Skeleton width={72} height={34} rounded="var(--r-sm)" style={{ marginLeft: 16 }} />}
        </div>
      ))}
    </div>
  );
}

// 8. SKELETON FORM COMPONENT
export function SkeletonForm({
  fields = 4,
  twoColumns = false,
  hasButton = true,
  className = "",
  style = {},
}) {
  return (
    <div className={`panel panel-pad stack skeleton-form-wrap ${className}`} style={{ gap: 20, ...style }} aria-hidden="true">
      <div style={{ marginBottom: 4 }}>
        <Skeleton width="35%" height={22} style={{ marginBottom: 8 }} />
        <Skeleton width="60%" height={14} />
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: twoColumns ? "repeat(auto-fit, minmax(240px, 1fr))" : "1fr",
          gap: 16,
        }}
      >
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="field">
            <Skeleton width="30%" height={13} style={{ marginBottom: 6 }} />
            <Skeleton width="100%" height={42} rounded="var(--r-sm)" />
          </div>
        ))}
      </div>
      {hasButton && (
        <div className="row end" style={{ marginTop: 12 }}>
          <Skeleton width={110} height={40} rounded="var(--r-sm)" />
        </div>
      )}
    </div>
  );
}

// 9. SKELETON DASHBOARD COMPONENT
export function SkeletonDashboard({
  kpiCount = 4,
  hasChart = true,
  hasTasks = true,
  className = "",
}) {
  return (
    <div className={`stack skeleton-dashboard ${className}`} style={{ gap: 24 }} aria-hidden="true">
      {/* Page Title & Subtitle */}
      <div className="row between" style={{ marginBottom: 4 }}>
        <div>
          <Skeleton width={220} height={28} style={{ marginBottom: 8 }} />
          <Skeleton width={380} height={15} />
        </div>
        <Skeleton width={160} height={32} rounded="var(--r-sm)" />
      </div>

      {/* KPI Cards Row */}
      <div className="kpis">
        {Array.from({ length: kpiCount }).map((_, i) => (
          <SkeletonCard key={i} variant="kpi" />
        ))}
      </div>

      {/* Chart and To-do Panel */}
      <div style={{ display: "grid", gridTemplateColumns: hasChart && hasTasks ? "repeat(auto-fit, minmax(320px, 1fr))" : "1fr", gap: 20 }}>
        {hasTasks && (
          <div className="panel">
            <div className="panel-head row between">
              <Skeleton width={180} height={20} />
              <Skeleton width={70} height={20} rounded="var(--r-full)" />
            </div>
            <div className="panel-body stack" style={{ gap: 14 }}>
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="row between" style={{ padding: "12px 0", borderBottom: "1px solid var(--line-soft)" }}>
                  <div style={{ flex: 1 }}>
                    <Skeleton width="60%" height={16} style={{ marginBottom: 6 }} />
                    <Skeleton width="85%" height={12} />
                  </div>
                  <Skeleton width={75} height={32} rounded="var(--r-sm)" />
                </div>
              ))}
            </div>
          </div>
        )}

        {hasChart && (
          <div className="panel">
            <div className="panel-head row between">
              <Skeleton width={190} height={20} />
              <Skeleton width={90} height={22} rounded="var(--r-sm)" />
            </div>
            <div className="panel-body" style={{ height: 210, display: "flex", alignItems: "flex-end", gap: 14, paddingTop: 30 }}>
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, height: "100%", justifyContent: "flex-end" }}>
                  <Skeleton width="100%" height={`${35 + ((i * 19) % 55)}%`} rounded="6px 6px 0 0" />
                  <Skeleton width="80%" height={12} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export const AdminDashboardSkeleton = SkeletonDashboard;


// ----------------------------------------------------------------------
// COMPOSITE SKELETONS FOR HIGH-TRAFFIC APP PAGES
// ----------------------------------------------------------------------

// Catalog & Product List Skeleton
export function ProductCatalogSkeleton() {
  return (
    <div className="shop-layout skeleton-catalog-page" aria-hidden="true">
      {/* Filter Sidebar Skeleton */}
      <aside className="panel panel-pad filter-box stack" style={{ gap: 20 }}>
        <div className="row between" style={{ alignItems: "center", marginBottom: 4 }}>
          <Skeleton width={100} height={20} />
          <Skeleton width={60} height={16} />
        </div>

        <div className="stack-sm">
          <Skeleton width={80} height={13} />
          <Skeleton width="100%" height={42} rounded="var(--r-sm)" />
        </div>

        <div className="stack-sm">
          <Skeleton width={90} height={13} />
          <Skeleton width="100%" height={42} rounded="var(--r-sm)" />
        </div>

        <div className="stack-sm">
          <Skeleton width={70} height={13} />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="row" style={{ gap: 8, padding: "4px 0" }}>
              <Skeleton width={16} height={16} rounded="4px" />
              <Skeleton width="65%" height={14} />
            </div>
          ))}
        </div>
      </aside>

      {/* Main Product Grid Skeleton */}
      <div className="stack" style={{ gap: 18 }}>
        <div className="row between" style={{ alignItems: "center", minHeight: 44 }}>
          <div>
            <Skeleton width={180} height={26} style={{ marginBottom: 6 }} />
            <Skeleton width={130} height={14} />
          </div>
          <Skeleton width={200} height={42} rounded="var(--r-md)" />
        </div>

        <div className="product-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonCard key={i} variant="product" />
          ))}
        </div>
      </div>
    </div>
  );
}

// Product Detail Skeleton
export function ProductDetailSkeleton() {
  return (
    <div className="product-detail-layout stack" style={{ gap: 24 }} aria-hidden="true">
      {/* Breadcrumb skeleton */}
      <div className="row" style={{ gap: 8, marginBottom: 8 }}>
        <Skeleton width={70} height={14} />
        <span style={{ color: "var(--faint)" }}>/</span>
        <Skeleton width={90} height={14} />
        <span style={{ color: "var(--faint)" }}>/</span>
        <Skeleton width={140} height={14} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 32 }}>
        {/* Left: Gallery */}
        <div className="stack" style={{ gap: 16 }}>
          <SkeletonImage aspectRatio="4/3" rounded="var(--r-lg)" />
          <div className="row" style={{ gap: 10 }}>
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} width={74} height={74} rounded="var(--r-md)" />
            ))}
          </div>
        </div>

        {/* Right: Info */}
        <div className="stack" style={{ gap: 18 }}>
          <Skeleton width={110} height={22} rounded="var(--r-full)" />
          <Skeleton width="90%" height={32} />
          <div className="row" style={{ gap: 12 }}>
            <Skeleton width={120} height={18} />
            <Skeleton width={90} height={18} />
          </div>

          <div className="panel panel-pad row between" style={{ padding: 18 }}>
            <div>
              <Skeleton width={80} height={13} style={{ marginBottom: 6 }} />
              <Skeleton width={160} height={28} />
            </div>
            <Skeleton width={90} height={24} rounded="var(--r-full)" />
          </div>

          <SkeletonText lines={4} size="base" />

          <div className="row" style={{ gap: 12, marginTop: 12 }}>
            <Skeleton width="48%" height={48} rounded="var(--r-md)" />
            <Skeleton width="48%" height={48} rounded="var(--r-md)" />
          </div>
        </div>
      </div>
    </div>
  );
}

// Admin Table Page Skeleton
export function AdminTableSkeleton({ title = "Quản lý dữ liệu" }) {
  return (
    <div className="stack" style={{ gap: 20 }} aria-hidden="true">
      <div className="row between" style={{ alignItems: "center" }}>
        <div>
          <Skeleton width={200} height={26} style={{ marginBottom: 6 }} />
          <Skeleton width={320} height={14} />
        </div>
        <Skeleton width={220} height={40} rounded="var(--r-sm)" />
      </div>

      <div className="row" style={{ gap: 10 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} width={100} height={36} rounded="var(--r-sm)" />
        ))}
      </div>

      <SkeletonTable rows={7} columns={5} />
    </div>
  );
}

// Home Page Skeleton
export function HomeSkeleton() {
  return (
    <div className="home-container stack" style={{ gap: 36 }} aria-hidden="true">
      {/* Hero Skeleton */}
      <section className="hero modern-hero" style={{ padding: "40px 24px" }}>
        <div className="hero-content stack" style={{ gap: 18 }}>
          <Skeleton width="75%" height={44} />
          <Skeleton width="55%" height={44} />
          <SkeletonText lines={2} size="lg" lastLineWidth="70%" />
          <div className="row" style={{ gap: 14, marginTop: 12 }}>
            <Skeleton width={180} height={48} rounded="var(--r-md)" />
            <Skeleton width={160} height={48} rounded="var(--r-md)" />
          </div>
        </div>
      </section>

      {/* Featured Grid Skeleton */}
      <div className="stack" style={{ gap: 18 }}>
        <div className="row between">
          <Skeleton width={220} height={26} />
          <Skeleton width={100} height={18} />
        </div>
        <div className="product-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonCard key={i} variant="product" />
          ))}
        </div>
      </div>
    </div>
  );
}

// Order List Skeleton
export function OrderListSkeleton() {
  return (
    <div className="stack" style={{ gap: 20 }} aria-hidden="true">
      <div className="row between" style={{ alignItems: "center" }}>
        <Skeleton width={180} height={24} />
        <Skeleton width={140} height={36} rounded="var(--r-sm)" />
      </div>
      <div className="row" style={{ gap: 8, marginBottom: 4 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} width={90} height={34} rounded="var(--r-sm)" />
        ))}
      </div>
      <SkeletonList count={4} hasAvatar={false} lines={3} />
    </div>
  );
}

// Cart Skeleton
export function CartSkeleton() {
  return (
    <div className="shop-layout stack" style={{ gap: 24 }} aria-hidden="true">
      <Skeleton width={180} height={28} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 24 }}>
        <div className="stack" style={{ gap: 14 }}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="panel panel-pad row" style={{ gap: 16, alignItems: "center" }}>
              <Skeleton width={70} height={70} rounded="var(--r-md)" />
              <div style={{ flex: 1 }}>
                <Skeleton width="75%" height={18} style={{ marginBottom: 6 }} />
                <Skeleton width="40%" height={16} />
              </div>
              <Skeleton width={80} height={36} rounded="var(--r-sm)" />
            </div>
          ))}
        </div>
        <div className="panel panel-pad stack" style={{ gap: 16, height: "fit-content" }}>
          <Skeleton width={140} height={22} />
          <div className="row between"><Skeleton width={80} height={14} /><Skeleton width={90} height={14} /></div>
          <div className="row between"><Skeleton width={100} height={14} /><Skeleton width={70} height={14} /></div>
          <div className="row between" style={{ paddingTop: 12, borderTop: "1px solid var(--line-soft)" }}>
            <Skeleton width={90} height={18} /><Skeleton width={120} height={22} />
          </div>
          <Skeleton width="100%" height={46} rounded="var(--r-md)" style={{ marginTop: 8 }} />
        </div>
      </div>
    </div>
  );
}

// Checkout Skeleton
export function CheckoutSkeleton() {
  return (
    <div className="stack" style={{ gap: 24, maxWidth: 960, margin: "0 auto" }} aria-hidden="true">
      <Skeleton width={220} height={30} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 24 }}>
        <SkeletonForm fields={4} />
        <div className="panel panel-pad stack" style={{ gap: 16 }}>
          <Skeleton width={160} height={22} />
          <SkeletonText lines={4} size="base" />
          <Skeleton width="100%" height={46} rounded="var(--r-md)" style={{ marginTop: 12 }} />
        </div>
      </div>
    </div>
  );
}

// Tracking Skeleton
export function TrackingSkeleton() {
  return (
    <div className="stack" style={{ gap: 24, maxWidth: 840, margin: "0 auto" }} aria-hidden="true">
      <div style={{ textAlign: "center", marginBottom: 12 }}>
        <Skeleton width={240} height={32} style={{ margin: "0 auto 8px" }} />
        <Skeleton width={380} height={16} style={{ margin: "0 auto" }} />
      </div>
      <div className="panel panel-pad row" style={{ gap: 12 }}>
        <Skeleton width="80%" height={44} rounded="var(--r-sm)" />
        <Skeleton width="20%" height={44} rounded="var(--r-sm)" />
      </div>
      <div className="panel panel-pad stack" style={{ gap: 18 }}>
        <div className="row between">
          <Skeleton width={160} height={20} />
          <Skeleton width={100} height={24} rounded="var(--r-full)" />
        </div>
        <Skeleton width="100%" height={80} rounded="var(--r-md)" />
        <SkeletonText lines={3} size="base" />
      </div>
    </div>
  );
}

// Driver Route Skeleton
export function DriverRouteSkeleton() {
  return (
    <div className="stack" style={{ gap: 16 }} aria-hidden="true">
      <div className="panel panel-pad row between" style={{ padding: 16 }}>
        <div>
          <Skeleton width={140} height={20} style={{ marginBottom: 6 }} />
          <Skeleton width={190} height={14} />
        </div>
        <Skeleton width={90} height={28} rounded="var(--r-full)" />
      </div>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="panel panel-pad stack" style={{ gap: 12 }}>
          <div className="row between">
            <Skeleton width={120} height={18} />
            <Skeleton width={70} height={16} />
          </div>
          <Skeleton width="85%" height={15} />
          <div className="row between" style={{ paddingTop: 8, borderTop: "1px solid var(--line-soft)" }}>
            <Skeleton width={110} height={14} />
            <Skeleton width={80} height={32} rounded="var(--r-sm)" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Admin Order Detail Skeleton
export function AdminOrderDetailSkeleton() {
  return (
    <div className="stack" style={{ gap: 20 }} aria-hidden="true">
      <Skeleton width={100} height={16} />
      <div className="row between" style={{ alignItems: "center" }}>
        <div>
          <Skeleton width={240} height={28} style={{ marginBottom: 6 }} />
          <Skeleton width={320} height={16} />
        </div>
        <div className="row" style={{ gap: 10 }}>
          <Skeleton width={100} height={36} rounded="var(--r-sm)" />
          <Skeleton width={120} height={36} rounded="var(--r-sm)" />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20 }}>
        <div className="stack" style={{ gap: 20 }}>
          <div className="panel panel-pad stack" style={{ gap: 16 }}>
            <div className="row between">
              <Skeleton width={140} height={20} />
              <Skeleton width={100} height={16} />
            </div>
            <SkeletonTable rows={4} columns={4} />
          </div>
          <div className="panel panel-pad stack" style={{ gap: 14 }}>
            <Skeleton width={160} height={20} />
            <SkeletonText lines={3} size="base" />
          </div>
        </div>

        <div className="stack" style={{ gap: 20 }}>
          <div className="panel panel-pad stack" style={{ gap: 14 }}>
            <Skeleton width={140} height={20} />
            <div className="row between"><Skeleton width={100} height={16} /><Skeleton width={120} height={18} /></div>
            <div className="row between"><Skeleton width={100} height={16} /><Skeleton width={90} height={16} /></div>
          </div>
          <div className="panel panel-pad stack" style={{ gap: 16 }}>
            <Skeleton width={120} height={20} />
            <SkeletonList count={3} hasAvatar={false} lines={2} />
          </div>
        </div>
      </div>
    </div>
  );
}

// Admin Route Detail Skeleton
export function AdminRouteDetailSkeleton() {
  return (
    <div className="stack" style={{ gap: 20 }} aria-hidden="true">
      <Skeleton width={120} height={16} />
      <div className="row between" style={{ alignItems: "center" }}>
        <div>
          <Skeleton width={260} height={28} style={{ marginBottom: 6 }} />
          <Skeleton width={340} height={16} />
        </div>
        <Skeleton width={100} height={36} rounded="var(--r-full)" />
      </div>

      <div className="kpis" style={{ marginBottom: 16 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="kpi">
            <Skeleton width={80} height={14} style={{ marginBottom: 6 }} />
            <Skeleton width={120} height={28} />
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 20 }}>
        <div className="panel panel-pad stack" style={{ gap: 16 }}>
          <Skeleton width={160} height={20} />
          <Skeleton width="100%" height={320} rounded="var(--r-md)" />
        </div>
        <div className="panel panel-pad stack" style={{ gap: 16 }}>
          <Skeleton width={140} height={20} />
          <SkeletonList count={5} hasAvatar={true} lines={2} />
        </div>
      </div>
    </div>
  );
}

// Auth Skeleton (Login / Register / Redirects)
export function AuthSkeleton() {
  return (
    <div style={{ minHeight: "80vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} aria-hidden="true">
      <div className="panel panel-pad stack" style={{ width: "100%", maxWidth: 440, gap: 20, boxShadow: "var(--elevate-2)" }}>
        <div style={{ textAlign: "center" }}>
          <Skeleton width={180} height={28} style={{ margin: "0 auto 8px" }} />
          <Skeleton width={260} height={16} style={{ margin: "0 auto" }} />
        </div>
        <SkeletonForm fields={2} />
        <Skeleton width="100%" height={46} rounded="var(--r-md)" style={{ marginTop: 8 }} />
      </div>
    </div>
  );
}

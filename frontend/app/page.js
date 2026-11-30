"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { CATEGORIES } from "@/lib/mock/catalog";
import Art from "@/components/Art";
import ProductCard from "@/components/ProductCard";
import TiltCard from "@/components/TiltCard";
import { HomeSkeleton } from "@/components/ui";

import {
  Truck,
  ArrowRight,
  Flame,
  Award,
  ChevronRight,
} from "lucide-react";

export default function HomePage() {
  const { ready, state } = useStore();
  const [featuredPage, setFeaturedPage] = useState(0);
  const [isHoveredBanner, setIsHoveredBanner] = useState(false);

  const active = (state?.products || []).filter((p) => p.active);
  const deals = active
    .filter((p) => p.oldPrice)
    .sort((a, b) => (b.oldPrice - b.price) / b.oldPrice - (a.oldPrice - a.price) / a.oldPrice)
    .slice(0, 2);
  const heroDeals = deals.slice(0, 12);
  const dealPages = [];
  for (let i = 0; i < heroDeals.length; i += 3) {
    dealPages.push(heroDeals.slice(i, i + 3));
  }
  const featuredPageCount = dealPages.length;
  const currentFeaturedPage = featuredPageCount ? featuredPage % featuredPageCount : 0;
  const best = [...active].sort((a, b) => b.sold - a.sold).slice(0, 2);

  useEffect(() => {
    if (featuredPageCount < 2 || isHoveredBanner) return;

    const timer = window.setInterval(() => {
      setFeaturedPage((page) => (page + 1) % featuredPageCount);
    }, 5500);

    return () => window.clearInterval(timer);
  }, [featuredPageCount, isHoveredBanner]);

  if (!ready) return <HomeSkeleton />;

  return (
    <div className="home-container">
      {/* Hero Section */}
      <section className="hero modern-hero">
        <div className="hero-content">
          <h1>
            Điện máy cho tổ ấm, <br />
            <span className="text-gradient">giao chuẩn từng phút hẹn</span>
          </h1>
          <p className="lead">
            Khám phá thiết bị điện máy chính hãng cho gia đình. Khách hàng theo dõi chính xác thời gian thực:{" "}
            <b>còn bao nhiêu điểm giao trước bạn</b> và khung giờ xe tới. Hỗ trợ lắp đặt hoàn thiện tại gia.
          </p>
          <div className="row hero-actions" style={{ marginTop: 26, gap: 12 }}>
            <Link
              href="/products"
              className="btn lg btn-glow btn-tactile"
            >
              <span>Khám phá sản phẩm</span>
              <ArrowRight size={17} />
            </Link>
            <Link
              href="/track"
              className="btn lg secondary btn-tactile"
            >
              <Truck size={17} />
              <span>Tra cứu đơn hàng</span>
            </Link>
          </div>

          {/* Quick Value Metrics */}
          <div className="hero-metrics">
            <div className="hero-metric-item">
              <span className="hero-metric-val">100%</span>
              <span className="hero-metric-lbl">Chính hãng</span>
            </div>
            <div className="hero-metric-divider" />
            <div className="hero-metric-item">
              <span className="hero-metric-val">~30p</span>
              <span className="hero-metric-lbl">Khung giờ hẹn</span>
            </div>
            <div className="hero-metric-divider" />
            <div className="hero-metric-item">
              <span className="hero-metric-val">24/7</span>
              <span className="hero-metric-lbl">Tra cứu trực tiếp</span>
            </div>
          </div>
        </div>

        {dealPages.length > 0 && (
          <div
            className="home-featured"
            onMouseEnter={() => setIsHoveredBanner(true)}
            onMouseLeave={() => setIsHoveredBanner(false)}
          >
            <div className="home-featured-label">
              <span className="row" style={{ gap: 6, alignItems: "center" }}>
                <Flame size={15} color="var(--stop)" />
                <b>Ưu đãi giảm sâu</b>
              </span>
              <Link
                href="/products"
                className="small strong view-all-link"
              >
                <span>Xem tất cả</span>
                <ChevronRight size={14} />
              </Link>
            </div>
            <div className="home-featured-carousel" aria-live="polite">
              <div className="home-featured-viewport">
                <div
                  className="home-featured-track"
                  style={{
                    transform: `translateX(-${currentFeaturedPage * 100}%)`,
                  }}
                >
                  {dealPages.map((pageItems, pageIdx) => (
                    <div
                      key={pageIdx}
                      className="home-featured-grid"
                      aria-hidden={pageIdx !== currentFeaturedPage}
                    >
                      {pageItems.map((product, idx) => (
                        <ProductCard
                          key={product.id}
                          p={product}
                          isBanner={true}
                          cardIndex={idx}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
              {featuredPageCount > 1 && (
                <div className="home-featured-dots" aria-label="Chọn ưu đãi">
                  {dealPages.map((_, page) => (
                    <button
                      key={page}
                      type="button"
                      className={`home-featured-dot${page === currentFeaturedPage ? " active" : ""}`}
                      aria-label={`Xem nhóm ưu đãi ${page + 1}`}
                      aria-current={page === currentFeaturedPage ? "true" : undefined}
                      onClick={() => setFeaturedPage(page)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Categories Section */}
      <div className="section-head" style={{ marginTop: 28 }}>
        <h2 className="row" style={{ gap: 8, alignItems: "center" }}>
          <span>Danh mục sản phẩm</span>
        </h2>
        <Link
          href="/products"
          className="small strong view-all-link"
        >
          <span>Xem tất cả danh mục</span>
          <ChevronRight size={15} />
        </Link>
      </div>
      <div className="cat-row">
        {CATEGORIES.map((c) => (
          <TiltCard
            key={c.id}
            as={Link}
            href={`/products?cat=${c.id}`}
            className="cat-tile"
            maxTilt={8}
          >
            <Art icon={c.icon} className="art" />
            <span className="cat-tile-title">{c.name}</span>
          </TiltCard>
        ))}
      </div>

      {/* Hot Deals Section */}
      {deals.length > 0 && (
        <>
          <div className="section-head" id="uu-dai" style={{ marginTop: 36 }}>
            <h2 className="row" style={{ gap: 8, alignItems: "center" }}>
              <Flame size={22} color="var(--stop)" className="flame-icon-pulse" />
              <span>Đang giảm giá sốc</span>
            </h2>
            <Link
              href="/products?sort=sale"
              className="small strong view-all-link"
            >
              <span>Xem tất cả ưu đãi</span>
              <ChevronRight size={15} />
            </Link>
          </div>
          <div className="product-grid">
            {deals.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
        </>
      )}

      {/* Bestsellers Section */}
      <div className="section-head" style={{ marginTop: 36 }}>
        <h2 className="row" style={{ gap: 8, alignItems: "center" }}>
          <Award size={22} color="var(--signal)" />
          <span>Sản phẩm bán chạy</span>
        </h2>
        <Link
          href="/products?sort=popular"
          className="small strong view-all-link"
        >
          <span>Xem thêm sản phẩm</span>
          <ChevronRight size={15} />
        </Link>
      </div>
      <div className="product-grid">
        {best.map((p) => (
          <ProductCard key={p.id} p={p} />
        ))}
      </div>
    </div>
  );
}

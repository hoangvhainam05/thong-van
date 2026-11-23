"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { useCategories } from "@/lib/categories";
import { vnd } from "@/lib/format";
import Art from "@/components/Art";
import ProductCard from "@/components/ProductCard";
import ProductReviews from "@/components/ProductReviews";
import { Empty, ProductDetailSkeleton } from "@/components/ui";
import { playSuccess, playTap } from "@/lib/audio-juice";
import {
  ShieldCheck,
  Wrench,
  Package,
  Truck,
  ShoppingCart,
  Zap,
  Star,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  X,
} from "lucide-react";

export default function ProductDetail() {
  const { categories } = useCategories();
  const { id } = useParams();
  const router = useRouter();
  const { ready, catalogStatus, state, actions } = useStore();
  const [qty, setQty] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);
  const thumbnailRefs = useRef([]);
  const touchStartRef = useRef({ x: 0, y: 0 });
  const touchDeltaRef = useRef({ x: 0, y: 0 });
  const isSwipingRef = useRef(false);

  useEffect(() => {
    setSelectedImage(0);
    setImagePreviewOpen(false);
  }, [id]);

  useEffect(() => {
    if (!imagePreviewOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setImagePreviewOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = "";
    };
  }, [imagePreviewOpen]);

  useEffect(() => {
    thumbnailRefs.current[selectedImage]?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "nearest",
    });
  }, [selectedImage]);

  if (!ready || catalogStatus === "loading") return <ProductDetailSkeleton />;
  if (catalogStatus === "error")
    return (
      <div className="panel">
        <Empty title="Không tải được sản phẩm">Kiểm tra kết nối máy chủ và tải lại trang.</Empty>
      </div>
    );

  const p = state.products.find((x) => x.id === Number(id));
  if (!p || !p.active)
    return (
      <div className="panel">
        <Empty
          title="Sản phẩm không còn bán"
          action={
            <Link className="btn" href="/products">
              Xem sản phẩm khác
            </Link>
          }
        />
      </div>
    );

  const images = p.images?.length ? p.images : p.imageUrl ? [{ imageUrl: p.imageUrl }] : [];
  const selectedImageUrl = images[selectedImage]?.imageUrl || images[0]?.imageUrl;
  const downloadableImageUrl = selectedImageUrl?.replace("/image/upload/", "/image/upload/fl_attachment/") || selectedImageUrl;
  const cat = categories.find((c) => c.id === p.category);
  const related = state.products
    .filter((x) => x.category === p.category && x.id !== p.id && x.active)
    .slice(0, 4);

  const handleAddToCart = () => {
    actions.addToCart(p.id, qty);
    playSuccess();
  };

  const handleBuyNow = () => {
    playTap(850, 0.04);
    router.push(`/checkout?buyNow=${p.id}&qty=${qty}`);
  };

  const goToPrev = () => {
    if (images.length <= 1) return;
    playTap(750, 0.03);
    setSelectedImage((prev) => (prev - 1 + images.length) % images.length);
  };

  const goToNext = () => {
    if (images.length <= 1) return;
    playTap(750, 0.03);
    setSelectedImage((prev) => (prev + 1) % images.length);
  };

  const handleTouchStart = (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    touchDeltaRef.current = { x: 0, y: 0 };
    isSwipingRef.current = true;
  };

  const handleTouchMove = (e) => {
    if (!isSwipingRef.current || !e.touches || e.touches.length !== 1) return;
    touchDeltaRef.current = {
      x: e.touches[0].clientX - touchStartRef.current.x,
      y: e.touches[0].clientY - touchStartRef.current.y,
    };
  };

  const handleTouchEnd = () => {
    if (!isSwipingRef.current) return;
    isSwipingRef.current = false;
    if (images.length <= 1) return;

    const { x: deltaX, y: deltaY } = touchDeltaRef.current;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (absX >= 35 && absX > absY * 1.1) {
      if (deltaX < 0) {
        goToNext();
      } else {
        goToPrev();
      }
    }
  };

  const handleTouchCancel = () => {
    isSwipingRef.current = false;
  };

  const handleKeyDown = (e) => {
    if (images.length <= 1) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goToPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goToNext();
    }
  };

  return (
    <div className="stack" style={{ gap: 28 }}>
      <nav className="small muted row" style={{ gap: 6, alignItems: "center" }}>
        <Link href="/products" className="strong">Sản phẩm</Link>
        <span>/</span>
        <Link href={`/products?cat=${p.category}`}>{cat?.name || p.category}</Link>
        <span>/</span>
        <span className="truncate">{p.name}</span>
      </nav>

      <div className="product-detail-layout">
        {/* Left Gallery */}
        <div className="stack-sm">
          <div
            className="panel product-gallery-viewer"
            tabIndex={images.length > 1 ? 0 : undefined}
            onKeyDown={handleKeyDown}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchCancel}
            role="region"
            aria-roledescription="carousel"
            aria-label="Thư viện ảnh sản phẩm"
          >
            {images.length ? (
              <button
                type="button"
                className="gallery-image-open"
                onClick={() => setImagePreviewOpen(true)}
                aria-label={`Xem toàn bộ ảnh ${selectedImage + 1} của ${p.name}`}
                title="Xem toàn bộ ảnh"
              >
                <img
                  key={selectedImage}
                  src={selectedImageUrl}
                  alt={`${p.name} - ảnh ${selectedImage + 1}`}
                  className="gallery-main-img"
                />
              </button>
            ) : (
              <Art category={p.category} className="detail-art" label={p.name} />
            )}

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  className="gallery-nav-btn prev"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToPrev();
                  }}
                  aria-label="Ảnh trước (hoặc phím mũi tên trái)"
                  title="Ảnh trước"
                >
                  <ChevronLeft size={24} />
                </button>

                <button
                  type="button"
                  className="gallery-nav-btn next"
                  onClick={(e) => {
                    e.stopPropagation();
                    goToNext();
                  }}
                  aria-label="Ảnh tiếp theo (hoặc phím mũi tên phải)"
                  title="Ảnh tiếp theo"
                >
                  <ChevronRight size={24} />
                </button>

                <div className="gallery-counter-badge" aria-hidden="true">
                  {selectedImage + 1} / {images.length}
                </div>
              </>
            )}
          </div>

          {imagePreviewOpen && images.length > 0 && (
            <div
              className="product-image-lightbox"
              role="dialog"
              aria-modal="true"
              aria-label={`Ảnh đầy đủ của ${p.name}`}
              onClick={(event) => {
                if (event.target === event.currentTarget) setImagePreviewOpen(false);
              }}
            >
              <div className="product-image-lightbox-actions">
                <a
                  className="product-image-lightbox-action"
                  href={downloadableImageUrl}
                  download={`${p.name.replace(/[\\/:*?\"<>|]/g, "-") || "anh-san-pham"}.jpg`}
                  aria-label="Tải ảnh xuống"
                  title="Tải ảnh xuống"
                >
                  <Download size={21} />
                </a>
                <button
                  type="button"
                  className="product-image-lightbox-action"
                  onClick={() => setImagePreviewOpen(false)}
                  aria-label="Đóng ảnh"
                  title="Đóng"
                >
                  <X size={22} />
                </button>
              </div>
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    className="product-image-lightbox-nav prev"
                    onClick={() => setSelectedImage((current) => (current - 1 + images.length) % images.length)}
                    aria-label="Ảnh trước"
                    title="Ảnh trước"
                  >
                    <ChevronLeft size={30} />
                  </button>
                  <button
                    type="button"
                    className="product-image-lightbox-nav next"
                    onClick={() => setSelectedImage((current) => (current + 1) % images.length)}
                    aria-label="Ảnh tiếp theo"
                    title="Ảnh tiếp theo"
                  >
                    <ChevronRight size={30} />
                  </button>
                </>
              )}
              <img
                className="product-image-lightbox-img"
                src={selectedImageUrl}
                alt={`${p.name} - ảnh ${selectedImage + 1}`}
              />
            </div>
          )}

          {images.length > 1 && (
            <div
              className="row gallery-thumbnails-track"
              style={{
                flexWrap: "nowrap",
                overflowX: "auto",
                gap: 8,
                padding: "4px 2px",
              }}
              role="tablist"
              aria-label="Danh sách ảnh thu nhỏ"
            >
              {images.map((image, index) => (
                <button
                  type="button"
                  key={`${image.imageUrl}-${index}`}
                  ref={(el) => (thumbnailRefs.current[index] = el)}
                  onClick={() => {
                    playTap(700, 0.03);
                    setSelectedImage(index);
                  }}
                  role="tab"
                  aria-label={`Xem ảnh ${index + 1}`}
                  aria-selected={index === selectedImage}
                  style={{
                    border: index === selectedImage ? "2px solid var(--road)" : "1px solid var(--line)",
                    borderRadius: 8,
                    padding: 3,
                    background: "white",
                    cursor: "pointer",
                    boxShadow: index === selectedImage ? "0 0 10px rgba(27, 79, 140, 0.3)" : "none",
                    transition: "all 0.15s ease",
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={image.imageUrl}
                    alt=""
                    style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 4, display: "block" }}
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Info */}
        <div className="stack" style={{ gap: 20 }}>
          <div>
            <div className="small muted">
              <b>{p.brand}</b>
            </div>
            <h1 style={{ fontSize: 28, marginTop: 6, lineHeight: 1.25 }}>{p.name}</h1>
            <div className="row" style={{ gap: 12, marginTop: 8, alignItems: "center" }}>
              <span className="rating-pill">
                <Star size={13} fill="#f59e0b" color="#f59e0b" /> {p.rating}
              </span>
              <span className="small muted">Đã bán {p.sold} sản phẩm</span>
            </div>
          </div>

          <div className="price-box" style={{ background: "var(--ground)", padding: "16px 20px", borderRadius: "var(--r-lg)", border: "1px solid var(--line-soft)" }}>
            {p.oldPrice && <div className="strike" style={{ fontSize: 16 }}>{vnd(p.oldPrice)}</div>}
            <div className="price" style={{ fontSize: 32, color: "var(--road)" }}>
              {vnd(p.price)}
            </div>
          </div>

          <p style={{ lineHeight: 1.65, color: "var(--ink)" }}>{p.description}</p>

          {/* Key Specs Card */}
          <div className="panel panel-pad stack-sm small">
            <div className="row between">
              <span className="muted row" style={{ gap: 6, alignItems: "center" }}>
                <ShieldCheck size={16} color="var(--go)" /> Thời hạn bảo hành
              </span>
              <b>{p.warranty} tháng chính hãng</b>
            </div>
            <div className="row between">
              <span className="muted row" style={{ gap: 6, alignItems: "center" }}>
                <Wrench size={16} color="var(--signal)" /> Lắp đặt tại nhà
              </span>
              <b>{p.install > 0 ? `Kỹ thuật viên lắp ~${p.install} phút` : "Giao nhanh, không cần lắp"}</b>
            </div>
            <div className="row between">
              <span className="muted row" style={{ gap: 6, alignItems: "center" }}>
                <Package size={16} color="var(--plan)" /> Kích thước đóng gói
              </span>
              <b>{p.volume} m³ · {p.weight} kg</b>
            </div>
            <div className="row between">
              <span className="muted row" style={{ gap: 6, alignItems: "center" }}>
                <Truck size={16} color="var(--road)" /> Tình trạng kho
              </span>
              <b style={{ color: p.stock ? "var(--go)" : "var(--stop)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                {p.stock ? (
                  <>
                    <CheckCircle2 size={14} /> Còn {p.stock} sản phẩm
                  </>
                ) : (
                  <>
                    <XCircle size={14} /> Tạm hết hàng
                  </>
                )}
              </b>
            </div>
          </div>

          {(p.specificationRows || []).length > 0 && (
            <section className="panel panel-pad product-specs" aria-labelledby="product-specs-title">
              <h2 id="product-specs-title">Thông số kỹ thuật</h2>
              <dl>
                {p.specificationRows.map((row) => (
                  <div key={row.key}><dt>{row.label}</dt><dd>{row.display}</dd></div>
                ))}
              </dl>
              {p.specificationsSource && <p className="tiny muted">Nguồn: {p.specificationsSource}</p>}
            </section>
          )}

          {/* Actions */}
          <div className="product-actions-bar">
            <div className="product-qty-row">
              <span className="small muted strong">Số lượng:</span>
              <div className="seg" aria-label="Số lượng">
                <button
                  onClick={() => {
                    playTap();
                    setQty((q) => Math.max(1, q - 1));
                  }}
                  aria-label="Giảm số lượng"
                >
                  −
                </button>
                <button aria-pressed="false" style={{ minWidth: 46, cursor: "default", fontWeight: 700 }}>
                  {qty}
                </button>
                <button
                  onClick={() => {
                    playTap();
                    setQty((q) => Math.min(10, p.stock, q + 1));
                  }}
                  aria-label="Tăng số lượng"
                >
                  +
                </button>
              </div>
            </div>

            <div className="product-actions-btns">
              <button
                className="btn secondary lg row btn-tactile"
                style={{ gap: 8 }}
                disabled={!p.stock}
                onClick={handleAddToCart}
              >
                <ShoppingCart size={18} />
                <span>Thêm vào giỏ</span>
              </button>

              <button
                className="btn lg btn-glow row btn-tactile"
                style={{ gap: 8 }}
                disabled={!p.stock}
                onClick={handleBuyNow}
              >
                <Zap size={18} />
                <span>Mua ngay</span>
              </button>
            </div>
          </div>

          <p className="small muted">Miễn phí giao hàng dưới 20 km</p>
        </div>
      </div>

      <ProductReviews productId={p.id} />

      {related.length > 0 && (
        <section style={{ marginTop: 24 }}>
          <div className="section-head">
            <h2>Các sản phẩm tương tự bạn có thể thích</h2>
          </div>
          <div className="product-grid">
            {related.map((x) => (
              <ProductCard key={x.id} p={x} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { vnd } from "@/lib/format";
import Art from "./Art";
import TiltCard from "./TiltCard";
import { playSuccess } from "@/lib/audio-juice";
import { ShoppingCart, Star, Sparkles } from "lucide-react";

export default function ProductCard({ p, isBanner = false, cardIndex = 0 }) {
  const router = useRouter();
  const { actions } = useStore();
  const [added, setAdded] = useState(false);
  const off = p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;

  const handleAddToCart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    actions.addToCart(p.id);
    playSuccess();
    setAdded(true);
    setTimeout(() => setAdded(false), 1400);
  };

  const handleBuyNow = () => {
    router.push(`/checkout?buyNow=${p.id}&qty=1`);
  };

  return (
    <TiltCard
      as="article"
      className={`product-card modern-game-card ${isBanner ? "banner-3d-card" : ""}`}
      maxTilt={isBanner ? 14 : 7}
      data-card-index={cardIndex}
    >
      <Link
        href={`/products/${p.id}`}
        className="art-box"
        aria-label={p.name}
      >
        {off > 0 && (
          <span className="sale shimmer-badge" title={`Tiết kiệm ${off}%`}>
            −{off}%
          </span>
        )}
        {p.stock > 0 && p.stock <= 5 && (
          <span className="stock-warning-pill">Chỉ còn {p.stock}</span>
        )}
        {p.imageUrl ? (
          <img
            src={p.imageUrl}
            alt={p.name}
            loading="lazy"
            decoding="async"
            className="product-img"
          />
        ) : (
          <Art category={p.category} />
        )}
        <div className="card-shine-overlay" aria-hidden="true" />
      </Link>

      <div className="body">
        <Link
          href={`/products/${p.id}`}
          className="name"
          title={p.name}
        >
          {p.name}
        </Link>

        <div className="meta row" style={{ gap: 6, alignItems: "center" }}>
          <span className="rating-pill">
            <Star size={11} fill="#f59e0b" color="#f59e0b" /> {p.rating}
          </span>
          {p.sold > 0 && <span className="small muted">· Đã bán {p.sold}</span>}
        </div>

        <div className="foot">
          <div className="price-block">
            {p.oldPrice && <div className="strike">{vnd(p.oldPrice)}</div>}
            <div className="price">{vnd(p.price)}</div>
          </div>
          <div className="product-actions">
            <button
              className={`btn sm secondary btn-tactile product-cart-button ${added ? "btn-added is-celebrating" : ""}`}
              disabled={!p.stock}
              onClick={handleAddToCart}
              aria-label={!p.stock ? "Hết hàng" : added ? "Đã thêm vào giỏ hàng" : "Thêm vào giỏ"}
            >
              <ShoppingCart size={14} aria-hidden="true" />
            </button>
            <button
              className="btn sm product-buy-button"
              disabled={!p.stock}
              onClick={handleBuyNow}
            >
              Mua ngay
            </button>
          </div>
        </div>
      </div>
    </TiltCard>
  );
}

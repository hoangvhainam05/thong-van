"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, ImagePlus, Send, Star, X } from "lucide-react";
import { api, loadToken } from "@/lib/api";

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function formatDate(value) {
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(value));
}

export default function ProductReviews({ productId }) {
  const [token, setToken] = useState("");
  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState({ reviewCount: 0, averageRating: null });
  const [orders, setOrders] = useState([]);
  const [orderId, setOrderId] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const previews = useMemo(() => files.map((file) => ({ file, url: URL.createObjectURL(file) })), [files]);
  useEffect(() => () => previews.forEach(({ url }) => URL.revokeObjectURL(url)), [previews]);

  const refreshReviews = async () => {
    const result = await api(`/api/products/${productId}/reviews`);
    setReviews(result.reviews || []);
    setSummary({ reviewCount: result.reviewCount || 0, averageRating: result.averageRating ?? null });
  };

  useEffect(() => {
    let cancelled = false;
    const currentToken = loadToken();
    setToken(currentToken);
    api(`/api/products/${productId}/reviews`).then((result) => {
      if (!cancelled) {
        setReviews(result.reviews || []);
        setSummary({ reviewCount: result.reviewCount || 0, averageRating: result.averageRating ?? null });
      }
    }).catch(() => {});
    if (currentToken) {
      api(`/api/products/${productId}/reviews/eligible-orders`, { token: currentToken })
        .then((result) => { if (!cancelled) setOrders(result || []); })
        .catch(() => { if (!cancelled) setOrders([]); });
    }
    return () => { cancelled = true; };
  }, [productId]);

  const addFiles = (event) => {
    const chosen = [...(event.target.files || [])];
    event.target.value = "";
    const invalid = chosen.find((file) => !file.type.startsWith("image/") || file.size > MAX_IMAGE_BYTES);
    if (invalid) {
      setError("Chọn ảnh hợp lệ, mỗi ảnh tối đa 5 MB.");
      return;
    }
    setError("");
    setFiles((current) => [...current, ...chosen].slice(0, MAX_IMAGES));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!orderId) return;
    setBusy(true);
    setError("");
    try {
      const images = [];
      if (files.length) {
        const signature = await api(`/api/products/${productId}/reviews/upload-signature`, {
          method: "POST", token, body: { orderId: Number(orderId) },
        });
        for (const file of files) {
          const form = new FormData();
          form.append("file", file);
          form.append("api_key", signature.apiKey);
          form.append("timestamp", String(signature.timestamp));
          form.append("folder", signature.folder);
          form.append("signature", signature.signature);
          const response = await fetch(signature.uploadUrl, { method: "POST", body: form });
          const uploaded = await response.json();
          if (!response.ok || !uploaded.secure_url) throw new Error(uploaded.error?.message || "Tải ảnh lên thất bại.");
          images.push({ imageUrl: uploaded.secure_url, imagePublicId: uploaded.public_id });
        }
      }
      await api(`/api/products/${productId}/reviews`, {
        method: "POST",
        token,
        body: { orderId: Number(orderId), rating, comment: comment.trim(), images },
      });
      setComment("");
      setFiles([]);
      setOrderId("");
      const [nextOrders] = await Promise.all([
        api(`/api/products/${productId}/reviews/eligible-orders`, { token }),
        refreshReviews(),
      ]);
      setOrders(nextOrders || []);
    } catch (submitError) {
      setError(submitError.message || "Không gửi được đánh giá.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel panel-pad stack" style={{ marginTop: 28, gap: 18 }}>
      <div className="row between" style={{ alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 21 }}>Đánh giá sản phẩm</h2>
          <div className="small muted row" style={{ marginTop: 5, gap: 5, alignItems: "center" }}>
            {summary.averageRating != null && <Star size={13} fill="#f59e0b" color="#f59e0b" aria-hidden="true" />}
            <span>{summary.averageRating != null ? `${summary.averageRating.toFixed(1)} · ` : ""}{summary.reviewCount} đánh giá</span>
          </div>
        </div>
      </div>

      {token ? (orders.some((order) => !order.reviewed) ? (
        <form onSubmit={submit} className="stack-sm" style={{ padding: 16, borderRadius: 12, background: "var(--ground)" }}>
          <b>Chia sẻ trải nghiệm của bạn</b>
          <label className="stack-sm small">
            Đơn hàng đã giao thành công
            <select className="input" required value={orderId} onChange={(event) => setOrderId(event.target.value)}>
              <option value="">Chọn đơn hàng</option>
              {orders.filter((order) => !order.reviewed).map((order) => (
                <option key={order.id} value={order.id}>{order.code || `Đơn #${order.id}`} · {formatDate(order.createdAt)}</option>
              ))}
            </select>
          </label>
          <div className="stack-sm">
            <span className="small">Số sao</span>
            <div className="row" role="radiogroup" aria-label="Số sao đánh giá" style={{ gap: 4 }}>
              {[1, 2, 3, 4, 5].map((value) => (
                <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} sao`} onClick={() => setRating(value)} style={{ border: 0, background: "none", padding: 3, cursor: "pointer" }}>
                  <Star size={24} fill={rating >= value ? "#f59e0b" : "transparent"} color={rating >= value ? "#f59e0b" : "#9ca3af"} />
                </button>
              ))}
            </div>
          </div>
          <label className="stack-sm small">
            Bình luận
            <textarea className="input" rows={4} maxLength={2000} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Sản phẩm dùng có tốt không?" />
          </label>
          <div className="stack-sm">
            <label className="btn sm" style={{ width: "fit-content", cursor: files.length >= MAX_IMAGES ? "not-allowed" : "pointer" }}>
              <ImagePlus size={16} /> Thêm ảnh ({files.length}/{MAX_IMAGES})
              <input type="file" accept="image/*" multiple hidden disabled={files.length >= MAX_IMAGES} onChange={addFiles} />
            </label>
            {!!previews.length && <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              {previews.map(({ file, url }, index) => (
                <div key={`${file.name}-${index}`} style={{ position: "relative" }}>
                  <img src={url} alt="Ảnh đánh giá" style={{ width: 72, height: 72, borderRadius: 8, objectFit: "cover" }} />
                  <button type="button" aria-label="Xoá ảnh" onClick={() => setFiles((current) => current.filter((_, i) => i !== index))} style={{ position: "absolute", top: -6, right: -6, border: 0, borderRadius: "50%", width: 22, height: 22, cursor: "pointer" }}><X size={14} /></button>
                </div>
              ))}
            </div>}
          </div>
          {error && <p className="small" role="alert" style={{ color: "var(--stop)", margin: 0 }}>{error}</p>}
          <button className="btn" type="submit" disabled={busy || !orderId} style={{ width: "fit-content" }}>
            <Send size={15} /> {busy ? "Đang gửi…" : "Gửi đánh giá"}
          </button>
        </form>
      ) : null) : (
        <p className="small muted" style={{ margin: 0 }}>Đăng nhập bằng tài khoản khách hàng đã mua và nhận sản phẩm để gửi đánh giá. <Link href={`/login?next=/products/${productId}`}>Đăng nhập</Link></p>
      )}

      {!reviews.length ? <p className="small muted" style={{ margin: 0 }}>Sản phẩm chưa có đánh giá nào.</p> : (
        <div className="stack" style={{ gap: 14 }}>
          {reviews.map((review) => (
            <article key={review.id} className="stack-sm" style={{ borderTop: "1px solid var(--line-soft)", paddingTop: 14 }}>
              <div className="row between" style={{ gap: 10, flexWrap: "wrap" }}>
                <div className="row" style={{ gap: 8, alignItems: "center" }}>
                  <b>{review.name}</b>
                  {review.verifiedPurchase ? (
                    <span className="small muted row" style={{ gap: 3, alignItems: "center" }}><BadgeCheck size={14} color="var(--go)" /> Đã mua hàng</span>
                  ) : null}
                </div>
                <time className="small muted" dateTime={review.createdAt}>{formatDate(review.createdAt)}</time>
              </div>
              <div className="row" aria-label={`${review.rating} sao`} style={{ gap: 2 }}>
                {[1, 2, 3, 4, 5].map((star) => <Star key={star} size={14} fill={star <= review.rating ? "#f59e0b" : "transparent"} color={star <= review.rating ? "#f59e0b" : "#d1d5db"} />)}
              </div>
              {review.comment && <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{review.comment}</p>}
              {!!review.images?.length && <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                {review.images.map((image, index) => <a key={`${image.imageUrl}-${index}`} href={image.imageUrl} target="_blank" rel="noreferrer"><img src={image.imageUrl} alt="Ảnh khách hàng đánh giá sản phẩm" style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 8 }} /></a>)}
              </div>}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

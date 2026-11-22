import Link from "next/link";

export default function NotFound() {
  return (
    <div style={{ padding: "80px 24px", textAlign: "center", minHeight: "60vh", display: "grid", placeContent: "center" }}>
      <h2 style={{ fontSize: 28, fontWeight: 700, marginBottom: 12 }}>404 - Không tìm thấy trang</h2>
      <p style={{ color: "var(--muted)", marginBottom: 24 }}>Trang bạn đang tìm kiếm không tồn tại hoặc đã được chuyển đi.</p>
      <div>
        <Link href="/" className="btn primary" style={{ display: "inline-flex" }}>
          Về trang chủ
        </Link>
      </div>
    </div>
  );
}

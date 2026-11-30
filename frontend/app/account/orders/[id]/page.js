"use client";
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useRouter } from 'next/navigation';
import confetti from 'canvas-confetti';
import { api, loadToken } from '@/lib/api';
import RemoteTracking from '@/components/RemoteTracking';
import { Modal, TrackingSkeleton } from '@/components/ui';
import { playSuccess } from '@/lib/audio-juice';
import { useStore } from '@/lib/store';

function Detail() {
  const { id } = useParams(), params = useSearchParams();
  const router = useRouter();
  const { actions } = useStore();
  const [tracking, setTracking] = useState(null), [error, setError] = useState(''), [loading, setLoading] = useState(true), [cancelBusy, setCancelBusy] = useState(false);
  const [acceptBusy, setAcceptBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false), [cancelReason, setCancelReason] = useState(''), [cancelNotice, setCancelNotice] = useState('');
  const [reorderBusy, setReorderBusy] = useState(false);

  async function acceptShipping() {
    setAcceptBusy(true);
    try {
      await api(`/api/orders/${encodeURIComponent(id)}/external-shipping/accept`, { method: 'POST', token: loadToken(), body: { version: tracking.external_quote_version } });
      setTracking(await api(`/api/account/orders/${encodeURIComponent(id)}`, { token: loadToken() }));
      setError('');
    } catch (e) { setError(e.message); } finally { setAcceptBusy(false); }
  }

  async function cancelOrder() {
    if (cancelBusy || !cancelReason.trim()) return;
    setCancelBusy(true);
    try {
      await api(`/api/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST', token: loadToken(), body: { reason: cancelReason.trim() } });
      const updated = await api(`/api/account/orders/${encodeURIComponent(id)}`, { token: loadToken() });
      setTracking(updated);
      setCancelOpen(false);
      setCancelReason('');
      setCancelNotice(`Đơn ${updated.code} đã được huỷ thành công.`);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setCancelBusy(false);
    }
  }

  function reorder() {
    if (!tracking?.items?.length) return setError('Đơn hàng không có sản phẩm để đặt lại.');
    const items = tracking.items.map((item) => ({ productId: Number(item.product_id), qty: Number(item.quantity) }));
    if (items.some((item) => !Number.isInteger(item.productId) || item.productId < 1 || !Number.isInteger(item.qty) || item.qty < 1)) {
      return setError('Không thể lấy danh sách sản phẩm của đơn này để đặt lại.');
    }
    setReorderBusy(true);
    setError('');
    actions.replaceCart(items);
    try {
      sessionStorage.setItem('tv_reorder_draft', JSON.stringify({
        items,
        address: tracking.address,
        lat: tracking.lat,
        lng: tracking.lng,
        deliveryDate: tracking.delivery_date,
        timeWindow: tracking.time_window,
        deliveryType: tracking.delivery_type,
        paymentMethod: tracking.payment_method,
        note: tracking.note,
        isGift: tracking.is_gift,
        recipientName: tracking.recipient_name,
        recipientPhone: tracking.recipient_phone,
      }));
    } catch {}
    router.push('/checkout?reorder=1');
  }

  useEffect(() => {
    let mounted = true;
    async function refresh() {
      try {
        const data = await api(`/api/account/orders/${encodeURIComponent(id)}`, { token: loadToken() });
        if (mounted) {
          setTracking(data);
          setError('');
        }
      } catch (e) {
        if (mounted) {
          setTracking(null);
          setError(e.message);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [id]);

  useEffect(() => {
    if (params.get('new') && tracking) {
      playSuccess();
      try {
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
        });
      } catch {}
    }
  }, [params, tracking]);

  if (loading) return <TrackingSkeleton />;
  return (
    <div className="stack">
      <Link href="/account/orders" className="small muted">‹ Đơn hàng của tôi</Link>
      {error && <div className="notice bad">{error}</div>}
      {cancelNotice && <div className="notice ok animate-pop-in" role="status">{cancelNotice}</div>}
      {tracking && (
        <>
          {params.get('new') && (
            <div className="notice ok" style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 }}>
              <span>🎉</span>
              <div>
                <b>Đặt hàng thành công!</b> Mã đơn của bạn là <b>{tracking.code}</b>. {tracking.delivery_region === 'OUTSIDE' ? 'Cửa hàng sẽ báo phí vận chuyển để bạn xác nhận.' : 'Đơn hàng đang chờ cửa hàng xử lý.'}
              </div>
            </div>
          )}
          {tracking.status === 'CANCELLED' && <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" disabled={reorderBusy} onClick={reorder}>{reorderBusy ? 'Đang chuẩn bị đơn…' : 'Đặt lại đơn'}</button></div>}
          {['PENDING', 'CONFIRMED', 'READY', 'SCHEDULED'].includes(tracking.status) && <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn danger" disabled={cancelBusy} onClick={() => { setCancelReason(''); setCancelOpen(true); }}>{cancelBusy ? 'Đang huỷ đơn…' : 'Huỷ đơn hàng'}</button></div>}
          {tracking.delivery_region === 'OUTSIDE' && <section className="panel panel-pad stack-sm">
            <h3>Giao hàng ngoài tỉnh</h3>
            {tracking.external_shipping_status === 'AWAITING_QUOTE' ? <p>Cửa hàng đang báo phí vận chuyển.</p> : <>
              <div className={tracking.external_shipping_status === 'AWAITING_CUSTOMER' ? 'external-quote-layout' : 'stack-sm'}>
                <div className="stack-sm">
                  <p>Đơn vị vận chuyển: <b>{tracking.external_carrier}</b> · Mã vận đơn: <b>{tracking.external_tracking_code}</b></p>
                  <p>Tiền hàng: <b>{Number(tracking.subtotal).toLocaleString('vi-VN')} ₫</b> · Phí giao: <b>{Number(tracking.shipping_fee).toLocaleString('vi-VN')} ₫</b> · Tổng: <b>{Number(tracking.total).toLocaleString('vi-VN')} ₫</b></p>
                  <p>Dự kiến: {tracking.external_delivery_estimate}</p>
                  {tracking.external_staff_note && <p>{tracking.external_staff_note}</p>}
                  {tracking.external_shipping_status === 'AWAITING_PAYMENT' && <p>Vui lòng thanh toán trong 30 phút bằng QR PayOS bên dưới.</p>}
                  {tracking.external_shipping_status === 'APPROVED' && <p>Phí đã xác nhận. Phương thức: {tracking.payment_method === 'PAYOS' ? 'đã thanh toán online' : 'COD'}.</p>}
                </div>
                {tracking.external_shipping_status === 'AWAITING_CUSTOMER' && <div className="external-quote-actions">
                  <button className="btn" disabled={acceptBusy} onClick={acceptShipping}>{acceptBusy ? 'Đang xác nhận…' : 'Đồng ý phí vận chuyển'}</button>
                  <button className="btn secondary" onClick={async () => { try { await api(`/api/orders/${id}/external-payment-method`, { method: 'PATCH', token: loadToken(), body: { method: tracking.payment_method === 'PAYOS' ? 'COD' : 'PAYOS' } }); setTracking(await api(`/api/account/orders/${id}`, { token: loadToken() })); } catch (e) { setError(e.message); } }}>{tracking.payment_method === 'PAYOS' ? 'Đổi sang COD' : 'Thanh toán online'}</button>
                </div>}
                {tracking.external_shipping_status === 'AWAITING_PAYMENT' && <div className="external-quote-actions"><button className="btn secondary" onClick={async () => { try { await api(`/api/orders/${id}/external-payment-method`, { method: 'PATCH', token: loadToken(), body: { method: 'COD' } }); setTracking(await api(`/api/account/orders/${id}`, { token: loadToken() })); } catch (e) { setError(e.message); } }}>Đổi sang COD</button></div>}
              </div>
            </>}
          </section>}
          <RemoteTracking
            tracking={tracking}
            paymentRequest={{ path: `/api/orders/${id}/payos`, options: { method: "POST", token: loadToken() } }}
            proofRequest={{ path: `/api/account/orders/${id}/proof`, options: { token: loadToken() } }}
          />
        </>
      )}
      {cancelOpen && <Modal title="Huỷ đơn hàng" onClose={() => { if (!cancelBusy) setCancelOpen(false); }} footer={<><button className="btn secondary" disabled={cancelBusy} onClick={() => setCancelOpen(false)}>Quay lại</button><button className="btn danger" disabled={cancelBusy || !cancelReason.trim()} onClick={cancelOrder}>{cancelBusy ? 'Đang huỷ đơn…' : 'Xác nhận huỷ đơn'}</button></>}>
        <p className="small muted">Vui lòng cho biết lý do huỷ đơn {tracking?.code}.</p>
        <label className="field"><span>Lý do huỷ đơn</span><textarea className="input" rows={3} maxLength={500} required value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} placeholder="Nhập lý do huỷ đơn" /></label>
        {error && <div className="notice bad">{error}</div>}
      </Modal>}
    </div>
  );
}

export default function OrderDetailPage() {
  return (
    <Suspense fallback={<TrackingSkeleton />}>
      <Detail />
    </Suspense>
  );
}

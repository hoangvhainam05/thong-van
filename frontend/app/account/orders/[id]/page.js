"use client";
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import confetti from 'canvas-confetti';
import { api, loadToken } from '@/lib/api';
import RemoteTracking from '@/components/RemoteTracking';
import { TrackingSkeleton } from '@/components/ui';
import { playSuccess } from '@/lib/audio-juice';

function Detail() {
  const { id } = useParams(), params = useSearchParams();
  const [tracking, setTracking] = useState(null), [error, setError] = useState(''), [loading, setLoading] = useState(true), [cancelBusy, setCancelBusy] = useState(false);
  const [acceptBusy, setAcceptBusy] = useState(false);

  async function acceptShipping() {
    setAcceptBusy(true);
    try {
      await api(`/api/orders/${encodeURIComponent(id)}/external-shipping/accept`, { method: 'POST', token: loadToken(), body: { version: tracking.external_quote_version } });
      setTracking(await api(`/api/account/orders/${encodeURIComponent(id)}`, { token: loadToken() }));
      setError('');
    } catch (e) { setError(e.message); } finally { setAcceptBusy(false); }
  }

  async function cancelOrder() {
    if (cancelBusy || !window.confirm(`Bạn muốn huỷ đơn ${tracking.code}?`)) return;
    setCancelBusy(true);
    try {
      await api(`/api/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST', token: loadToken(), body: { reason: 'Khách tự huỷ đơn' } });
      const updated = await api(`/api/account/orders/${encodeURIComponent(id)}`, { token: loadToken() });
      setTracking(updated);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setCancelBusy(false);
    }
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
          {['PENDING', 'CONFIRMED', 'READY', 'SCHEDULED'].includes(tracking.status) && <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn danger" disabled={cancelBusy} onClick={cancelOrder}>{cancelBusy ? 'Đang huỷ đơn…' : 'Huỷ đơn hàng'}</button></div>}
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

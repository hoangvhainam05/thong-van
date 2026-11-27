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
                <b>Đặt hàng thành công!</b> Mã đơn của bạn là <b>{tracking.code}</b>. Xe giao hàng đang được xếp tuyến thông minh.
              </div>
            </div>
          )}
          {['PENDING', 'CONFIRMED', 'READY', 'SCHEDULED'].includes(tracking.status) && <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn danger" disabled={cancelBusy} onClick={cancelOrder}>{cancelBusy ? 'Đang huỷ đơn…' : 'Huỷ đơn hàng'}</button></div>}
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

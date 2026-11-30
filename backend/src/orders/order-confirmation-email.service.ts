import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import { Order, PaymentStatus } from '../database/entities';
import type { DeliveryProofAttachment } from '../routes/delivery-proof.service';

type SendResult = 'sent' | 'missing-email' | 'smtp-not-configured';

@Injectable()
export class OrderConfirmationEmailService {
  constructor(private readonly config: ConfigService) {}

  async sendExternalQuote(order: Order): Promise<SendResult> {
    const to = order.customer?.email?.trim().toLowerCase();
    if (!to) return 'missing-email';
    const user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
    if (!user || !pass) return 'smtp-not-configured';
    const code = order.code || `TV${String(order.id).padStart(6, '0')}`;
    const base = this.config.get<string>('app.publicUrl') || this.config.get<string>('payos.frontendUrl') || 'http://localhost:3000';
    const link = new URL(`/account/orders/${order.id}`, base).toString();
    const lines = [`Đơn hàng ${code}`, `Tiền hàng: ${formatMoney(Number(order.subtotal))}`, `Phí vận chuyển: ${formatMoney(Number(order.shippingFee))}`, `Đơn vị vận chuyển: ${order.externalCarrier}`, `Mã vận đơn: ${order.externalTrackingCode}`, `Dự kiến giao: ${order.externalDeliveryEstimate}`, order.externalStaffNote || '', `Xem và xác nhận phí vận chuyển: ${link}`];
    await createTransport({ service: 'gmail', auth: { user, pass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 }).sendMail({
      from: `Thông Vân <${user}>`, to, subject: `Xác nhận phí giao hàng · Đơn ${code}`,
      text: lines.join('\n'), html: `${lines.slice(0, -1).filter(Boolean).map((line) => `<p>${escapeHtml(line)}</p>`).join('')}<p><a href="${escapeHtml(link)}">Xem và xác nhận phí vận chuyển</a></p>`,
    });
    return 'sent';
  }

  async sendExternalPaymentInstructions(order: Order, checkoutUrl?: string): Promise<SendResult> {
    const to = order.customer?.email?.trim().toLowerCase();
    if (!to) return 'missing-email';
    const user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
    if (!user || !pass) return 'smtp-not-configured';
    const code = order.code || `TV${String(order.id).padStart(6, '0')}`;
    const base = this.config.get<string>('app.publicUrl') || this.config.get<string>('payos.frontendUrl') || 'http://localhost:3000';
    const link = new URL(`/account/orders/${order.id}`, base).toString();
    const payLink = checkoutUrl || link;
    const text = `Đơn hàng ${code} đã có phí vận chuyển. Tiền hàng: ${formatMoney(Number(order.subtotal))}. Phí ship: ${formatMoney(Number(order.shippingFee))}. Tổng cần thanh toán: ${formatMoney(Number(order.total))}. Mở liên kết PayOS để xem mã QR và thanh toán trong 30 phút: ${payLink}\nChi tiết đơn hàng: ${link}`;
    await createTransport({ service: 'gmail', auth: { user, pass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 }).sendMail({
      from: `Thông Vân <${user}>`, to, subject: `Thanh toán đơn ${code} trong 30 phút`, text,
      html: `<p>Đơn hàng <b>${escapeHtml(code)}</b></p><p>Tiền hàng: <b>${formatMoney(Number(order.subtotal))}</b></p><p>Phí ship: <b>${formatMoney(Number(order.shippingFee))}</b></p><p>Tổng cần thanh toán: <b>${formatMoney(Number(order.total))}</b></p><p>Mã QR thanh toán PayOS có hiệu lực trong 30 phút.</p><p><a href="${escapeHtml(payLink)}">Mở mã QR và thanh toán</a></p><p><a href="${escapeHtml(link)}">Xem chi tiết đơn hàng</a></p>`,
    });
    return 'sent';
  }

  async sendPaymentSuccess(order: Order): Promise<SendResult> {
    const to = order.customer?.email?.trim().toLowerCase();
    if (!to) return 'missing-email';
    const user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
    if (!user || !pass) return 'smtp-not-configured';
    const code = order.code || `TV${String(order.id).padStart(6, '0')}`;
    const total = formatMoney(Number(order.total));
    const url = this.trackingUrl(code);
    await createTransport({ service: 'gmail', auth: { user, pass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 }).sendMail({
      from: `Thông Vân <${user}>`, to,
      subject: `Thanh toán thành công · Đơn hàng ${code}`,
      text: `Đơn hàng ${code} đã thanh toán thành công ${total}.\nTra cứu đơn hàng: ${url}`,
      html: `<p>Đơn hàng <b>${escapeHtml(code)}</b> đã thanh toán thành công <b>${escapeHtml(total)}</b>.</p><p><a href="${escapeHtml(url)}">Tra cứu đơn hàng</a></p>`,
    });
    return 'sent';
  }

  async send(order: Order, delayedFrom?: string): Promise<SendResult> {
    const to = order.customer?.email?.trim().toLowerCase();
    if (!to) return 'missing-email';

    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (!user || !pass) return 'smtp-not-configured';

    const code = order.code || `TV${String(order.id).padStart(6, '0')}`;
    const trackingUrl = this.trackingUrl(code);
    const deliveryDate = formatDate(order.deliveryDate);
    const start = formatTime(order.timeWindowStart);
    const end = formatTime(order.timeWindowEnd);
    const deliveryEstimate = order.deliveryRegion === 'OUTSIDE'
      ? order.externalDeliveryEstimate || 'Đơn vị vận chuyển sẽ cập nhật thời gian giao hàng sau khi nhận đơn.'
      : order.deliveryType === 'EXPRESS' && order.estimatedDeliveryMinutes != null
      ? `Giao hỏa tốc, dự kiến sau ${order.estimatedDeliveryMinutes} phút`
      : `${deliveryDate}, ${start}–${end}`;
    const items = (order.items || []).map((item) => ({
      name: item.product?.name || 'Sản phẩm',
      quantity: Number(item.quantity || 0),
      unitPrice: Number(item.unitPrice || 0),
    }));
    const total = formatMoney(Number(order.total || 0));
    const shipping = order.deliveryRegion === 'OUTSIDE' && order.externalShippingStatus === 'AWAITING_QUOTE'
      ? 'Chờ cửa hàng báo phí và bạn xác nhận' : formatMoney(Number(order.shippingFee || 0));
    const paymentMethod = paymentMethodLabel(order);
    const paymentStatus = order.paymentStatus === PaymentStatus.PAID ? 'Đã thanh toán' : 'Chưa thanh toán';
    const safe = (value: string) => escapeHtml(value);

    const text = [
      delayedFrom ? `Xin lỗi ${order.customer.name}, do đơn hàng gặp sự cố và chưa được xếp tuyến, đơn sẽ được giao chậm sang ngày ${deliveryDate}, trong khung giờ đã chọn.` : `Cảm ơn ${order.customer.name} đã đặt hàng tại Thông Vân.`,
      ...(delayedFrom ? [`Ngày giao trước đó: ${formatDate(delayedFrom)}`] : []),
      `Mã đơn hàng: ${code}`,
      '',
      'Sản phẩm:',
      ...items.map((item) => `- ${item.name} × ${item.quantity}: ${formatMoney(item.unitPrice * item.quantity)}`),
      '',
      `Phí giao hàng: ${shipping}`,
      `Tổng cộng: ${total}`,
      `Người nhận: ${order.recipientName || order.customer.name}`,
      `Số điện thoại nhận hàng: ${order.recipientPhone || order.customer.phone}`,
      `Số điện thoại dùng tra cứu: ${order.customer.phone}`,
      `Địa chỉ giao hàng: ${order.address}`,
      `Thời gian dự kiến: ${deliveryEstimate}`,
      `Thanh toán: ${paymentMethod} · ${paymentStatus}`,
      '',
      `Tra cứu đơn hàng: ${trackingUrl}`,
      'Mở đường dẫn và nhập số điện thoại đặt hàng để xem trạng thái giao hàng.',
    ].join('\n');

    const itemRows = items.map((item) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0">${safe(item.name)} × ${item.quantity}</td>
        <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;text-align:right;white-space:nowrap">${formatMoney(item.unitPrice * item.quantity)}</td>
      </tr>`).join('');
    const html = `<!doctype html>
      <html lang="vi"><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#172033">
        <div style="max-width:640px;margin:24px auto;padding:28px;background:#fff;border:1px solid #e2e8f0;border-radius:16px">
          <h1 style="margin:0 0 8px;color:#1d4f91;font-size:24px">Thông Vân · ${delayedFrom ? 'Thông báo giao hàng chậm' : 'Đặt hàng thành công'}</h1>
          <p style="margin:0 0 22px;color:#475569">${delayedFrom ? `Xin lỗi ${safe(order.customer.name)}, do đơn hàng gặp sự cố và chưa được xếp tuyến, đơn sẽ giao chậm sang ngày ${safe(deliveryDate)} trong khung giờ đã chọn. Ngày giao trước đó: ${safe(formatDate(delayedFrom))}.` : `Cảm ơn ${safe(order.customer.name)} đã đặt hàng.`}</p>
          <div style="padding:16px;background:#eff6ff;border-radius:12px"><span style="color:#475569">Mã đơn hàng</span><br><b style="font-size:22px">${safe(code)}</b></div>
          <h2 style="margin:24px 0 8px;font-size:18px">Thông tin đơn hàng</h2>
          <table style="width:100%;border-collapse:collapse">${itemRows}
            <tr><td style="padding:10px 0;color:#475569">Phí giao hàng</td><td style="padding:10px 0;text-align:right">${shipping}</td></tr>
            <tr><td style="padding:10px 0;font-weight:bold">Tổng cộng</td><td style="padding:10px 0;text-align:right;font-weight:bold">${total}</td></tr>
          </table>
          <h2 style="margin:24px 0 8px;font-size:18px">Thông tin giao hàng</h2>
          <p style="margin:6px 0"><b>Người nhận:</b> ${safe(order.recipientName || order.customer.name)}</p>
          <p style="margin:6px 0"><b>Số điện thoại:</b> ${safe(order.recipientPhone || order.customer.phone)}</p>
          <p style="margin:6px 0"><b>Số điện thoại dùng tra cứu:</b> ${safe(order.customer.phone)}</p>
          <p style="margin:6px 0"><b>Địa chỉ:</b> ${safe(order.address)}</p>
          <p style="margin:6px 0"><b>Thời gian dự kiến:</b> ${safe(deliveryEstimate)}</p>
          <p style="margin:6px 0"><b>Thanh toán:</b> ${safe(paymentMethod)} · ${safe(paymentStatus)}</p>
          <div style="margin:26px 0;text-align:center">
            <a href="${safe(trackingUrl)}" style="display:inline-block;padding:13px 22px;background:#1d4f91;color:#fff;text-decoration:none;border-radius:10px;font-weight:bold">Tra cứu đơn hàng</a>
          </div>
          <p style="margin:0;color:#64748b;font-size:13px">Mở đường dẫn và nhập số điện thoại đặt hàng để xem trạng thái giao hàng.</p>
        </div>
      </body></html>`;

    const transporter = createTransport({
      service: 'gmail',
      auth: { user, pass },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
    });
    await transporter.sendMail({
      from: `Thông Vân <${user}>`,
      to,
      subject: delayedFrom ? `Thông báo giao hàng chậm · Đơn hàng ${code}` : `Đặt hàng thành công · Đơn hàng ${code}`,
      text,
      html,
    });
    return 'sent';
  }

  async sendStatus(order: Order, status: 'CONFIRMED' | 'READY' | 'SCHEDULED' | 'OUT_FOR_DELIVERY'): Promise<SendResult> {
    const to = order.customer?.email?.trim().toLowerCase();
    if (!to) return 'missing-email';
    const user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
    if (!user || !pass) return 'smtp-not-configured';
    const descriptions = {
      CONFIRMED: ['Đơn hàng đã được xác nhận', 'Cửa hàng đã xác nhận đơn hàng của bạn.'],
      READY: ['Đơn hàng đã chuẩn bị xong', 'Đơn hàng của bạn đã được chuẩn bị và sẵn sàng để xếp lịch giao.'],
      SCHEDULED: ['Đơn hàng đã được xếp lịch giao', 'Đơn hàng của bạn đã được xếp vào tuyến giao hàng.'],
      OUT_FOR_DELIVERY: ['Đơn hàng đang được giao', 'Tài xế đã xuất phát và đang giao đơn hàng của bạn.'],
    } as const;
    const [title, message] = descriptions[status];
    const code = order.code || `TV${String(order.id).padStart(6, '0')}`;
    const trackingUrl = this.trackingUrl(code);
    const details = `Mã đơn hàng: ${code}\nThời gian dự kiến: ${formatDate(order.deliveryDate)}, ${formatTime(order.timeWindowStart)}–${formatTime(order.timeWindowEnd)}\nTra cứu đơn hàng: ${trackingUrl}`;
    await createTransport({ service: 'gmail', auth: { user, pass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 }).sendMail({
      from: `Thông Vân <${user}>`, to, subject: `${title} · ${code}`,
      text: `${message}\n\n${details}`,
      html: `<div style="font-family:Arial,sans-serif;color:#172033"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p><p>Mã đơn hàng: <b>${escapeHtml(code)}</b></p><p>Thời gian dự kiến: ${escapeHtml(formatDate(order.deliveryDate))}, ${escapeHtml(formatTime(order.timeWindowStart))}–${escapeHtml(formatTime(order.timeWindowEnd))}</p><a href="${escapeHtml(trackingUrl)}">Tra cứu đơn hàng</a></div>`,
    });
    return 'sent';
  }

  async sendDelivered(order: Order, proofImages: DeliveryProofAttachment[]): Promise<SendResult> {
    const to = order.customer?.email?.trim().toLowerCase();
    if (!to) return 'missing-email';
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (!user || !pass) return 'smtp-not-configured';
    if (!proofImages.length) throw new Error('Thiếu ảnh minh chứng giao hàng');

    const code = order.code || `TV${String(order.id).padStart(6, '0')}`;
    const trackingUrl = this.trackingUrl(code);
    const safe = (value: string) => escapeHtml(value);
    const text = [
      `Xin chào ${order.recipientName || order.customer.name},`,
      `Đơn hàng ${code} đã được giao thành công.`,
      `Địa chỉ giao hàng: ${order.address}`,
      `Số ảnh minh chứng đính kèm: ${proofImages.length}`,
      '',
      `Tra cứu đơn hàng: ${trackingUrl}`,
      'Ảnh minh chứng giao hàng được đính kèm trong email này.',
    ].join('\n');
    const html = `<!doctype html><html lang="vi"><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#172033">
      <div style="max-width:640px;margin:24px auto;padding:28px;background:#fff;border:1px solid #e2e8f0;border-radius:16px">
        <h1 style="margin:0 0 16px;color:#1d4f91;font-size:24px">Đơn hàng đã được giao thành công</h1>
        <p>Xin chào ${safe(order.recipientName || order.customer.name)},</p>
        <p>Đơn hàng <b>${safe(code)}</b> đã được giao thành công tại địa chỉ:</p>
        <p><b>${safe(order.address)}</b></p>
        <p>${proofImages.length} ảnh minh chứng được đính kèm trong email này.</p>
        <p><a href="${safe(trackingUrl)}" style="display:inline-block;padding:12px 20px;background:#1d4f91;color:#fff;text-decoration:none;border-radius:10px;font-weight:bold">Xem thông tin đơn hàng</a></p>
      </div></body></html>`;
    const transporter = createTransport({
      service: 'gmail', auth: { user, pass }, connectionTimeout: 8000,
      greetingTimeout: 8000, socketTimeout: 12000,
    });
    await transporter.sendMail({
      from: `Thông Vân <${user}>`, to,
      subject: `Đơn hàng ${code} đã được giao thành công`, text, html,
      attachments: proofImages.map((image) => ({
        filename: image.filename, content: image.content, contentType: image.contentType,
      })),
    });
    return 'sent';
  }

  async sendUnconfirmedCancellation(order: Order, reason: string): Promise<SendResult> {
    const to = order.customer?.email?.trim().toLowerCase();
    if (!to) return 'missing-email';
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (!user || !pass) return 'smtp-not-configured';

    const code = order.code || `TV${String(order.id).padStart(6, '0')}`;
    const hotline = '1900 0000';
    const name = order.customer?.name || order.recipientName || 'Quý khách';
    const text = [
      `Xin chào ${name},`,
      `Đơn hàng ${code} đã được hệ thống tự động huỷ vì cửa hàng chưa xác nhận đơn trong vòng 48 giờ kể từ khi đặt hàng.`,
      `Lý do: ${reason}`,
      'Nếu bạn vẫn có nhu cầu mua sản phẩm, vui lòng đặt lại đơn hoặc liên hệ cửa hàng để được hỗ trợ ngay.',
      `Hotline hỗ trợ: ${hotline}`,
      '',
      'Thông Vân cảm ơn bạn đã thông cảm và mong sớm được phục vụ.',
    ].join('\n');
    const safe = (value: string) => escapeHtml(value);
    const html = `<!doctype html><html lang="vi"><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#172033">
      <div style="max-width:640px;margin:24px auto;padding:28px;background:#fff;border:1px solid #e2e8f0;border-radius:16px">
        <h1 style="margin:0 0 16px;color:#1d4f91;font-size:24px">Thông báo huỷ đơn hàng</h1>
        <p>Xin chào ${safe(name)},</p>
        <p>Đơn hàng <b>${safe(code)}</b> đã được hệ thống tự động huỷ vì cửa hàng chưa xác nhận đơn trong vòng <b>48 giờ</b> kể từ khi đặt hàng.</p>
        <p><b>Lý do:</b> ${safe(reason)}</p>
        <p>Nếu bạn vẫn có nhu cầu mua sản phẩm, vui lòng đặt lại đơn hoặc liên hệ cửa hàng để được hỗ trợ ngay.</p>
        <p><b>Hotline hỗ trợ: ${hotline}</b></p>
        <p style="color:#64748b">Thông Vân cảm ơn bạn đã thông cảm và mong sớm được phục vụ.</p>
      </div></body></html>`;

    const transporter = createTransport({
      service: 'gmail', auth: { user, pass }, connectionTimeout: 8000,
      greetingTimeout: 8000, socketTimeout: 12000,
    });
    await transporter.sendMail({
      from: `Thông Vân <${user}>`, to,
      subject: `Thông báo huỷ đơn hàng ${code} · Thông Vân`, text, html,
    });
    return 'sent';
  }

  private trackingUrl(code: string) {
    const configured = process.env.PUBLIC_APP_URL
      || process.env.FRONTEND_URL
      || this.config.get<string>('app.publicUrl')
      || this.config.get<string>('payos.frontendUrl')
      || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');
    const base = /^[a-z][a-z\d+.-]*:\/\//i.test(configured) ? configured : `https://${configured}`;
    const url = new URL('/track', base);
    url.searchParams.set('code', code);
    return url.toString();
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] || character);
}

function formatMoney(value: number) {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value)} ₫`;
}

function formatDate(value: string | Date) {
  const date = value instanceof Date
    ? `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`
    : String(value).slice(0, 10);
  const [year, month, day] = date.split('-');
  return year && month && day ? `${day}/${month}/${year}` : date;
}

function formatTime(value: string) {
  return String(value || '').slice(0, 5) || '—';
}

function paymentMethodLabel(order: Order) {
  if (order.paymentMethod === 'PAYOS') return 'PayOS';
  if (order.paymentMethod === 'BANK_TRANSFER') return 'Chuyển khoản ngân hàng';
  if (order.paymentMethod === 'COUNTER_CASH') return 'Tiền mặt tại quầy';
  return 'Tiền mặt khi nhận hàng (COD)';
}

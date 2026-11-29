import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { DataSource } from 'typeorm';
import { Order, OrderHistoryEvent, OrderHistoryEventType, OrderStatus, PaymentStatus } from '../database/entities';
import { OrderConfirmationEmailService } from './order-confirmation-email.service';

function expirationDate(value: unknown, fallback: Date) {
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value < 1e12 ? value * 1000 : value);
  if (typeof value === 'string' && value) {
    const numeric = Number(value);
    const parsed = Number.isFinite(numeric) ? new Date(numeric < 1e12 ? numeric * 1000 : numeric) : new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return fallback;
}

function signature(data: Record<string, any>, key: string) {
  const text = Object.keys(data).sort().filter(k => data[k] !== undefined).map(k => {
    let value = data[k];
    if (Array.isArray(value)) value = JSON.stringify(value.map(v => v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));
    if (value == null || value === 'null' || value === 'undefined') value = '';
    return `${k}=${value}`;
  }).join('&');
  return createHmac('sha256', key).update(text).digest('hex');
}

// VietQR EMV fields contain the actual bank account and transfer reference.
function fields(value: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (let offset = 0; offset + 4 <= value.length;) {
    const id = value.slice(offset, offset + 2), lengthText = value.slice(offset + 2, offset + 4);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lengthText)) return {};
    const length = Number(lengthText); offset += 4;
    if (offset + length > value.length) return {};
    result[id] = value.slice(offset, offset + length); offset += length;
  }
  return result;
}
function paymentDetails(qr: string | null) {
  if (!qr) return null;
  const root = fields(qr), merchant = fields(root['38'] || ''), bank = fields(merchant['01'] || ''), extra = fields(root['62'] || '');
  if (!bank['00'] || !bank['01'] || !extra['08']) return null;
  return { bankCode: bank['00'], accountNumber: bank['01'], transferContent: extra['08'], amount: root['54'] || null };
}

@Injectable()
export class PayosService {
  private readonly logger = new Logger(PayosService.name);
  constructor(private readonly db: DataSource, private readonly config: ConfigService, @Optional() private readonly email?: OrderConfirmationEmailService) {}
  private get credentials() {
    return { client: this.config.get<string>('payos.clientId', ''), api: this.config.get<string>('payos.apiKey', ''), key: this.config.get<string>('payos.checksumKey', ''), origin: this.config.get<string>('payos.frontendUrl', '') };
  }
  available() { const c = this.credentials; return Boolean(c.client && c.api && c.key && c.origin); }
  async changeExternalPayment(id: number, customerId: number | null | undefined, method: 'COD' | 'PAYOS') {
    if (method === 'PAYOS' && !this.available()) throw new ServiceUnavailableException('PayOS chưa được cấu hình.');
    await this.db.transaction(async manager => {
      const repo = manager.getRepository(Order);
      const where = customerId === undefined ? { id } : { id, customerId: customerId ?? -1 };
      const order = await repo.findOne({ where, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
      if (order.deliveryRegion !== 'OUTSIDE' || order.status !== OrderStatus.PENDING || order.paymentStatus === PaymentStatus.PAID) throw new ConflictException('Không thể đổi phương thức thanh toán của đơn này.');
      if (order.paymentMethod === method) return;
      if (order.payosOrderCode) {
        let link = await this.request(`/v2/payment-requests/${encodeURIComponent(order.payosOrderCode)}`);
        if (link.status === 'PENDING' && link.amountPaid != null && Number(link.amountPaid) === 0) {
          link = await this.request(`/v2/payment-requests/${encodeURIComponent(order.payosOrderCode)}/cancel`, { cancellationReason: 'Đổi phương thức thanh toán' });
        }
        if (!['CANCELLED', 'EXPIRED'].includes(link.status) || link.amountPaid == null || Number(link.amountPaid) !== 0) throw new ConflictException('PayOS đang xử lý hoặc đã nhận tiền; cần đối soát trước khi đổi phương thức.');
      }
      order.payosOrderCode = null;
      order.payosLinkId = null;
      order.payosQrCode = null;
      order.payosCheckoutUrl = null;
      order.payosAccountName = null;
      order.payosExpiresAt = null;
      order.paymentMethod = method;
      order.paymentStatus = method === 'PAYOS' ? PaymentStatus.PENDING : PaymentStatus.UNPAID;
      if (order.externalQuoteAcceptedAt) order.externalShippingStatus = method === 'COD' ? 'APPROVED' : 'AWAITING_PAYMENT';
      await repo.save(order);
    });
    return { updated: true };
  }
  private async request(path: string, body?: object) {
    const c = this.credentials;
    if (!this.available()) throw new ServiceUnavailableException('PayOS chưa được cấu hình.');
    let response: Response;
    try {
      response = await fetch(`https://api-merchant.payos.vn${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'x-client-id': c.client, 'x-api-key': c.api }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(12000) });
    } catch { throw new ServiceUnavailableException('Không kết nối được PayOS. Vui lòng thử lại.'); }
    const result = await response.json().catch(() => null) as any;
    if (!response.ok || result?.code !== '00' || !result.data) throw new ServiceUnavailableException('PayOS chưa thể xử lý yêu cầu. Vui lòng thử lại.');
    return result.data;
  }
  async checkout(id: number, customerId: number | null) {
    if (!customerId) throw new NotFoundException('Không tìm thấy đơn hàng.');
    return this.createCheckout(id, customerId);
  }
  private async createCheckout(id: number, customerId?: number) {
    if (!this.available()) throw new ServiceUnavailableException('PayOS chưa được cấu hình.');
    await this.db.transaction(async manager => {
      const repo = manager.getRepository(Order);
      const order = await repo.findOne({ where: customerId === undefined ? { id } : { id, customerId }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
      if (!['PAYOS', 'BANK_TRANSFER'].includes(order.paymentMethod) || order.source !== 'WEB' || order.status === OrderStatus.CANCELLED || order.paymentStatus === PaymentStatus.PAID) throw new ConflictException('Đơn hàng không thể thanh toán qua PayOS.');
      if (order.deliveryRegion === 'OUTSIDE' && order.externalShippingStatus !== 'AWAITING_PAYMENT') throw new ConflictException('Đơn ngoài tỉnh chưa sẵn sàng thanh toán.');
      if (order.paymentMethod === 'BANK_TRANSFER') { order.paymentMethod = 'PAYOS'; await repo.save(order); }
      if (!order.payosOrderCode) {
        order.payosOrderCode = String(randomInt(100000000000, 999999999999));
        if (order.deliveryRegion === 'OUTSIDE') order.payosExpiresAt = new Date(Math.floor(Date.now() / 1000 + 30 * 60) * 1000);
        await repo.save(order);
      }
    });
    return this.db.transaction(async manager => {
      const repo = manager.getRepository(Order);
      const order = await repo.findOne({ where: customerId === undefined ? { id } : { id, customerId }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
      if (order.paymentMethod !== 'PAYOS' || order.status === OrderStatus.CANCELLED || order.paymentStatus === PaymentStatus.PAID) throw new ConflictException('Đơn hàng không thể thanh toán qua PayOS.');
      if (order.deliveryRegion === 'OUTSIDE' && (order.externalShippingStatus !== 'AWAITING_PAYMENT' || !order.payosExpiresAt || order.payosExpiresAt <= new Date())) throw new ConflictException('Yêu cầu thanh toán đã hết hạn hoặc chưa sẵn sàng.');
      if (order.payosCheckoutUrl) {
        const expiresAt = order.payosExpiresAt || new Date(order.updatedAt.getTime() + 15 * 60 * 1000);
        return { checkoutUrl: order.payosCheckoutUrl, qrCode: order.payosQrCode || null, details: paymentDetails(order.payosQrCode), accountName: order.payosAccountName || null, expiresAt: expiresAt.toISOString() };
      }
      const origin = this.credentials.origin.replace(/\/$/, '');
      const returnUrl = `${origin}/account/orders/${order.id}?payos=return`;
      const cancelUrl = `${origin}/account/orders/${order.id}?payos=cancel`;
      const data = { orderCode: Number(order.payosOrderCode), amount: Number(order.total), description: `Thanh toan ${order.code}`, cancelUrl, returnUrl };
      let link: any;
      try { link = await this.request('/v2/payment-requests', { ...data, ...(order.deliveryRegion === 'OUTSIDE' ? { expiredAt: Math.floor(order.payosExpiresAt!.getTime() / 1000) } : {}), signature: signature(data, this.credentials.key) }); }
      catch (error) {
        // The create request may have succeeded even if the response was lost.
        try { const existing = await this.request(`/v2/payment-requests/${order.payosOrderCode}`); link = { ...existing, paymentLinkId: existing.id, checkoutUrl: `https://pay.payos.vn/web/${existing.id}` }; }
        catch { throw error; }
      }
      if (Number(link.orderCode) !== data.orderCode || Number(link.amount) !== data.amount || !/^[a-zA-Z0-9]+$/.test(link.paymentLinkId || '') || !/^https:\/\/pay\.payos\.vn\//.test(link.checkoutUrl || '')) throw new ServiceUnavailableException('Thông tin liên kết PayOS không hợp lệ.');
      order.payosAccountName = typeof link.accountName === 'string' ? link.accountName.slice(0, 255) : null;
      order.payosQrCode = typeof link.qrCode === 'string' && link.qrCode.length <= 4096 ? link.qrCode : null;
      order.payosLinkId = link.paymentLinkId;
      order.payosCheckoutUrl = link.checkoutUrl;
      order.payosExpiresAt = order.deliveryRegion === 'OUTSIDE' ? order.payosExpiresAt! : expirationDate(link.expiredAt, new Date(Date.now() + 15 * 60 * 1000));
      await repo.save(order);
      return { checkoutUrl: order.payosCheckoutUrl, qrCode: order.payosQrCode || null, details: paymentDetails(order.payosQrCode), accountName: order.payosAccountName || null, expiresAt: order.payosExpiresAt.toISOString() };
    });
  }
  async prepareExternalPaymentForStaff(id: number) {
    const payment = await this.createCheckout(id);
    const order = await this.db.getRepository(Order).findOne({ where: { id }, relations: { customer: true } });
    let emailStatus = 'failed';
    if (order && this.email) {
      try { emailStatus = await this.email.sendExternalPaymentInstructions(order, payment.checkoutUrl || undefined); }
      catch (error) { this.logger.error(`Không gửi được email QR PayOS cho đơn ${id}`, error); }
    }
    return { ...payment, emailStatus };
  }

  async counterCheckout(id: number) {
    if (!this.available()) throw new ServiceUnavailableException('PayOS chưa được cấu hình.');
    const prior = await this.db.getRepository(Order).findOne({ where: { id } });
    if (prior?.source === 'COUNTER' && prior.payosOrderCode && prior.payosExpiresAt && prior.payosExpiresAt <= new Date() && prior.paymentStatus !== PaymentStatus.PAID) {
      const previousLink = await this.request(`/v2/payment-requests/${encodeURIComponent(prior.payosOrderCode)}`);
      if (previousLink.status === 'PAID') throw new ConflictException('PayOS đang xác nhận khoản thanh toán vừa đến. Tải lại đơn sau ít phút.');
      if (previousLink.status === 'PENDING') {
        await this.request(`/v2/payment-requests/${encodeURIComponent(prior.payosOrderCode)}/cancel`, { cancellationReason: 'Mã thanh toán đã hết hạn, tạo mã mới' });
      }
    }
    const order = await this.db.transaction(async manager => {
      const repo = manager.getRepository(Order);
      const current = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!current || current.source !== 'COUNTER') throw new NotFoundException('Không tìm thấy đơn tại quầy.');
      if (!['BANK_TRANSFER', 'PAYOS'].includes(current.paymentMethod) || current.status === OrderStatus.CANCELLED || current.paymentStatus === PaymentStatus.PAID) {
        throw new ConflictException('Đơn hàng không thể thanh toán qua PayOS.');
      }
      if (current.payosCheckoutUrl && current.payosExpiresAt && current.payosExpiresAt > new Date()) return current;
      if (!current.payosOrderCode || (current.payosExpiresAt && current.payosExpiresAt <= new Date())) {
        current.payosOrderCode = String(randomInt(100000000000, 999999999999));
      }
      current.payosLinkId = null;
      current.payosAccountName = null;
      current.payosQrCode = null;
      current.payosCheckoutUrl = null;
      current.payosExpiresAt = null;
      current.paymentStatus = PaymentStatus.PENDING;
      return repo.save(current);
    });

    if (order.payosCheckoutUrl && order.payosExpiresAt && order.payosExpiresAt > new Date()) {
      return { checkoutUrl: order.payosCheckoutUrl, qrCode: order.payosQrCode || null, details: paymentDetails(order.payosQrCode || null), accountName: order.payosAccountName || null, expiresAt: order.payosExpiresAt.toISOString() };
    }
    const origin = this.credentials.origin.replace(/\/$/, '');
    const data = {
      orderCode: Number(order.payosOrderCode), amount: Number(order.total), description: `Thanh toan ${order.code}`,
      cancelUrl: `${origin}/admin/orders/${order.id}`, returnUrl: `${origin}/admin/orders/${order.id}`,
    };
    let link: any;
    try { link = await this.request('/v2/payment-requests', { ...data, signature: signature(data, this.credentials.key) }); }
    catch (error) {
      try { const existing = await this.request(`/v2/payment-requests/${order.payosOrderCode}`); link = { ...existing, paymentLinkId: existing.id, checkoutUrl: `https://pay.payos.vn/web/${existing.id}` }; }
      catch { throw error; }
    }
    if (Number(link.orderCode) !== data.orderCode || Number(link.amount) !== data.amount || !/^[a-zA-Z0-9]+$/.test(link.paymentLinkId || '') || !/^https:\/\/pay\.payos\.vn\//.test(link.checkoutUrl || '')) {
      throw new ServiceUnavailableException('Thông tin liên kết PayOS không hợp lệ.');
    }
    order.payosAccountName = typeof link.accountName === 'string' ? link.accountName.slice(0, 255) : null;
    order.payosQrCode = typeof link.qrCode === 'string' && link.qrCode.length <= 4096 ? link.qrCode : null;
    order.payosLinkId = link.paymentLinkId;
    order.payosCheckoutUrl = link.checkoutUrl;
    order.payosExpiresAt = expirationDate(link.expiredAt, new Date(Date.now() + 15 * 60 * 1000));
    await this.db.getRepository(Order).save(order);
    return { checkoutUrl: order.payosCheckoutUrl, qrCode: order.payosQrCode || null, details: paymentDetails(order.payosQrCode), accountName: order.payosAccountName || null, expiresAt: order.payosExpiresAt.toISOString() };
  }

  async driverCheckout(stopId: number, driverId: number | null) {
    if (!driverId) throw new NotFoundException('Tài khoản chưa liên kết với hồ sơ tài xế.');
    if (!this.available()) throw new ServiceUnavailableException('PayOS chưa được cấu hình.');
    const order = await this.db.transaction(async manager => {
      const [row] = await manager.query(
        `SELECT o.id,o.code,o.total,o.payment_method,o.payment_status,o.payos_order_code,o.payos_link_id,o.payos_account_name,o.payos_qr_code,o.payos_checkout_url,o.payos_expires_at
         FROM delivery_stop s JOIN route r ON r.id=s.route_id JOIN orders o ON o.id=s.order_id
         WHERE s.id=? AND r.driver_id=? AND r.status='IN_PROGRESS' AND s.actual_arrival IS NOT NULL AND s.completed_at IS NULL
         FOR UPDATE`,
        [stopId, driverId],
      );
      if (!row) throw new NotFoundException('Không tìm thấy điểm giao đang được phân công cho bạn.');
      if (row.payment_method !== 'COD') throw new ConflictException('Chỉ đơn thu tiền khi nhận mới có thể thanh toán PayOS tại điểm giao.');
      if (row.payment_status === PaymentStatus.PAID) throw new ConflictException('Đơn hàng đã được thanh toán.');
      if (row.payment_status === PaymentStatus.PENDING && row.payos_order_code) {
        return row;
      }
      const code = row.payos_order_code || String(randomInt(100000000000, 999999999999));
      await manager.query(
        "UPDATE orders SET payos_order_code=?,payment_status='PENDING' WHERE id=?",
        [code, row.id],
      );
      return { ...row, payos_order_code: code, payment_status: PaymentStatus.PENDING };
    });

    if (order.payos_checkout_url) {
      const expiresAt = expirationDate(order.payos_expires_at, new Date(Date.now() + 15 * 60 * 1000));
      return { checkoutUrl: order.payos_checkout_url, qrCode: order.payos_qr_code || null, details: paymentDetails(order.payos_qr_code || null), accountName: order.payos_account_name || null, expiresAt: expiresAt.toISOString() };
    }

    const origin = this.credentials.origin.replace(/\/$/, '');
    const data = {
      orderCode: Number(order.payos_order_code),
      amount: Number(order.total),
      description: `Thanh toan ${order.code || `don ${order.id}`}`,
      cancelUrl: `${origin}/driver`,
      returnUrl: `${origin}/driver`,
    };
    let link: any;
    try {
      link = await this.request('/v2/payment-requests', { ...data, signature: signature(data, this.credentials.key) });
    } catch (error) {
      try {
        const existing = await this.request(`/v2/payment-requests/${order.payos_order_code}`);
        link = { ...existing, paymentLinkId: existing.id, checkoutUrl: `https://pay.payos.vn/web/${existing.id}` };
      } catch {
        throw error;
      }
    }
    if (Number(link.orderCode) !== data.orderCode || Number(link.amount) !== data.amount || !/^[a-zA-Z0-9]+$/.test(link.paymentLinkId || '') || !/^https:\/\/pay\.payos\.vn\//.test(link.checkoutUrl || '')) {
      throw new ServiceUnavailableException('Thông tin liên kết PayOS không hợp lệ.');
    }
    const accountName = typeof link.accountName === 'string' ? link.accountName.slice(0, 255) : null;
    const qrCode = typeof link.qrCode === 'string' && link.qrCode.length <= 4096 ? link.qrCode : null;
    const expiresAt = expirationDate(link.expiredAt, new Date(Date.now() + 15 * 60 * 1000));
    await this.db.query(
      'UPDATE orders SET payos_account_name=?,payos_qr_code=?,payos_link_id=?,payos_checkout_url=?,payos_expires_at=? WHERE id=? AND payos_order_code=?',
      [accountName, qrCode, link.paymentLinkId, link.checkoutUrl, expiresAt, order.id, order.payos_order_code],
    );
    return { checkoutUrl: link.checkoutUrl, qrCode, details: paymentDetails(qrCode), accountName, expiresAt: expiresAt.toISOString() };
  }

  async driverCancelCheckout(stopId: number, driverId: number | null) {
    if (!driverId) throw new NotFoundException('Tài khoản chưa liên kết với hồ sơ tài xế.');
    const order = await this.db.transaction(async manager => {
      const [row] = await manager.query(
        `SELECT o.id,o.payment_method,o.payment_status,o.payos_order_code,o.payos_checkout_url
         FROM delivery_stop s JOIN route r ON r.id=s.route_id JOIN orders o ON o.id=s.order_id
         WHERE s.id=? AND r.driver_id=? AND r.status='IN_PROGRESS' AND s.actual_arrival IS NOT NULL AND s.completed_at IS NULL
         FOR UPDATE`,
        [stopId, driverId],
      );
      if (!row) throw new NotFoundException('Không tìm thấy điểm giao đang được phân công cho bạn.');
      if (row.payment_method !== 'COD' || row.payment_status !== PaymentStatus.PENDING || !row.payos_order_code) {
        throw new ConflictException('Không có khoản PayOS nào đang chờ hủy.');
      }
      return row;
    });
    if (order.payos_checkout_url) {
      const result = await this.request(`/v2/payment-requests/${encodeURIComponent(order.payos_order_code)}/cancel`, {
        cancellationReason: 'Khách chọn thanh toán tiền mặt khi nhận hàng',
      });
      if (result.status === 'PAID') throw new ConflictException('PayOS đã nhận thanh toán. Vui lòng chờ cập nhật trạng thái.');
      if (result.status && !['CANCELLED', 'EXPIRED'].includes(result.status)) {
        throw new ConflictException('PayOS chưa xác nhận hủy mã thanh toán.');
      }
    }
    await this.db.transaction(async manager => {
      const [current] = await manager.query(
        `SELECT o.id,o.payment_method,o.payment_status FROM delivery_stop s JOIN route r ON r.id=s.route_id JOIN orders o ON o.id=s.order_id
         WHERE s.id=? AND r.driver_id=? AND r.status='IN_PROGRESS' AND s.completed_at IS NULL FOR UPDATE`,
        [stopId, driverId],
      );
      if (!current || current.payment_method !== 'COD' || current.payment_status !== PaymentStatus.PENDING) {
        throw new ConflictException('Trạng thái thanh toán đã thay đổi. Hãy tải lại điểm giao.');
      }
      await manager.query(
        "UPDATE orders SET payment_status='UNPAID',payos_order_code=NULL,payos_link_id=NULL,payos_account_name=NULL,payos_qr_code=NULL,payos_checkout_url=NULL,payos_expires_at=NULL WHERE id=?",
        [current.id],
      );
    });
    return { cancelled: true };
  }

  async expiredUnpaidOrderIds() {
    const now = new Date();
    const candidates = await this.db.getRepository(Order).createQueryBuilder('order')
      .select(['order.id', 'order.payosOrderCode', 'order.payosExpiresAt'])
      .where('order.payment_method = :method', { method: 'PAYOS' })
      .andWhere('order.delivery_region = :region', { region: 'OUTSIDE' })
      .andWhere('order.payment_status = :paymentStatus', { paymentStatus: PaymentStatus.PENDING })
      .andWhere('order.status IN (:...statuses)', { statuses: [OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.READY, OrderStatus.SCHEDULED] })
      .andWhere('order.payos_order_code IS NOT NULL')
      .andWhere('order.payos_expires_at IS NOT NULL')
      .andWhere('order.payos_expires_at <= :now', { now })
      .orderBy('order.payos_expires_at', 'ASC')
      .take(100)
      .getMany();

    const expired: number[] = [];
    for (const order of candidates) {
      if (!order.payosOrderCode || !order.payosExpiresAt || order.payosExpiresAt > now) continue;
      try {
        let link = await this.request(`/v2/payment-requests/${encodeURIComponent(order.payosOrderCode)}`);
        if (link.status === 'PENDING' && link.amountPaid != null && Number(link.amountPaid) === 0) {
          link = await this.request(`/v2/payment-requests/${encodeURIComponent(order.payosOrderCode)}/cancel`, { cancellationReason: 'Hết thời hạn thanh toán' });
        }
        if (['CANCELLED', 'EXPIRED'].includes(link.status) && link.amountPaid != null && Number(link.amountPaid) === 0) expired.push(order.id);
      } catch {
        // A PayOS/API outage should defer cancellation to the next cron run.
      }
    }
    return expired;
  }
  private async recordPaymentAnomaly(orderId: number, details: string, reference?: string) {
    const ref = String(reference || 'không có mã tham chiếu').slice(0, 70);
    const note = `CẢNH BÁO ĐỐI SOÁT PayOS (${ref}): ${details}`.slice(0, 255);
    await this.db.transaction(async manager => {
      const repo = manager.getRepository(Order);
      const current = await repo.findOne({ where: { id: orderId }, lock: { mode: 'pessimistic_write' } });
      if (!current) return;
      const events = manager.getRepository(OrderHistoryEvent);
      const exists = await events.findOne({ where: { orderId, eventType: OrderHistoryEventType.PAYMENT, note } });
      if (exists) return;
      await events.save({ orderId, eventType: OrderHistoryEventType.PAYMENT, fromValue: current.paymentStatus, toValue: current.paymentStatus, note, actor: 'SYSTEM' });
    });
  }
  async webhook(payload: any) {
    const key = this.credentials.key;
    if (!key || !payload?.data || typeof payload.data !== 'object' || typeof payload.signature !== 'string' || !/^[a-f0-9]{64}$/i.test(payload.signature)) throw new BadRequestException('Webhook không hợp lệ.');
    const expected = Buffer.from(signature(payload.data, key), 'hex');
    if (!timingSafeEqual(expected, Buffer.from(payload.signature, 'hex'))) throw new BadRequestException('Chữ ký webhook không hợp lệ.');
    if (!payload.success || payload.code !== '00' || payload.data.code !== '00') return { received: true };
    const code = String(payload.data.orderCode || '');
    const order = await this.db.getRepository(Order).findOne({ where: { payosOrderCode: code } });
    // PayOS sends a signed sample when a webhook URL is registered.
    if (!order) return { received: true };
    const details = paymentDetails(order.payosQrCode);
    if (!details || Number(payload.data.amount) !== Number(order.total) || payload.data.currency !== 'VND' || String(payload.data.description || '').trim().toUpperCase() !== details.transferContent.trim().toUpperCase()) {
      await this.recordPaymentAnomaly(order.id, `webhook báo ${payload.data.amount ?? 'không rõ'} VND, kỳ vọng ${order.total} VND hoặc nội dung/đơn vị tiền không khớp`, payload.data.reference || payload.data.paymentLinkId);
      return { received: true };
    }
    const link = await this.request(`/v2/payment-requests/${encodeURIComponent(code)}`);
    if (link.status !== 'PAID' || Number(link.amountPaid) !== Number(order.total) || Number(link.amount) !== Number(order.total) || String(link.orderCode) !== code || link.id !== payload.data.paymentLinkId || (order.payosLinkId && link.id !== order.payosLinkId)) {
      if (link.status === 'PAID' || Number(link.amountPaid || 0) > 0) await this.recordPaymentAnomaly(order.id, `PayOS báo trạng thái ${link.status}, đã nhận ${link.amountPaid ?? 'không rõ'} VND; cần kiểm tra trước khi xác nhận`, payload.data.reference || payload.data.paymentLinkId);
      return { received: true };
    }
    const updated = await this.db.transaction(async manager => {
      const repo = manager.getRepository(Order);
      const current = await repo.findOne({ where: { id: order.id }, lock: { mode: 'pessimistic_write' } });
      if (!current || !['PAYOS', 'COD', 'BANK_TRANSFER'].includes(current.paymentMethod)) return false;
      if (current.paymentStatus === PaymentStatus.PAID) {
        return false;
      }
      const previous = current.paymentStatus;
      current.paymentStatus = PaymentStatus.PAID;
      if (current.deliveryRegion === 'OUTSIDE' && current.externalShippingStatus === 'AWAITING_PAYMENT') current.externalShippingStatus = 'APPROVED';
      if (current.paymentMethod === 'COD') current.paymentMethod = 'PAYOS';
      await repo.save(current);
      await manager.getRepository(OrderHistoryEvent).save({ orderId: current.id, eventType: OrderHistoryEventType.PAYMENT, fromValue: previous, toValue: PaymentStatus.PAID, note: current.status === OrderStatus.CANCELLED ? 'PayOS báo đã thanh toán sau khi huỷ; cần xử lý hoàn tiền' : current.paymentMethod === 'PAYOS' && order.paymentMethod === 'COD' ? 'PayOS xác nhận thanh toán tại điểm giao' : 'PayOS xác nhận thanh toán', actor: 'SYSTEM' });
      return current.status !== OrderStatus.CANCELLED;
    });
    if (!updated) {
      await this.recordPaymentAnomaly(order.id, 'Webhook xác nhận đơn đã được đánh dấu thanh toán trước đó; kiểm tra nếu khách báo chuyển khoản lặp', payload.data.reference || payload.data.paymentLinkId);
    }
    if (updated && this.email) {
      try {
        const paidOrder = await this.db.getRepository(Order).findOne({ where: { id: order.id }, relations: { customer: true } });
        if (paidOrder) await this.email.sendPaymentSuccess(paidOrder);
      } catch (error) { this.logger.error(`Không gửi được email thanh toán cho đơn ${order.id}`, error); }
    }
    return { received: true };
  }
}

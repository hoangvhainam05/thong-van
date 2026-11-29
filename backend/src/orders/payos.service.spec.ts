import { createHmac } from 'node:crypto';
import { PayosService } from './payos.service';
import { OrderStatus, PaymentStatus } from '../database/entities';
const key = 'test-checksum';
const sign = (data: Record<string, any>) => createHmac('sha256', key).update(Object.keys(data).sort().map(k => `${k}=${data[k] ?? ''}`).join('&')).digest('hex');
describe('PayosService webhook', () => {
  let order: any, repo: any, history: any, service: PayosService;
  const data = { orderCode: 123456789012, amount: 10000, paymentLinkId: 'abc123', code: '00', currency: 'VND', description: 'TV000007' };
  beforeEach(() => {
    order = { id: 7, payosOrderCode: String(data.orderCode), payosLinkId: 'abc123', payosQrCode: '38220118' + '000697042201041234' + '62120808TV000007', total: '10000', paymentMethod: 'PAYOS', paymentStatus: PaymentStatus.PENDING, status: OrderStatus.PENDING };
    repo = { findOne: jest.fn(async () => order), save: jest.fn(async (x) => x) };
    history = { findOne: jest.fn().mockResolvedValue(null), save: jest.fn() };
    const db: any = { getRepository: jest.fn(() => repo), transaction: jest.fn(async fn => fn({ getRepository: (entity: any) => entity.name === 'Order' ? repo : history })) };
    const values: any = { 'payos.clientId': 'client', 'payos.apiKey': 'api', 'payos.checksumKey': key, 'payos.frontendUrl': 'https://shop.example' };
    service = new PayosService(db, { get: (k: string) => values[k] || '' } as any);
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ code: '00', data: { id: 'abc123', orderCode: data.orderCode, amount: 10000, amountPaid: 10000, status: 'PAID' } }) })) as any;
  });
  it('rejects forged signatures before querying PayOS', async () => {
    await expect(service.webhook({ success: true, code: '00', data, signature: '0'.repeat(64) })).rejects.toThrow();
    expect(global.fetch).not.toHaveBeenCalled();
  });
  it('confirms a fully paid link only once', async () => {
    const payload = { success: true, code: '00', data, signature: sign(data) };
    await service.webhook(payload); await service.webhook(payload);
    expect(order.paymentStatus).toBe(PaymentStatus.PAID);
    expect(history.save).toHaveBeenCalledTimes(2); // payment transition plus duplicate-webhook reconciliation warning
  });
  it('sends the payment email once after the payment is recorded', async () => {
    const email = { sendPaymentSuccess: jest.fn(async () => 'sent') };
    (service as any).email = email;
    const payload = { success: true, code: '00', data, signature: sign(data) };
    await service.webhook(payload); await service.webhook(payload);
    expect(email.sendPaymentSuccess).toHaveBeenCalledTimes(1);
  });
  it('approves an outside-province order only after verified payment', async () => {
    order.deliveryRegion = 'OUTSIDE';
    order.externalShippingStatus = 'AWAITING_PAYMENT';
    await service.webhook({ success: true, code: '00', data, signature: sign(data) });
    expect(order.externalShippingStatus).toBe('APPROVED');
  });
  it('does not change payment method while a payment is processing', async () => {
    order.deliveryRegion = 'OUTSIDE';
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ code: '00', data: { status: 'PROCESSING', amountPaid: 0 } }) })) as any;
    await expect(service.changeExternalPayment(7, 1, 'COD')).rejects.toThrow('đối soát');
    expect(order.paymentMethod).toBe('PAYOS');
  });
  it('cancels an unpaid link before switching to COD', async () => {
    order.deliveryRegion = 'OUTSIDE';
    order.externalQuoteAcceptedAt = new Date();
    global.fetch = jest.fn(async (_url: any, options: any) => ({ ok: true, json: async () => ({ code: '00', data: { status: options.method === 'POST' ? 'CANCELLED' : 'PENDING', amountPaid: 0 } }) })) as any;
    await service.changeExternalPayment(7, 1, 'COD');
    expect(order.paymentMethod).toBe('COD');
    expect(order.payosOrderCode).toBeNull();
    expect(order.externalShippingStatus).toBe('APPROVED');
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
  it('does not confirm a mismatched transfer reference', async () => {
    const wrong = { ...data, description: 'OTHER' };
    await service.webhook({ success: true, code: '00', data: wrong, signature: sign(wrong) });
    expect(order.paymentStatus).toBe(PaymentStatus.PENDING);
    expect(global.fetch).not.toHaveBeenCalled();
  });
  it('does not confirm an incorrect transfer amount', async () => {
    const wrong = { ...data, amount: 11000 };
    await service.webhook({ success: true, code: '00', data: wrong, signature: sign(wrong) });
    expect(order.paymentStatus).toBe(PaymentStatus.PENDING);
  });
  it('does not mark a partially paid link as paid', async () => {
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ code: '00', data: { id: 'abc123', orderCode: data.orderCode, amount: 10000, amountPaid: 5000, status: 'PENDING' } }) })) as any;
    await service.webhook({ success: true, code: '00', data, signature: sign(data) });
    expect(order.paymentStatus).toBe(PaymentStatus.PENDING);
    expect(history.save).toHaveBeenCalledWith(expect.objectContaining({ note: expect.stringContaining('CẢNH BÁO ĐỐI SOÁT PayOS') }));
  });
});

import { DeliveryDelayService } from './delivery-delay.service';

describe('DeliveryDelayService', () => {
  afterEach(() => jest.useRealTimers());
  it('moves overdue unassigned orders to the Vietnam local day without changing their time window', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-28T17:00:00Z'));
    const query = jest.fn().mockResolvedValueOnce([{ id: 1, old_date: '2026-11-28' }]).mockResolvedValue({});
    const db = { transaction: jest.fn(async fn => fn({ query })), query: jest.fn().mockResolvedValue([]) };
    const service = new DeliveryDelayService(db as any, {} as any);
    expect(await service.run()).toEqual({ moved: 1, sent: 0 });
    expect(query.mock.calls[0][1]).toEqual(['2026-11-29']);
    expect(query.mock.calls[0][0]).toContain("status IN ('PENDING','CONFIRMED','READY')");
    expect(query.mock.calls[2][0]).toContain('delivery_date = ?');
    expect(query.mock.calls[2][0]).not.toContain('time_window');
    expect(query.mock.calls[2][1]).toEqual(['2026-11-29', 1]);
  });
  it('records failed email attempts for retry', async () => {
    const order = { id: 1, deliveryDate: '2026-11-29', status: 'READY' };
    const query = jest.fn().mockResolvedValueOnce([{ id: 9, order_id: 1, old_date: '2026-11-28', new_date: '2026-11-29' }]).mockResolvedValueOnce({ affectedRows: 1 }).mockResolvedValueOnce({});
    const db = { transaction: jest.fn().mockResolvedValue(0), query, getRepository: () => ({ findOne: jest.fn().mockResolvedValue(order) }) };
    const email = { send: jest.fn().mockResolvedValue('smtp-not-configured') };
    expect(await new DeliveryDelayService(db as any, email as any).run()).toEqual({ moved: 0, sent: 0 });
    expect(email.send).toHaveBeenCalledWith(order, '2026-11-28');
    expect(query.mock.calls[2][0]).toContain('claimed_at=NULL, last_error=?');
  });
  it('does not send a stale notice after another reschedule', async () => {
    const query = jest.fn().mockResolvedValueOnce([{ id: 9, order_id: 1, old_date: '2026-11-28', new_date: '2026-11-29' }]).mockResolvedValueOnce({ affectedRows: 1 }).mockResolvedValueOnce({});
    const db = { transaction: jest.fn().mockResolvedValue(0), query, getRepository: () => ({ findOne: jest.fn().mockResolvedValue({ deliveryDate: '2026-11-30', status: 'READY' }) }) };
    const email = { send: jest.fn() };
    await new DeliveryDelayService(db as any, email as any).run();
    expect(email.send).not.toHaveBeenCalled();
    expect(query.mock.calls[2][0]).toContain('Thông báo đã hết hiệu lực');
  });
});

import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Order } from '../database/entities';
import { OrderConfirmationEmailService } from './order-confirmation-email.service';

@Injectable()
export class DeliveryDelayService {
  private readonly logger = new Logger(DeliveryDelayService.name);
  constructor(private readonly db: DataSource, private readonly email: OrderConfirmationEmailService) {}

  async run() {
    const today = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const moved = await this.db.transaction(async manager => {
      const rows: Array<{ id: number; old_date: string }> = await manager.query(
        `SELECT id, DATE_FORMAT(delivery_date, '%Y-%m-%d') old_date FROM orders
         WHERE delivery_date < ? AND status IN ('PENDING','CONFIRMED','READY') ORDER BY id FOR UPDATE`, [today]);
      for (const row of rows) {
        await manager.query('INSERT IGNORE INTO delivery_delay_notification (order_id, old_date, new_date) VALUES (?, ?, ?)', [row.id, row.old_date, today]);
        await manager.query('UPDATE orders SET delivery_date = ?, estimated_arrival_at = NULL WHERE id = ?', [today, row.id]);
        await manager.query("INSERT INTO order_history (order_id, event_type, from_value, to_value, note, actor) VALUES (?, 'STATUS', NULL, NULL, ?, 'SYSTEM')", [row.id, `Chưa xếp tuyến: chuyển ngày giao từ ${row.old_date} sang ${today}, giữ nguyên khung giờ.`]);
      }
      return rows.length;
    });
    const pending: Array<{ id: number; order_id: number; old_date: string; new_date: string }> = await this.db.query(
      `SELECT id, order_id, DATE_FORMAT(old_date, '%Y-%m-%d') old_date, DATE_FORMAT(new_date, '%Y-%m-%d') new_date
       FROM delivery_delay_notification WHERE sent_at IS NULL AND (claimed_at IS NULL OR claimed_at < UTC_TIMESTAMP() - INTERVAL 15 MINUTE) ORDER BY id LIMIT 100`);
    let sent = 0;
    for (const notification of pending) {
      const claim = await this.db.query(`UPDATE delivery_delay_notification SET claimed_at=UTC_TIMESTAMP(), attempts=attempts+1
        WHERE id=? AND sent_at IS NULL AND (claimed_at IS NULL OR claimed_at < UTC_TIMESTAMP() - INTERVAL 15 MINUTE)`, [notification.id]);
      if (!claim.affectedRows) continue;
      try {
        const order = await this.db.getRepository(Order).findOne({ where: { id: notification.order_id }, relations: { customer: true, items: { product: true } } });
        if (!order) throw new Error('Không tìm thấy đơn hàng');
        if (order.deliveryDate !== notification.new_date || ['CANCELLED', 'DELIVERED'].includes(order.status)) {
          await this.db.query("UPDATE delivery_delay_notification SET sent_at=UTC_TIMESTAMP(), last_error='Thông báo đã hết hiệu lực', claimed_at=NULL WHERE id=?", [notification.id]);
          continue;
        }
        const result = await this.email.send(order, notification.old_date);
        if (result !== 'sent') throw new Error(result);
        await this.db.query('UPDATE delivery_delay_notification SET sent_at=UTC_TIMESTAMP(), claimed_at=NULL, last_error=NULL WHERE id=?', [notification.id]);
        sent++;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Không gửi được thông báo ${notification.id}: ${message}`);
        await this.db.query('UPDATE delivery_delay_notification SET claimed_at=NULL, last_error=? WHERE id=?', [message.slice(0, 255), notification.id]);
      }
    }
    return { moved, sent };
  }
}

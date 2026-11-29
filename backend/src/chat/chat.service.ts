import { BadRequestException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { IncomingMessage, Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { AuthService, Principal } from '../auth/auth.service';

type ChatMessage = { id: number; customerId: number; senderId: number; senderRole: string; senderName: string; body: string; sentAt: string; editedAt?: string | null; attachmentUrl?: string | null };
type ChatClient = { socket: WebSocket; user: Principal; customerId: number | null; ordersSubscribed: boolean };
type ChatImage = { buffer: Buffer; size: number; mimetype: string };
const STAFF = new Set(['ADMIN', 'MANAGER', 'SALES']);

@Injectable()
export class ChatService {
  private readonly sockets = new Set<ChatClient>();
  private orderHistoryCursor: number | null = null;
  private orderPollTimer?: ReturnType<typeof setInterval>;
  constructor(@InjectDataSource() private readonly db: DataSource, private readonly auth: AuthService, private readonly config: ConfigService) {}

  private requireStaff(user: Principal) {
    if (!STAFF.has(user.role)) throw new ForbiddenException('Chỉ nhân viên hỗ trợ mới được xem danh sách khách hàng');
  }

  async listThreads(user: Principal) {
    this.requireStaff(user);
    return this.db.query(`SELECT c.id customerId,c.name customerName,c.phone,
      m.body lastMessage,m.sender_name lastSender,m.sender_role lastSenderRole,m.sent_at lastSentAt,
      EXISTS(SELECT 1 FROM support_chat_message incoming
        WHERE incoming.customer_id=c.id AND incoming.sender_role='CUSTOMER' AND incoming.deleted_at IS NULL
          AND incoming.id>GREATEST(COALESCE(r.last_read_message_id,0),COALESCE(r.hidden_before_message_id,0))) unread
      FROM (SELECT m.customer_id,MAX(m.id) last_id FROM support_chat_message m
        LEFT JOIN support_chat_read_state hidden ON hidden.user_id=? AND hidden.customer_id=m.customer_id
        WHERE m.deleted_at IS NULL AND m.id>COALESCE(hidden.hidden_before_message_id,0)
        GROUP BY m.customer_id) latest
      JOIN customer c ON c.id=latest.customer_id JOIN support_chat_message m ON m.id=latest.last_id
      LEFT JOIN support_chat_read_state r ON r.user_id=? AND r.customer_id=c.id ORDER BY m.id DESC`, [user.id,user.id]);
  }

  private async authorizedCustomerId(user: Principal, rawCustomerId?: number) {
    let customerId = rawCustomerId;
    if (user.role === 'CUSTOMER') {
      if (!user.customerId) throw new ForbiddenException('Tài khoản chưa được liên kết hồ sơ khách hàng');
      customerId = user.customerId;
      if (rawCustomerId && rawCustomerId !== customerId) throw new ForbiddenException('Không thể truy cập cuộc trò chuyện của khách hàng khác');
    } else {
      this.requireStaff(user);
      if (!customerId || !Number.isInteger(customerId)) throw new BadRequestException('Cần chọn khách hàng');
    }
    const [customer] = await this.db.query('SELECT id FROM customer WHERE id=?', [customerId]);
    if (!customer) throw new NotFoundException('Không tìm thấy khách hàng');
    return Number(customerId);
  }

  async messages(user: Principal, rawCustomerId?: number) {
    const customerId = await this.authorizedCustomerId(user, rawCustomerId);
    const [readState] = await this.db.query('SELECT hidden_before_message_id hiddenBefore FROM support_chat_read_state WHERE user_id=? AND customer_id=?', [user.id,customerId]);
    const hiddenBefore = Number(readState?.hiddenBefore || 0);
    const rows = await this.db.query(`SELECT id,customer_id customerId,sender_id senderId,sender_role senderRole,
      sender_name senderName,body,sent_at sentAt,edited_at editedAt,attachment_url attachmentUrl FROM support_chat_message
      WHERE customer_id=? AND id>? AND deleted_at IS NULL ORDER BY id ASC LIMIT 500`, [customerId,hiddenBefore]);
    if (rows.length) await this.markRead(user, customerId, Number(rows[rows.length - 1].id));
    return rows;
  }

  async unread(user: Principal) {
    if (user.role === 'CUSTOMER') {
      if (!user.customerId) throw new ForbiddenException('Tài khoản chưa được liên kết hồ sơ khách hàng');
      const [row] = await this.db.query(`SELECT COUNT(*) count FROM support_chat_message m
        LEFT JOIN support_chat_read_state r ON r.user_id=? AND r.customer_id=m.customer_id
        WHERE m.customer_id=? AND m.sender_role<>'CUSTOMER' AND m.deleted_at IS NULL
          AND m.id>GREATEST(COALESCE(r.last_read_message_id,0),COALESCE(r.hidden_before_message_id,0))`, [user.id,user.customerId]);
      return { count: Number(row?.count || 0) };
    }
    this.requireStaff(user);
    const [row] = await this.db.query(`SELECT COUNT(*) count FROM (
        SELECT m.customer_id FROM support_chat_message m
        LEFT JOIN support_chat_read_state r ON r.user_id=? AND r.customer_id=m.customer_id
        WHERE m.sender_role='CUSTOMER' AND m.deleted_at IS NULL
          AND m.id>GREATEST(COALESCE(r.last_read_message_id,0),COALESCE(r.hidden_before_message_id,0))
        GROUP BY m.customer_id) unread_threads`, [user.id]);
    return { count: Number(row?.count || 0) };
  }

  async markConversationRead(user: Principal, rawCustomerId?: number) {
    const customerId = await this.authorizedCustomerId(user, rawCustomerId);
    const [row] = await this.db.query('SELECT MAX(id) lastId FROM support_chat_message WHERE customer_id=? AND deleted_at IS NULL', [customerId]);
    if (row?.lastId) await this.markRead(user, customerId, Number(row.lastId));
    return { ok: true };
  }

  async clearConversation(user: Principal, rawCustomerId?: number) {
    const customerId = await this.authorizedCustomerId(user, rawCustomerId);
    const [row] = await this.db.query('SELECT MAX(id) lastId FROM support_chat_message WHERE customer_id=?', [customerId]);
    const hiddenBefore = Number(row?.lastId || 0);
    await this.db.query(`INSERT INTO support_chat_read_state(user_id,customer_id,last_read_message_id,hidden_before_message_id)
      VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE
      last_read_message_id=GREATEST(last_read_message_id,VALUES(last_read_message_id)),
      hidden_before_message_id=GREATEST(hidden_before_message_id,VALUES(hidden_before_message_id)),updated_at=CURRENT_TIMESTAMP(6)`,
    [user.id,customerId,hiddenBefore,hiddenBefore]);
    return { ok: true, hiddenBeforeMessageId: hiddenBefore };
  }

  private async markRead(user: Principal, customerId: number, messageId: number) {
    await this.db.query(`INSERT INTO support_chat_read_state(user_id,customer_id,last_read_message_id) VALUES(?,?,?)
      ON DUPLICATE KEY UPDATE last_read_message_id=GREATEST(last_read_message_id,VALUES(last_read_message_id)),updated_at=CURRENT_TIMESTAMP(6)`, [user.id,customerId,messageId]);
  }

  async send(user: Principal, input: { body?: string; customerId?: number }) {
    const body = (input.body || '').trim();
    if (!body || body.length > 4000) throw new BadRequestException('Tin nhắn phải có từ 1 đến 4.000 ký tự');
    const customerId = await this.authorizedCustomerId(user, input.customerId);
    const result = await this.db.query('INSERT INTO support_chat_message(customer_id,sender_id,sender_role,sender_name,body) VALUES(?,?,?,?,?)', [customerId,user.id,user.role,user.name,body]);
    const [saved] = await this.db.query(`SELECT id,customer_id customerId,sender_id senderId,sender_role senderRole,sender_name senderName,
      body,sent_at sentAt,edited_at editedAt,attachment_url attachmentUrl FROM support_chat_message WHERE id=?`, [result.insertId]);
    await this.markRead(user, customerId, Number(saved.id));
    this.broadcast(customerId, { type: 'message', message: saved });
    return saved as ChatMessage;
  }

  async sendImage(user: Principal, input: { body?: string; customerId?: number }, file?: ChatImage) {
    const body = (input.body || '').trim();
    if (body.length > 4000) throw new BadRequestException('Tin nhắn tối đa 4.000 ký tự');
    if (!file || !file.size || file.size > 5 * 1024 * 1024) throw new BadRequestException('Ảnh phải nhỏ hơn hoặc bằng 5 MB');
    const bytes = file.buffer;
    const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const webp = bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    if (!((jpeg && file.mimetype === 'image/jpeg') || (png && file.mimetype === 'image/png') || (webp && file.mimetype === 'image/webp'))) {
      throw new BadRequestException('Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP');
    }
    const customerId = await this.authorizedCustomerId(user, input.customerId);
    const cloud = this.config.get<string>('cloudinary.cloudName', '');
    const key = this.config.get<string>('cloudinary.apiKey', '');
    const secret = this.config.get<string>('cloudinary.apiSecret', '');
    if (!cloud || !key || !secret) throw new ServiceUnavailableException('Chưa cấu hình Cloudinary để gửi ảnh');
    const publicId = `thong-van/chat/${customerId}/${randomUUID()}`;
    const timestamp = String(Math.floor(Date.now() / 1000));
    const params = { public_id: publicId, timestamp };
    const signature = createHash('sha1').update(Object.entries(params).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('&') + secret).digest('hex');
    const form = new FormData();
    form.append('public_id', publicId);
    form.append('timestamp', timestamp);
    form.append('api_key', key);
    form.append('signature', signature);
    form.append('file', new Blob([new Uint8Array(bytes)], { type: file.mimetype }), 'chat-image');
    let response: Response;
    try {
      response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(30000) });
    } catch {
      throw new ServiceUnavailableException('Không tải được ảnh lên máy chủ lưu trữ');
    }
    const uploaded = await response.json().catch(() => null) as { public_id?: string; secure_url?: string; format?: string } | null;
    if (!response.ok || uploaded?.public_id !== publicId || !uploaded.secure_url || !['jpg', 'png', 'webp'].includes(uploaded.format || '')) {
      throw new ServiceUnavailableException('Không xác nhận được ảnh tải lên');
    }
    const result = await this.db.query('INSERT INTO support_chat_message(customer_id,sender_id,sender_role,sender_name,body,attachment_url) VALUES(?,?,?,?,?,?)', [customerId, user.id, user.role, user.name, body, uploaded.secure_url]);
    const [saved] = await this.db.query(`SELECT id,customer_id customerId,sender_id senderId,sender_role senderRole,sender_name senderName,
      body,sent_at sentAt,edited_at editedAt,attachment_url attachmentUrl FROM support_chat_message WHERE id=?`, [result.insertId]);
    await this.markRead(user, customerId, Number(saved.id));
    this.broadcast(customerId, { type: 'message', message: saved });
    return saved as ChatMessage;
  }

  private async ownedMessage(user: Principal, messageId: number) {
    const [message] = await this.db.query('SELECT id,customer_id customerId,sender_id senderId FROM support_chat_message WHERE id=? AND deleted_at IS NULL', [messageId]);
    if (!message) throw new NotFoundException('Tin nhắn không còn tồn tại');
    await this.authorizedCustomerId(user, Number(message.customerId));
    if (Number(message.senderId) !== user.id) throw new ForbiddenException('Chỉ người gửi mới được sửa hoặc xóa tin nhắn này');
    return message;
  }

  async editMessage(user: Principal, messageId: number, rawBody?: string) {
    const body = (rawBody || '').trim();
    if (!body || body.length > 4000) throw new BadRequestException('Tin nhắn phải có từ 1 đến 4.000 ký tự');
    const message = await this.ownedMessage(user, messageId);
    await this.db.query('UPDATE support_chat_message SET body=?,edited_at=CURRENT_TIMESTAMP(6) WHERE id=?', [body,messageId]);
    const [saved] = await this.db.query(`SELECT id,customer_id customerId,sender_id senderId,sender_role senderRole,sender_name senderName,
      body,sent_at sentAt,edited_at editedAt,attachment_url attachmentUrl FROM support_chat_message WHERE id=?`, [messageId]);
    this.broadcast(Number(message.customerId), { type: 'message_updated', message: saved });
    return saved as ChatMessage;
  }

  async deleteMessage(user: Principal, messageId: number) {
    const message = await this.ownedMessage(user, messageId);
    await this.db.query('UPDATE support_chat_message SET deleted_at=CURRENT_TIMESTAMP(6),deleted_by=? WHERE id=?', [user.id,messageId]);
    const event = { type: 'message_deleted', id: String(messageId), customerId: Number(message.customerId) };
    this.broadcast(Number(message.customerId), event);
    return { ok: true, id: messageId };
  }

  attach(server: Server) {
    const wss = new WebSocketServer({ noServer: true, handleProtocols: (protocols) => protocols.has('thongvan-chat') ? 'thongvan-chat' : false });
    server.on('upgrade', (request: IncomingMessage, socket, head) => {
      const url = new URL(request.url || '/', 'http://localhost');
      if (url.pathname !== '/api/chat/socket') return;
      const protocol = request.headers['sec-websocket-protocol'] || '';
      const token = protocol.split(',').map((part) => part.trim()).find((part) => part.startsWith('bearer.'))?.slice(7) || '';
      void this.auth.authenticate(token).then((user) => {
        if (user.role !== 'CUSTOMER' && !STAFF.has(user.role)) throw new ForbiddenException();
        wss.handleUpgrade(request, socket, head, (ws) => {
          const client = { socket: ws, user, customerId: user.role === 'CUSTOMER' ? user.customerId : null, ordersSubscribed: false };
          this.sockets.add(client);
          ws.on('message', (raw) => void this.onSocketMessage(client, raw.toString()));
          ws.on('close', () => { this.sockets.delete(client); this.stopOrderPollingIfUnused(); });
          ws.on('error', () => { this.sockets.delete(client); this.stopOrderPollingIfUnused(); });
          ws.send(JSON.stringify({ type: 'ready' }));
        });
      }).catch(() => { socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n'); socket.destroy(); });
    });
  }

  private async onSocketMessage(client: ChatClient, raw: string) {
    try {
      if (raw.length > 5000) return;
      const event = JSON.parse(raw) as { type?: string; customerId?: number; body?: string };
      if (event.type === 'subscribe_orders' && client.user.permissions.includes('order.view_all')) {
        client.ordersSubscribed = true;
        this.startOrderPolling();
        client.socket.send(JSON.stringify({ type: 'orders_subscribed' }));
      } else if (event.type === 'subscribe_orders') {
        throw new ForbiddenException('Tài khoản không có quyền xem đơn hàng.');
      } else if (event.type === 'subscribe' && STAFF.has(client.user.role) && Number.isInteger(event.customerId) && event.customerId! > 0) {
        client.customerId = event.customerId!;
        client.socket.send(JSON.stringify({ type: 'subscribed', customerId: client.customerId }));
      } else if (event.type === 'send') {
        const message = await this.send(client.user, { customerId: client.customerId || event.customerId, body: event.body });
        client.customerId = message.customerId;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không gửi được tin nhắn';
      if (client.socket.readyState === WebSocket.OPEN) client.socket.send(JSON.stringify({ type: 'error', message }));
    }
  }

  private broadcast(customerId: number, event: unknown) {
    const payload = JSON.stringify(event);
    for (const client of this.sockets) if (client.customerId === customerId && client.socket.readyState === WebSocket.OPEN) client.socket.send(payload);
  }

  broadcastOrdersChanged(orderId?: number) {
    const payload = JSON.stringify({ type: 'orders_changed', ...(orderId ? { orderId } : {}) });
    for (const client of this.sockets) {
      if (client.ordersSubscribed && client.user.permissions.includes('order.view_all') && client.socket.readyState === WebSocket.OPEN) client.socket.send(payload);
    }
    void this.refreshOrderHistoryCursor();
  }

  private startOrderPolling() {
    if (this.orderPollTimer) return;
    void this.refreshOrderHistoryCursor();
    this.orderPollTimer = setInterval(() => {
      void this.db.query('SELECT COALESCE(MAX(id),0) latest FROM order_history').then((rows: Array<{ latest: number | string }>) => {
        const latest = Number(rows[0]?.latest || 0);
        if (this.orderHistoryCursor !== null && latest > this.orderHistoryCursor) {
          this.orderHistoryCursor = latest;
          this.broadcastOrdersChanged();
        } else if (this.orderHistoryCursor === null) {
          this.orderHistoryCursor = latest;
        }
      }).catch(() => {});
    }, 5000);
    this.orderPollTimer.unref?.();
  }

  private async refreshOrderHistoryCursor() {
    try {
      const rows: Array<{ latest: number | string }> = await this.db.query('SELECT COALESCE(MAX(id),0) latest FROM order_history');
      this.orderHistoryCursor = Number(rows[0]?.latest || 0);
    } catch {}
  }

  private stopOrderPollingIfUnused() {
    if ([...this.sockets].some(client => client.ordersSubscribed)) return;
    if (this.orderPollTimer) clearInterval(this.orderPollTimer);
    this.orderPollTimer = undefined;
    this.orderHistoryCursor = null;
  }
}

import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsRelations, Repository } from 'typeorm';
import { DeliveryProofService } from '../routes/delivery-proof.service';
import { addCalendarMonths } from '../maintenance/maintenance.service';
import { DeliveryStop, Order, OrderHistoryEventType, OrderStatus, PaymentStatus, RouteStatus } from '../database/entities';

const STEPS: Array<[OrderStatus, string]> = [
  [OrderStatus.PENDING, 'Đã đặt hàng'],
  [OrderStatus.CONFIRMED, 'Đã xác nhận'],
  [OrderStatus.READY, 'Đã chuẩn bị hàng'],
  [OrderStatus.SCHEDULED, 'Đã xếp lịch giao'],
  [OrderStatus.OUT_FOR_DELIVERY, 'Đang giao'],
  [OrderStatus.DELIVERED, 'Đã giao'],
];
const LABEL: Record<string, string> = {
  ...Object.fromEntries(STEPS),
  [OrderStatus.FAILED]: 'Giao không thành công',
  [OrderStatus.CANCELLED]: 'Đã huỷ',
};
const DONE = new Set([OrderStatus.DELIVERED, OrderStatus.FAILED]);
const RELATIONS: FindOptionsRelations<Order> = {
  customer: true,
  items: { product: true },
  stops: { route: { stops: { order: { items: { product: true } } } } },
  history: true,
};

@Injectable()
export class TrackingService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly config: ConfigService,
    private readonly proof: DeliveryProofService,
  ) {}

  private async publicOrder(code: string, phone: string) {
    const order = await this.orders.findOne({ where: { code: code.trim().toUpperCase() }, relations: RELATIONS });
    if (!order || !phone || order.customer.phone !== phone.trim()) throw new NotFoundException('Không tìm thấy đơn hàng');
    return order;
  }

  private async accountOrder(id: number, customerId: number | null) {
    if (!customerId) throw new NotFoundException('Không tìm thấy đơn hàng');
    const order = await this.orders.findOne({ where: { id, customerId }, relations: RELATIONS });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
    return order;
  }

  async track(code: string, phone: string) { return this.project(await this.publicOrder(code, phone)); }
  async accountTrack(id: number, customerId: number | null) { return this.project(await this.accountOrder(id, customerId)); }
  async accountOrders(customerId: number | null) {
    if (!customerId) throw new ForbiddenException('Tài khoản chưa liên kết với khách hàng');
    // Select only fields used by the order list. Loading TypeORM entities here
    // selects every mapped order/product/item column, so this endpoint can fail
    // when a deployment's database is still missing a newer, unrelated column.
    const rows = await this.orders.query(
      `SELECT o.id AS order_id, o.code, o.status, o.total,
              o.delivery_date, o.time_window_start, o.time_window_end,
              p.name AS product_name, oi.quantity AS item_quantity
       FROM orders o
       LEFT JOIN order_item oi ON oi.order_id = o.id
       LEFT JOIN product p ON p.id = oi.product_id
       WHERE o.customer_id = ?
       ORDER BY o.id DESC, oi.id ASC`,
      [customerId],
    ) as Array<{
      order_id: number;
      code: string | null;
      status: OrderStatus;
      total: string | number;
      delivery_date: string;
      time_window_start: string;
      time_window_end: string;
      product_name: string | null;
      item_quantity: number | null;
    }>;

    const byId = new Map<number, {
      id: number;
      code: string | null;
      status: OrderStatus;
      total: number;
      delivery_date: string;
      time_window: string;
      items: Array<{ name: string; quantity: number }>;
    }>();
    for (const row of rows) {
      let order = byId.get(row.order_id);
      if (!order) {
        order = {
          id: row.order_id,
          code: row.code,
          status: row.status,
          total: Number(row.total),
          delivery_date: row.delivery_date,
          time_window: `${shortTime(row.time_window_start)}–${shortTime(row.time_window_end)}`,
          items: [],
        };
        byId.set(order.id, order);
      }
      if (row.product_name !== null && row.item_quantity !== null) {
        order.items.push({ name: row.product_name, quantity: row.item_quantity });
      }
    }
    return [...byId.values()];
  }
  async publicProof(code: string, phone: string) { return this.proofFor(await this.publicOrder(code, phone)); }
  async accountProof(id: number, customerId: number | null) { return this.proofFor(await this.accountOrder(id, customerId)); }
  private async proofFor(order: Order) {
    const latest = [...(order.stops || [])].sort((a,b) => b.id-a.id)[0];
    if (order.status !== OrderStatus.DELIVERED || latest?.result !== 'DELIVERED' || !latest.proofUploadedAt) throw new NotFoundException('Chưa có ảnh bàn giao');
    return this.proof.customerDownloadUrl(latest.id);
  }
  private project(order: Order) {
    const stop = [...(order.stops || [])].sort((a, b) => b.id - a.id)[0];
    const delivered = order.status === OrderStatus.DELIVERED && stop?.result === 'DELIVERED' && stop.completedAt
      ? `${stop.completedAt.getFullYear()}-${String(stop.completedAt.getMonth()+1).padStart(2,'0')}-${String(stop.completedAt.getDate()).padStart(2,'0')}` : null;
    const terminal = order.status === OrderStatus.FAILED || order.status === OrderStatus.CANCELLED;
    const orderIndex = terminal
      ? Math.max(-1, ...(order.history || []).filter(event => event.eventType === OrderHistoryEventType.STATUS).map(event => STEPS.findIndex(([status]) => status === event.toValue)))
      : STEPS.findIndex(([status]) => status === order.status);
    const timeline = STEPS.map(([status, label], index) => ({
      status,
      label,
      state: orderIndex < 0 ? 'todo' : index < orderIndex || (terminal && index === orderIndex) ? 'done' : index === orderIndex ? 'current' : 'todo',
    }));
    if (order.status === OrderStatus.FAILED || order.status === OrderStatus.CANCELLED) timeline.push({ status: order.status, label: LABEL[order.status], state: 'current' });
    const output: Record<string, unknown> = {
      code: order.code,
      status: order.status,
      status_label: LABEL[order.status],
      timeline,
      delivery_date: order.deliveryDate,
      delivery_region: order.deliveryRegion || 'LOCAL',
      external_shipping_status: order.externalShippingStatus ?? null,
      external_carrier: order.externalCarrier ?? null,
      external_tracking_code: order.externalTrackingCode ?? null,
      external_delivery_estimate: order.externalDeliveryEstimate ?? null,
      external_staff_note: order.externalStaffNote ?? null,
      external_quote_version: order.externalQuoteVersion ?? 0,
      time_window: `${shortTime(order.timeWindowStart)}–${shortTime(order.timeWindowEnd)}`,
      delivery_type: order.deliveryType || 'STANDARD',
      payment_method: order.paymentMethod,
      payment_status: order.paymentStatus || PaymentStatus.UNPAID,
      payment_instructions: this.paymentInstructions(order),
      items: (order.items || []).map(item => ({ product_id: item.productId, name: item.product.name, quantity: item.quantity, unit_price: Number(item.unitPrice), warranty_months: item.warrantyMonthsSnapshot ?? null, warranty_start: delivered, warranty_end_exclusive: delivered && item.warrantyMonthsSnapshot ? addCalendarMonths(delivered,item.warrantyMonthsSnapshot) : null })),
      warranty_contact: this.config.get<string>('warranty.contact', '').trim() || null,
      total: Number(order.total),
      subtotal: Number(order.subtotal),
      shipping_fee: Number(order.shippingFee),
      address: order.address,
      recipient_name: order.recipientName || order.customer.name,
      recipient_phone: order.recipientPhone || order.customer.phone,
      is_gift: order.isGift,
      lat: order.lat == null ? null : Number(order.lat),
      lng: order.lng == null ? null : Number(order.lng),
      note: order.note || '',
      history: (order.history || []).filter(event => [OrderHistoryEventType.STATUS, OrderHistoryEventType.INFO_REQUEST].includes(event.eventType))
        .sort((a,b) => a.id-b.id).map(event => ({ id: event.id, type: event.eventType, status: event.toValue, label: event.eventType === OrderHistoryEventType.INFO_REQUEST ? 'Cần bổ sung thông tin' : LABEL[event.toValue || ''] || 'Cập nhật đơn hàng', note: event.eventType === OrderHistoryEventType.INFO_REQUEST || ['FAILED','CANCELLED'].includes(event.toValue || '') ? event.note : null, at: event.createdAt })),
      proof_available: false,
      requested_info: (order.history || [])
        .filter((event) => event.eventType === OrderHistoryEventType.INFO_REQUEST)
        .map((event) => ({ message: event.note, at: event.createdAt })),
      message: LABEL[order.status],
      position: null,
      total_stops: null,
      stops_before: null,
      route_locked: false,
      eta_start: null,
      eta_end: null,
      route_points: [],
      distance_remaining_km: null,
      vehicle_position_label: null,
    };

    output.proof_available = order.status === OrderStatus.DELIVERED && stop?.result === 'DELIVERED' && !!stop.proofUploadedAt;
    if (!stop || DONE.has(order.status) || [OrderStatus.CANCELLED, OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.READY].includes(order.status)) {
      if (order.status === OrderStatus.DELIVERED) output.message = 'Đơn hàng đã được giao. Cảm ơn bạn!';
      else if (order.status === OrderStatus.FAILED && stop?.resultNote) output.message = `Giao không thành công: ${stop.resultNote}`;
      else if (order.status === OrderStatus.PENDING) output.message = 'Cửa hàng đã nhận đơn và sẽ liên hệ xác nhận.';
      else if (order.status === OrderStatus.CONFIRMED) output.message = 'Đơn đã được xác nhận và đang chuẩn bị hàng.';
      else if (order.status === OrderStatus.READY) output.message = 'Hàng đã sẵn sàng và chờ xếp lịch giao.';
      return output;
    }

    const route = stop.route;
    const orderedStops = [...route.stops].sort((a, b) => a.sequence - b.sequence);
    const remaining = orderedStops.filter((item) => !item.completedAt);
    const before = remaining.filter((item) => item.sequence < stop.sequence);
    const progress = routeProgress(order.id, orderedStops, route.routingMatrix, order.status === OrderStatus.OUT_FOR_DELIVERY);
    output.route_points = progress.points;
    output.distance_remaining_km = progress.distanceRemainingKm;
    output.vehicle_position_label = progress.vehiclePositionLabel;
    let etaStart = stop.etaStart;
    let etaEnd = stop.etaEnd;
    // Chỉ dùng tiến độ các điểm trước đơn này; không trả thông tin của các đơn đó.
    const observed = route.stops.filter(item => item.sequence < stop.sequence && item.actualArrival !== null);
    if (route.status === RouteStatus.IN_PROGRESS && observed.length) {
      const last = observed.reduce((current, item) => item.sequence > current.sequence ? item : current);
      const arrivalLag = last.actualArrival!.getTime() - last.plannedArrival.getTime();
      const serviceMinutes = 10 + (last.order.items || []).reduce((sum, item) => sum + item.product.installMinutes * item.quantity, 0);
      const completionLag = (last.completedAt?.getTime() ?? Date.now()) - (last.plannedArrival.getTime() + serviceMinutes * 60_000);
      const lag = Math.max(0, arrivalLag, completionLag);
      etaStart = new Date(etaStart.getTime() + lag);
      etaEnd = new Date(etaEnd.getTime() + lag);
    }

    output.position = before.length + 1;
    output.total_stops = remaining.length;
    output.stops_before = before.length;
    output.route_locked = route.status !== RouteStatus.DRAFT;
    output.eta_start = etaStart;
    output.eta_end = etaEnd;
    const window = `${formatDateTime(etaStart)}–${formatDateTime(etaEnd)}`;
    if (route.status === RouteStatus.DRAFT) {
      output.message = `Dự kiến giao trong khoảng ${window} (lịch có thể còn điều chỉnh).`;
    } else if (route.status === RouteStatus.LOCKED) {
      output.message = `Bạn là điểm giao thứ ${output.position} trong tuyến. Dự kiến ${window}.`;
    } else if (stop.actualArrival) {
      output.message = 'Tài xế đã đến điểm giao của bạn.';
    } else if (!before.length) {
      output.message = `Tài xế đang trên đường tới chỗ bạn. Dự kiến ${window}.`;
    } else {
      output.message = `Còn ${before.length} điểm giao trước bạn. Dự kiến ${window}.`;
    }
    if (etaEnd.getTime() < Date.now() && route.status === RouteStatus.IN_PROGRESS) {
      output.message = `${output.message} Tuyến đang chậm hơn dự kiến, xin lỗi vì sự bất tiện.`;
    }
    return output;
  }

  private paymentInstructions(order: Order) {
    if (order.paymentMethod !== 'BANK_TRANSFER' || order.paymentStatus === PaymentStatus.PAID) return null;
    const bankName = this.config.get<string>('payment.bankName', '').trim();
    const accountName = this.config.get<string>('payment.accountName', '').trim();
    const accountNumber = this.config.get<string>('payment.accountNumber', '').trim();
    const prefix = this.config.get<string>('payment.transferContentPrefix', 'THONGVAN').trim() || 'THONGVAN';
    return {
      configured: Boolean(bankName && accountName && accountNumber),
      bank_name: bankName,
      account_name: accountName,
      account_number: accountNumber,
      transfer_content: `${prefix} ${order.code}`,
      amount: Number(order.total),
    };
  }
}

function routeProgress(
  orderId: number,
  stops: DeliveryStop[],
  matrix: DeliveryStop['route']['routingMatrix'],
  isOutForDelivery: boolean,
): { points: Array<{ seq: number; me: boolean; done: boolean; here: boolean; next: boolean }>; distanceRemainingKm: number | null; vehiclePositionLabel: string } {
  const target = stops.find((item) => item.orderId === orderId);
  const visibleStops = target ? stops.filter((item) => item.sequence <= target.sequence) : stops;
  const nextStop = visibleStops.find((item) => !item.completedAt);
  // Use the first not-yet-confirmed stop as the estimated truck position once
  // the route is in progress. Completing a stop therefore advances the truck
  // marker to the next anonymous waypoint without claiming GPS precision.
  const currentStop = isOutForDelivery ? stops.find((item) => !item.completedAt) : undefined;
  const lastCompleted = [...stops].reverse().find((item) => item.completedAt);
  const vehicleStop = currentStop || lastCompleted;
  const points = visibleStops.map((item) => ({
    seq: item.sequence,
    me: item.orderId === orderId,
    done: !!item.completedAt,
    here: !!currentStop && currentStop.id === item.id,
    next: !!nextStop && nextStop.id === item.id,
  }));

  const vehiclePositionLabel = currentStop
    ? `Đang hướng tới điểm ${currentStop.sequence}`
    : lastCompleted
      ? `Điểm ${lastCompleted.sequence} (đã xác nhận)`
      : 'Kho xuất hàng';

  const orderIds = matrix?.orderIds;
  const km = matrix?.km;
  if (!orderIds?.length || !km?.length) return { points, distanceRemainingKm: null, vehiclePositionLabel };

  if (!target) return { points, distanceRemainingKm: null, vehiclePositionLabel };
  if (vehicleStop && vehicleStop.sequence > target.sequence) {
    return { points, distanceRemainingKm: null, vehiclePositionLabel };
  }

  const matrixIndex = (id: number) => {
    const index = orderIds.indexOf(id);
    return index < 0 ? -1 : index + 1;
  };
  let previousIndex = vehicleStop ? matrixIndex(vehicleStop.orderId) : 0;
  if (previousIndex < 0) return { points, distanceRemainingKm: null, vehiclePositionLabel };

  const nextLegs = stops.filter((item) =>
    item.sequence > (vehicleStop?.sequence ?? 0) && item.sequence <= target.sequence,
  );
  let distanceRemainingKm = 0;
  for (const leg of nextLegs) {
    const destinationIndex = matrixIndex(leg.orderId);
    const distance = km[previousIndex]?.[destinationIndex];
    if (destinationIndex <= 0 || typeof distance !== 'number' || !Number.isFinite(distance) || distance < 0) {
      return { points, distanceRemainingKm: null, vehiclePositionLabel };
    }
    distanceRemainingKm += distance;
    previousIndex = destinationIndex;
  }

  return { points, distanceRemainingKm: Number(distanceRemainingKm.toFixed(2)), vehiclePositionLabel };
}

function shortTime(value: string): string {
  return value.slice(0, 5);
}

function formatDateTime(value: Date): string {
  return value.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

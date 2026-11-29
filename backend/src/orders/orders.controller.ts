import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  HttpCode,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { DeliveryDelayService } from './delivery-delay.service';
import { PaymentSupportService } from './payment-support.service';
import { AuthGuard, AuthRequest, RequirePermission } from '../auth/auth.guard';
import { OrderStatus } from '../database/entities';
import { CreateOrderDto, ExternalPaymentMethodDto, ExternalQuoteAcceptanceDto, ExternalShippingQuoteDto, LocationUpdateDto, OrderDetailsUpdateDto, PaymentUpdateDto, PriorityUpdateDto, RequestInfoDto, ShippingQuoteDto, StatusUpdateDto } from './order.dto';
import { PayosService } from './payos.service';
import { OrdersService } from './orders.service';

@Controller('api/orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService, private readonly payos: PayosService, private readonly support: PaymentSupportService, private readonly delays: DeliveryDelayService) {}

  @Get('payment-support')
  @UseGuards(AuthGuard)
  @RequirePermission('order.view_all')
  supportList() { return this.support.list(); }

  @Get('cron/delivery-delays')
  async deliveryDelays(@Req() req: AuthRequest) {
    const secret = process.env.CRON_SECRET;
    if (!secret) throw new ServiceUnavailableException('CRON_SECRET chưa được cấu hình.');
    if (req.headers.authorization !== `Bearer ${secret}`) throw new ForbiddenException();
    return this.delays.run();
  }

  @Get('cron/expire-payos')
  async expirePayosOrders(@Req() req: AuthRequest) {
    const secret = process.env.CRON_SECRET;
    if (!secret) throw new ServiceUnavailableException('CRON_SECRET chưa được cấu hình.');
    if (req.headers.authorization !== `Bearer ${secret}`) throw new ForbiddenException();
    const ids = await this.payos.expiredUnpaidOrderIds();
    let cancelled = 0;
    for (const id of ids) {
      try {
        await this.orders.updateStatus(id, {
          status: OrderStatus.CANCELLED,
          reason: 'Tự động huỷ: mã thanh toán PayOS đã hết hạn',
        }, 'SYSTEM');
        cancelled += 1;
      } catch {
        // A concurrent payment or order-state change makes this candidate ineligible.
      }
    }
    const unconfirmed = await this.orders.cancelUnconfirmedOrders();
    return { cancelled, unconfirmedCancelled: unconfirmed.cancelled, cancellationEmailsSent: unconfirmed.emailsSent };
  }

  @Get('payment-support/:id/image')
  @UseGuards(AuthGuard)
  @RequirePermission('order.view_all')
  async supportImage(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    const image = await this.support.image(id);
    res.set({ 'Content-Type': image.image_mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }).send(image.image_data);
  }

  @Post(':orderId/payment-support')
  @UseGuards(AuthGuard)
  @RequirePermission('order.track_own')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 3 * 1024 * 1024, files: 1 } }))
  createSupport(@Param('orderId', ParseIntPipe) id: number, @Req() req: AuthRequest, @Body('message') message: string, @UploadedFile() image?: { buffer: Buffer; size: number; mimetype: string }) {
    return this.support.create(id, req.user.customerId, message, image);
  }

  @Get('payos/available')
  payosAvailable() { return { available: this.payos.available() }; }

  @Post('payos/webhook')
  @HttpCode(200)
  async webhook(@Body() body: any) {
    const result = await this.payos.webhook(body);
    this.orders.notifyRealtimeOrderChanged();
    return result;
  }

  @Post(':orderId/payos')
  @UseGuards(AuthGuard)
  @RequirePermission('order.track_own')
  checkout(@Param('orderId', ParseIntPipe) id: number, @Req() req: AuthRequest) { return this.payos.checkout(id, req.user.customerId); }

  @Post(':orderId/payos/counter')
  @UseGuards(AuthGuard)
  @RequirePermission('order.view_all')
  counterCheckout(@Param('orderId', ParseIntPipe) id: number) { return this.payos.counterCheckout(id); }

  @Post(':orderId/cancel')
  @UseGuards(AuthGuard)
  @RequirePermission('order.track_own')
  cancelOwn(@Param('orderId', ParseIntPipe) id: number, @Req() req: AuthRequest, @Body('reason') reason?: string) {
    const customerId = req.user.customerId;
    if (customerId == null) throw new ForbiddenException('Tài khoản chưa liên kết với khách hàng');
    return this.orders.cancelOwn(id, customerId, reason || 'Khách tự huỷ đơn');
  }

  @Patch(':orderId/status')
  @UseGuards(AuthGuard)
  @RequirePermission('order.status')
  updateStatus(
    @Param('orderId', ParseIntPipe) orderId: number,
    @Body() body: StatusUpdateDto,
  ) {
    return this.orders.updateStatus(orderId, body);
  }

  @Patch(':orderId/payment')
  @UseGuards(AuthGuard)
  @RequirePermission('order.confirm')
  updatePayment(
    @Param('orderId', ParseIntPipe) orderId: number,
    @Body() body: PaymentUpdateDto,
  ) {
    return this.orders.updatePayment(orderId, body);
  }

  @Post(':orderId/request-info')
  @UseGuards(AuthGuard)
  @RequirePermission('order.confirm')
  requestInfo(
    @Param('orderId', ParseIntPipe) orderId: number,
    @Body() body: RequestInfoDto,
  ) {
    return this.orders.requestInfo(orderId, body);
  }

  @Patch(':orderId/external-shipping')
  @UseGuards(AuthGuard)
  @RequirePermission('order.confirm')
  async externalQuote(@Param('orderId', ParseIntPipe) id: number, @Body() body: ExternalShippingQuoteDto) {
    const result = await this.orders.setExternalQuote(id, body);
    if (result.payment_method === 'PAYOS' && result.external_shipping_status === 'AWAITING_PAYMENT') {
      const payment = await this.payos.prepareExternalPaymentForStaff(id);
      return { ...result, external_quote_email_status: payment.emailStatus, payment };
    }
    return result;
  }

  @Post(':orderId/external-shipping/accept')
  @UseGuards(AuthGuard)
  @RequirePermission('order.track_own')
  acceptExternalQuote(@Param('orderId', ParseIntPipe) id: number, @Req() req: AuthRequest, @Body() body: ExternalQuoteAcceptanceDto) {
    return this.orders.acceptExternalQuote(id, req.user.customerId, body.version);
  }

  @Patch(':orderId/external-payment-method')
  @UseGuards(AuthGuard)
  @RequirePermission('order.track_own')
  async changeOwnExternalPayment(@Param('orderId', ParseIntPipe) id: number, @Req() req: AuthRequest, @Body() body: ExternalPaymentMethodDto) {
    const changed = await this.payos.changeExternalPayment(id, req.user.customerId, body.method);
    this.orders.notifyRealtimeOrderChanged(id);
    return changed;
  }

  @Patch(':orderId/external-payment-method/staff')
  @UseGuards(AuthGuard)
  @RequirePermission('order.confirm')
  async changeExternalPayment(@Param('orderId', ParseIntPipe) id: number, @Body() body: ExternalPaymentMethodDto) {
    const result = await this.payos.changeExternalPayment(id, undefined, body.method);
    this.orders.notifyRealtimeOrderChanged(id);
    if (body.method === 'PAYOS') {
      const order = await this.orders.findOne(id);
      if (order.externalShippingStatus === 'AWAITING_PAYMENT') return { ...result, payment: await this.payos.prepareExternalPaymentForStaff(id) };
    }
    return result;
  }

  @Patch(':orderId/location')
  @UseGuards(AuthGuard)
  @RequirePermission('order.edit_location')
  updateLocation(
    @Param('orderId', ParseIntPipe) orderId: number,
    @Body() body: LocationUpdateDto,
  ) {
    return this.orders.updateLocation(orderId, body);
  }

  @Patch(':orderId/details')
  @UseGuards(AuthGuard)
  @RequirePermission('order.confirm')
  updateDetails(@Param('orderId', ParseIntPipe) orderId: number, @Body() body: OrderDetailsUpdateDto) {
    return this.orders.updateDetails(orderId, body);
  }

  @Patch(':orderId/priority')
  @UseGuards(AuthGuard)
  @RequirePermission('route.optimize')
  updatePriority(@Param('orderId', ParseIntPipe) orderId: number, @Body() body: PriorityUpdateDto) {
    return this.orders.updatePriority(orderId, body);
  }

  @Post()
  create(@Body() body: CreateOrderDto) {
    return this.orders.create(body, 'WEB');
  }

  @Post('shipping-quote')
  shippingQuote(@Body() body: ShippingQuoteDto) {
    return this.orders.shippingQuote(body);
  }

  @Post('counter')
  @UseGuards(AuthGuard)
  @RequirePermission('order.create_counter')
  createCounter(@Body() body: CreateOrderDto) {
    return this.orders.create(body, 'COUNTER');
  }

  @Get()
  @UseGuards(AuthGuard)
  @RequirePermission('order.view_all')
  list(
    @Query('delivery_date') deliveryDate?: string,
    @Query('status') status?: OrderStatus,
  ) {
    return this.orders.list(deliveryDate, status);
  }

  @Get('payment-instructions')
  paymentInstructions() {
    return this.orders.getPaymentInstructions();
  }

  @Get('shipping-rules')
  shippingRules() {
    return this.orders.publicShippingRules();
  }

  @Get(':orderId')
  @UseGuards(AuthGuard)
  @RequirePermission('order.view_all')
  async detail(@Param('orderId', ParseIntPipe) orderId: number) {
    return this.orders.toOut(await this.orders.findOne(orderId));
  }
}

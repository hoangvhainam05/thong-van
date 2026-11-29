import { DeliveryDelayService } from './delivery-delay.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Customer, Order, OrderHistoryEvent, OrderItem, Product, SystemSetting, Vehicle, Warehouse } from '../database/entities';
import { RoadMatrixService } from '../optimization/road-matrix.service';
import { OrdersController } from './orders.controller';
import { OrderConfirmationEmailService } from './order-confirmation-email.service';
import { PaymentSupportService } from './payment-support.service';
import { PayosService } from './payos.service';
import { OrdersService } from './orders.service';
import { ShippingQuoteService } from './shipping-quote.service';
import { DeliveryProvinceService } from './delivery-province.service';
import { ChatModule } from '../chat/chat.module';

@Module({
  imports: [TypeOrmModule.forFeature([Customer, Order, OrderHistoryEvent, OrderItem, Product, SystemSetting, Vehicle, Warehouse]), ChatModule],
  controllers: [OrdersController],
  providers: [DeliveryDelayService, PaymentSupportService, PayosService, OrdersService, OrderConfirmationEmailService, ShippingQuoteService, RoadMatrixService, DeliveryProvinceService],
  exports: [OrderConfirmationEmailService, PayosService],
})
export class OrdersModule {}

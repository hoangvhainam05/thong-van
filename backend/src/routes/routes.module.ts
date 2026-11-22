import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  DeliveryRoute,
  DeliveryStop,
  Driver,
  Order,
  OrderItem,
  Product,
  Vehicle,
  Warehouse,
} from '../database/entities';
import { RoadMatrixService } from '../optimization/road-matrix.service';
import { DeliveryProofService } from './delivery-proof.service';
import { RoutesController } from './routes.controller';
import { RoutesService } from './routes.service';
import { OrdersModule } from '../orders/orders.module';

@Module({
  imports: [OrdersModule, TypeOrmModule.forFeature([
    DeliveryRoute,
    DeliveryStop,
    Driver,
    Order,
    OrderItem,
    Product,
    Vehicle,
    Warehouse,
  ])],
  controllers: [RoutesController],
  providers: [RoutesService, RoadMatrixService, DeliveryProofService],
  exports: [DeliveryProofService],
})
export class RoutesModule {}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product, Category, Order, OrderItem, ProductReview } from '../database/entities';
import { CloudinaryService } from './cloudinary.service';
import { ProductsController } from './products.controller';
import { CategoriesController } from './categories.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [TypeOrmModule.forFeature([Product, Category, Order, OrderItem, ProductReview])],
  controllers: [ProductsController, CategoriesController],
  providers: [ProductsService, CloudinaryService],
})
export class ProductsModule {}

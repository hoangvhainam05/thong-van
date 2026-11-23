import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category, Product, SystemSetting } from '../database/entities';
import { AssistantController } from './assistant.controller';
import { AssistantRateLimitGuard } from './assistant-rate-limit.guard';
import { AssistantService } from './assistant.service';
import { ProductCatalogService } from './product-catalog.service';

@Module({
  imports: [TypeOrmModule.forFeature([Product, Category, SystemSetting])],
  controllers: [AssistantController],
  providers: [AssistantService, ProductCatalogService, AssistantRateLimitGuard],
})
export class AssistantModule {}

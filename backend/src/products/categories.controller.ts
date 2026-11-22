import { Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { randomUUID } from 'crypto';
import { DataSource, In, Repository } from 'typeorm';
import { AuthGuard, RequirePermission } from '../auth/auth.guard';
import { Category, Product, OrderItem } from '../database/entities';

class CategoryDto {
  @IsString() @MinLength(1) @MaxLength(60)
  name!: string;
}

@Controller('api/categories')
export class CategoriesController {
  constructor(
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    private readonly dataSource: DataSource,
  ) {}

  @Get()
  list() { return this.categories.find({ order: { name: 'ASC' } }); }

  @Post() @UseGuards(AuthGuard) @RequirePermission('product.manage')
  async create(@Body() input: CategoryDto) {
    const name = input.name.trim();
    if (!name) throw new ConflictException('Tên danh mục không được để trống.');
    if (await this.categories.exist({ where: { name } })) throw new ConflictException('Tên danh mục đã tồn tại.');
    return this.categories.save(this.categories.create({ id: randomUUID(), name }));
  }

  @Patch(':id') @UseGuards(AuthGuard) @RequirePermission('product.manage')
  async update(@Param('id') id: string, @Body() input: CategoryDto) {
    const category = await this.categories.findOne({ where: { id } });
    if (!category) throw new NotFoundException('Không tìm thấy danh mục.');
    const name = input.name.trim();
    if (!name) throw new ConflictException('Tên danh mục không được để trống.');
    const existing = await this.categories.findOne({ where: { name } });
    if (existing && existing.id !== id) throw new ConflictException('Tên danh mục đã tồn tại.');
    category.name = name;
    return this.categories.save(category);
  }

  @Delete(':id') @UseGuards(AuthGuard) @RequirePermission('product.manage')
  async remove(@Param('id') id: string) {
    const category = await this.categories.findOne({ where: { id } });
    if (!category) throw new NotFoundException('Không tìm thấy danh mục.');

    await this.dataSource.transaction(async (manager) => {
      const prods = await manager.getRepository(Product).find({ where: { category: id } });
      if (prods.length > 0) {
        const prodIds = prods.map((p) => p.id);
        await manager.getRepository(OrderItem).delete({ productId: In(prodIds) });
        await manager.getRepository(Product).delete(prodIds);
      }
      await manager.getRepository(Category).delete(id);
    });

    return { success: true, id, name: category.name };
  }
}

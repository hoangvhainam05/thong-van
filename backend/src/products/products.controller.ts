import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category } from '../database/entities';
import { AuthGuard, AuthRequest, RequirePermission } from '../auth/auth.guard';
import { CloudinaryService } from './cloudinary.service';
import { CreateProductDto, SetProductVisibilityDto, UpdateProductDto } from './product.dto';
import { CreateProductReviewDto, ReviewUploadSignatureDto } from './product-review.dto';
import { ProductsService } from './products.service';
import { SPEC_DEFINITIONS } from './product-specs';

@Controller('api/products')
export class ProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly cloudinary: CloudinaryService,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
  ) {}

  @Get()
  list() {
    return this.products.list();
  }

  /** Bộ thông số chuẩn theo danh mục cho form quản trị. */
  @Get('spec-definitions')
  specDefinitions() {
    return SPEC_DEFINITIONS;
  }

  @Get(':id/reviews')
  reviews(@Param('id', ParseIntPipe) id: number) {
    return this.products.listReviews(id);
  }

  @Get(':id/reviews/eligible-orders')
  @UseGuards(AuthGuard)
  eligibleReviewOrders(@Param('id', ParseIntPipe) id: number, @Req() req: AuthRequest) {
    return this.products.eligibleReviewOrders(id, req.user.customerId);
  }

  @Post(':id/reviews/upload-signature')
  @UseGuards(AuthGuard)
  async reviewUploadSignature(
    @Param('id', ParseIntPipe) id: number,
    @Body() input: ReviewUploadSignatureDto,
    @Req() req: AuthRequest,
  ) {
    if (!req.user.customerId) throw new BadRequestException('Chỉ tài khoản khách hàng mới được đăng ảnh đánh giá.');
    await this.products.assertReviewEligibility(id, input.orderId, req.user.customerId);
    return this.cloudinary.createReviewUploadSignature();
  }

  @Post(':id/reviews')
  @UseGuards(AuthGuard)
  createReview(@Param('id', ParseIntPipe) id: number, @Body() input: CreateProductReviewDto, @Req() req: AuthRequest) {
    return this.products.createReview(id, req.user.customerId, input);
  }

  @Get('admin')
  @UseGuards(AuthGuard)
  @RequirePermission('product.manage')
  adminList() {
    return this.products.adminList();
  }

  @Post('admin')
  @UseGuards(AuthGuard)
  @RequirePermission('product.manage')
  async create(@Body() input: CreateProductDto) {
    await this.checkCategory(input.category);
    return this.products.create(input);
  }

  @Patch('admin/:id')
  @UseGuards(AuthGuard)
  @RequirePermission('product.manage')
  async update(@Param('id', ParseIntPipe) id: number, @Body() input: UpdateProductDto) {
    if (input.category !== undefined) await this.checkCategory(input.category);
    return this.products.update(id, input);
  }

  @Patch('admin/:id/visibility')
  @UseGuards(AuthGuard)
  @RequirePermission('product.manage')
  setVisibility(@Param('id', ParseIntPipe) id: number, @Body() input: SetProductVisibilityDto) {
    return this.products.setActive(id, input.active);
  }

  @Delete('admin/:id')
  @UseGuards(AuthGuard)
  @RequirePermission('product.manage')
  delete(@Param('id', ParseIntPipe) id: number) {
    return this.products.delete(id);
  }

  @Post('admin/upload-signature')
  @UseGuards(AuthGuard)
  @RequirePermission('product.manage')
  uploadSignature() {
    return this.cloudinary.createProductUploadSignature();
  }

  private async checkCategory(id: string) {
    if (!await this.categories.exist({ where: { id: id.trim() } })) throw new BadRequestException('Danh mục không tồn tại.');
  }

  @Get(':id')
  findPublic(@Param('id', ParseIntPipe) id: number) {
    return this.products.findPublic(id);
  }
}

import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsSelect, In, Repository } from 'typeorm';
import { Order, OrderItem, OrderStatus, Product, ProductReview } from '../database/entities';
import { CreateProductDto, UpdateProductDto } from './product.dto';
import { CreateProductReviewDto } from './product-review.dto';
import { ProductSpecifications, SpecValidationError, normalizeSpecifications, specDefinitionsFor, specificationRows } from './product-specs';

const PUBLIC_PRODUCT_FIELDS: FindOptionsSelect<Product> = {
  id: true,
  sku: true,
  name: true,
  brand: true,
  category: true,
  price: true,
  oldPrice: true,
  volumeM3: true,
  weightKg: true,
  installMinutes: true,
  images: true,
  imageUrl: true,
  imagePublicId: true,
  warrantyMonths: true,
  maintenanceIntervalMonths: true,
  stock: true,
  description: true,
  specifications: true,
  specificationsSource: true,
  rating: true,
  sold: true,
  active: true,
};

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(OrderItem) private readonly orderItems: Repository<OrderItem>,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(ProductReview) private readonly reviews: Repository<ProductReview>,
  ) {}

  async list() {
    const rows = await this.products.find({
      select: PUBLIC_PRODUCT_FIELDS,
      where: { active: true },
      order: { category: 'ASC', name: 'ASC' },
    });
    return rows.map((product) => this.toView(product));
  }

  async adminList() {
    const rows = await this.products.find({ order: { category: 'ASC', name: 'ASC' } });
    return rows.map((product) => this.toView(product, true));
  }

  async findPublic(id: number) {
    const product = await this.products.findOne({ where: { id, active: true }, select: PUBLIC_PRODUCT_FIELDS });
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm đang bán.');
    return this.toView(product);
  }

  async listReviews(productId: number) {
    const product = await this.products.findOne({ where: { id: productId, active: true }, select: { id: true } });
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm đang bán.');

    const [reviews, summary] = await Promise.all([
      this.reviews.find({
        where: { productId },
        relations: { customer: true },
        order: { createdAt: 'DESC', id: 'DESC' },
        take: 50,
      }),
      this.reviews.createQueryBuilder('review')
        .select('COUNT(*)', 'reviewCount')
        .addSelect('ROUND(AVG(review.rating), 1)', 'averageRating')
        .where('review.productId = :productId', { productId })
        .getRawOne<{ reviewCount: string; averageRating: string | null }>(),
    ]);

    return {
      reviews: reviews.map((review) => ({
        id: review.id,
        name: review.customer.name,
        rating: review.rating,
        comment: review.comment,
        images: review.images || [],
        createdAt: review.createdAt,
        demo: review.customer.email?.toLowerCase().endsWith('@example.test') || false,
        verifiedPurchase: !review.customer.email?.toLowerCase().endsWith('@example.test'),
      })),
      reviewCount: Number(summary?.reviewCount || 0),
      averageRating: summary?.averageRating == null ? null : Number(summary.averageRating),
    };
  }

  async eligibleReviewOrders(productId: number, customerId: number | null) {
    if (!customerId) throw new ForbiddenException('Chỉ tài khoản khách hàng mới được đánh giá sản phẩm.');
    const orders = await this.orders.createQueryBuilder('order')
      .innerJoin('order.items', 'item', 'item.productId = :productId', { productId })
      .where('order.customerId = :customerId', { customerId })
      .andWhere('order.status = :status', { status: OrderStatus.DELIVERED })
      .orderBy('order.createdAt', 'DESC')
      .select(['order.id', 'order.code', 'order.createdAt'])
      .getMany();
    if (!orders.length) return [];

    const existingReviews = await this.reviews.find({
      where: { productId, customerId, orderId: In(orders.map((order) => order.id)) },
      select: { orderId: true },
    });
    const reviewedOrderIds = new Set(existingReviews.map((review) => review.orderId));
    return orders.map((order) => ({
      id: order.id,
      code: order.code,
      createdAt: order.createdAt,
      reviewed: reviewedOrderIds.has(order.id),
    }));
  }

  async createReview(productId: number, customerId: number | null, input: CreateProductReviewDto) {
    if (!customerId) throw new ForbiddenException('Chỉ tài khoản khách hàng mới được đánh giá sản phẩm.');
    await this.assertReviewEligibility(productId, input.orderId, customerId);
    const images = input.images || [];
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    for (const image of images) {
      let parsed: URL;
      try { parsed = new URL(image.imageUrl); } catch { throw new ConflictException('Ảnh đánh giá không hợp lệ.'); }
      if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com' || (cloudName && !parsed.pathname.startsWith(`/${cloudName}/`))) {
        throw new ConflictException('Ảnh đánh giá phải được tải lên Cloudinary của cửa hàng.');
      }
    }

    const review = this.reviews.create({
      productId,
      orderId: input.orderId,
      customerId,
      rating: input.rating,
      comment: input.comment?.trim() || null,
      images: images.map((image) => ({ imageUrl: image.imageUrl, imagePublicId: image.imagePublicId || null })),
    });
    const saved = await this.reviews.save(review);
    await this.reviews.manager.query(
      'UPDATE product SET rating = (SELECT ROUND(AVG(rating), 1) FROM product_review WHERE product_id = ?) WHERE id = ?',
      [productId, productId],
    );
    return {
      id: saved.id,
      rating: saved.rating,
      comment: saved.comment,
      images: saved.images || [],
      createdAt: saved.createdAt,
      verifiedPurchase: true,
    };
  }

  async assertReviewEligibility(productId: number, orderId: number, customerId: number) {
    const order = await this.orders.createQueryBuilder('order')
      .innerJoin('order.items', 'item', 'item.productId = :productId', { productId })
      .where('order.id = :orderId', { orderId })
      .andWhere('order.customerId = :customerId', { customerId })
      .andWhere('order.status = :status', { status: OrderStatus.DELIVERED })
      .getOne();
    if (!order) throw new ForbiddenException('Chỉ có thể đánh giá sản phẩm trong đơn hàng đã giao thành công của bạn.');
    if (await this.reviews.exist({ where: { orderId, productId } })) {
      throw new ConflictException('Sản phẩm trong đơn hàng này đã được đánh giá.');
    }
  }

  async create(input: CreateProductDto) {
    if (input.sku && await this.products.exist({ where: { sku: input.sku.trim() } })) {
      throw new ConflictException('Mã sản phẩm đã được sử dụng.');
    }
    const product = this.products.create({
      sku: input.sku?.trim() || null,
      name: input.name.trim(),
      brand: input.brand?.trim() || 'Chưa cập nhật',
      category: input.category.trim(),
      price: String(input.price),
      costPrice: input.costPrice == null ? null : String(input.costPrice),
      oldPrice: input.oldPrice == null ? null : String(input.oldPrice),
      volumeM3: String(input.volume),
      weightKg: String(input.weight),
      packageLengthCm: input.packageLengthCm == null ? null : String(input.packageLengthCm),
      packageWidthCm: input.packageWidthCm == null ? null : String(input.packageWidthCm),
      packageHeightCm: input.packageHeightCm == null ? null : String(input.packageHeightCm),
      packageWeightKg: input.packageWeightKg == null ? null : String(input.packageWeightKg),
      installMinutes: input.install,
      warrantyMonths: input.warranty ?? 12,
      maintenanceIntervalMonths: input.maintenanceIntervalMonths ?? null,
      stock: input.stock ?? 0,
      description: input.description?.trim() || null,
      specifications: this.validSpecs(input.category.trim(), input.specifications),
      specificationsSource: input.specificationsSource?.trim() || null,
      images: input.images ?? null,
      imageUrl: input.images ? input.images[0]?.imageUrl || null : input.imageUrl?.trim() || null,
      imagePublicId: input.images ? input.images[0]?.imagePublicId || null : input.imagePublicId?.trim() || null,
      active: input.active ?? true,
    });
    const saved = await this.products.save(product);
    if (!saved.sku) {
      saved.sku = this.generateSku(saved.id);
      await this.products.save(saved);
    }
    return this.toView(saved, true);
  }

  async update(id: number, input: UpdateProductDto) {
    const product = await this.products.findOne({ where: { id } });
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');

    if (input.sku && input.sku.trim() !== product.sku && await this.products.exist({ where: { sku: input.sku.trim() } })) {
      throw new ConflictException('Mã sản phẩm đã được sử dụng.');
    }

    if (input.sku !== undefined) product.sku = input.sku.trim();
    if (input.name !== undefined) product.name = input.name.trim();
    if (input.brand !== undefined) product.brand = input.brand?.trim() || null;
    if (input.category !== undefined && input.category.trim() !== product.category) {
      product.category = input.category.trim();
      // Đổi danh mục: chỉ giữ các thông số mà danh mục mới cũng có.
      if (input.specifications === undefined) product.specifications = keepDefinedSpecs(product.category, product.specifications);
    }
    if (input.price !== undefined) product.price = String(input.price);
    if (input.costPrice !== undefined) product.costPrice = input.costPrice == null ? null : String(input.costPrice);
    if (input.oldPrice !== undefined) product.oldPrice = input.oldPrice == null ? null : String(input.oldPrice);
    if (input.volume !== undefined) product.volumeM3 = String(input.volume);
    if (input.weight !== undefined) product.weightKg = String(input.weight);
    if (input.packageLengthCm !== undefined) product.packageLengthCm = input.packageLengthCm == null ? null : String(input.packageLengthCm);
    if (input.packageWidthCm !== undefined) product.packageWidthCm = input.packageWidthCm == null ? null : String(input.packageWidthCm);
    if (input.packageHeightCm !== undefined) product.packageHeightCm = input.packageHeightCm == null ? null : String(input.packageHeightCm);
    if (input.packageWeightKg !== undefined) product.packageWeightKg = input.packageWeightKg == null ? null : String(input.packageWeightKg);
    if (input.install !== undefined) product.installMinutes = input.install;
    if (input.warranty !== undefined) product.warrantyMonths = input.warranty;
    if (input.maintenanceIntervalMonths !== undefined) product.maintenanceIntervalMonths = input.maintenanceIntervalMonths;
    if (input.stock !== undefined) product.stock = input.stock;
    if (input.description !== undefined) product.description = input.description?.trim() || null;
    if (input.specifications !== undefined) product.specifications = this.validSpecs(product.category, input.specifications);
    if (input.specificationsSource !== undefined) product.specificationsSource = input.specificationsSource?.trim() || null;
    if (input.images !== undefined) {
      product.images = input.images.map(image => ({ imageUrl: image.imageUrl, imagePublicId: image.imagePublicId || null }));
      product.imageUrl = product.images[0]?.imageUrl || null;
      product.imagePublicId = product.images[0]?.imagePublicId || null;
    }
    if (input.images === undefined && input.imageUrl !== undefined) product.imageUrl = input.imageUrl?.trim() || null;
    if (input.images === undefined && input.imagePublicId !== undefined) product.imagePublicId = input.imagePublicId?.trim() || null;
    if (input.active !== undefined) product.active = input.active;

    return this.toView(await this.products.save(product), true);
  }

  async setActive(id: number, active: boolean) {
    const product = await this.products.findOne({ where: { id } });
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');
    product.active = active;
    return this.toView(await this.products.save(product), true);
  }

  async delete(id: number) {
    const product = await this.products.findOne({ where: { id } });
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');

    await this.orderItems.delete({ productId: id });
    await this.products.delete(id);
    return { success: true, id, name: product.name };
  }

  private validSpecs(category: string, raw: unknown) {
    try {
      return normalizeSpecifications(category, raw);
    } catch (error) {
      if (error instanceof SpecValidationError) throw new BadRequestException(error.message);
      throw error;
    }
  }

  private generateSku(id: number) {
    return `TV-${String(id).padStart(5, '0')}`;
  }

  private toView(product: Product, admin = false) {
    return {
      id: product.id,
      sku: product.sku || this.generateSku(product.id),
      name: product.name,
      brand: product.brand || 'Chưa cập nhật',
      category: product.category,
      price: Number(product.price),
      ...(admin ? { costPrice: product.costPrice == null ? null : Number(product.costPrice) } : {}),
      oldPrice: product.oldPrice == null ? null : Number(product.oldPrice),
      volume: Number(product.volumeM3),
      weight: Number(product.weightKg),
      ...(admin ? {
        packageLengthCm: product.packageLengthCm == null ? null : Number(product.packageLengthCm),
        packageWidthCm: product.packageWidthCm == null ? null : Number(product.packageWidthCm),
        packageHeightCm: product.packageHeightCm == null ? null : Number(product.packageHeightCm),
        packageWeightKg: product.packageWeightKg == null ? null : Number(product.packageWeightKg),
      } : {}),
      install: product.installMinutes,
      warranty: product.warrantyMonths,
      maintenanceIntervalMonths: product.maintenanceIntervalMonths ?? null,
      stock: product.stock,
      description: product.description || '',
      specifications: product.specifications || {},
      specificationsSource: product.specificationsSource || null,
      specificationRows: specificationRows(product.category, product.specifications),
      images: product.images ?? (product.imageUrl ? [{ imageUrl: product.imageUrl, imagePublicId: product.imagePublicId }] : []),
      imageUrl: product.imageUrl,
      imagePublicId: product.imagePublicId,
      active: product.active,
      rating: Number(product.rating ?? 0),
      sold: product.sold ?? 0,
    };
  }
}

function keepDefinedSpecs(category: string, specs: ProductSpecifications | null): ProductSpecifications | null {
  if (!specs) return null;
  const allowed = new Set(specDefinitionsFor(category).map((definition) => definition.key));
  const kept = Object.fromEntries(Object.entries(specs).filter(([key]) => allowed.has(key)));
  return Object.keys(kept).length ? kept : null;
}

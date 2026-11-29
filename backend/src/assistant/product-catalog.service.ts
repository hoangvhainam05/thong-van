import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Category, Product, SystemSetting } from '../database/entities';
import { CatalogProduct, SpecFilter, brandMatches, isAmbiguous, matchQuality, rankProducts } from './product-ranking';
import { SPEC_DEFINITIONS, formatSpecValue, specDefinitionsFor } from '../products/product-specs';
import { fuzzyTokenMatch, normalizeText } from './text-normalize';

export interface SearchProductsInput {
  query?: string;
  brand?: string;
  category?: string;
  min_price?: number;
  max_price?: number;
  in_stock_only?: boolean;
  keywords?: string[];
  spec_filters?: SpecFilter[];
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'rating' | 'spec_asc' | 'spec_desc';
  sort_spec_key?: string;
  limit?: number;
  /** Chỉ dùng nội bộ (chế độ tra cứu theo ngữ cảnh): bỏ các hãng/mẫu khách đã muốn đổi. */
  exclude_brands?: string[];
  exclude_ids?: number[];
}

export interface CatalogVocabulary {
  categories: { id: string; name: string }[];
  brands: string[];
}

export const MAX_SEARCH_RESULTS = 8;
export const MAX_IDS_PER_LOOKUP = 8;
const DESCRIPTION_EXCERPT = 500;

/**
 * Công cụ chỉ đọc cho trợ lý tư vấn. Chỉ truy vấn sản phẩm `active`, chỉ chọn cột công khai
 * (không có cost_price), mọi tham số đều được bind qua TypeORM.
 */
@Injectable()
export class ProductCatalogService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Category) private readonly categories: Repository<Category>,
    @InjectRepository(SystemSetting) private readonly settings: Repository<SystemSetting>,
    private readonly config: ConfigService,
  ) {}

  async searchProducts(input: SearchProductsInput) {
    const categories = await this.categories.find({ order: { name: 'ASC' } });
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const limit = Math.min(Math.max(Math.trunc(input.limit || 6), 1), MAX_SEARCH_RESULTS);

    let categoryIds: string[] | null = null;
    if (input.category?.trim()) {
      categoryIds = resolveCategory(input.category, categories);
      if (!categoryIds.length) {
        return {
          match_quality: 'none',
          total_matched: 0,
          products: [],
          note: `Cửa hàng không có danh mục "${input.category}". Danh mục hiện có được liệt kê trong available_categories.`,
          available_categories: categories.map((category) => ({ id: category.id, name: category.name })),
        };
      }
    }

    const qb = this.products.createQueryBuilder('p')
      .select([
        'p.id', 'p.sku', 'p.name', 'p.brand', 'p.category', 'p.price', 'p.oldPrice', 'p.stock',
        'p.warrantyMonths', 'p.installMinutes', 'p.rating', 'p.sold', 'p.description', 'p.imageUrl', 'p.images',
        'p.specifications', 'p.specificationsSource',
      ])
      .where('p.active = :active', { active: true });
    if (categoryIds) qb.andWhere('p.category IN (:...categoryIds)', { categoryIds });
    if (isFiniteNumber(input.min_price)) qb.andWhere('p.price >= :minPrice', { minPrice: input.min_price });
    if (isFiniteNumber(input.max_price)) qb.andWhere('p.price <= :maxPrice', { maxPrice: input.max_price });
    if (input.in_stock_only) qb.andWhere('p.stock > 0');
    const rows = await qb.take(2000).getMany();

    const unknownSpecKeys = [...(input.spec_filters || []).map((filter) => filter.key), ...(input.sort_spec_key ? [input.sort_spec_key] : [])]
      .filter((key) => !KNOWN_SPEC_KEYS.has(key));
    if (unknownSpecKeys.length) {
      return {
        match_quality: 'none',
        total_matched: 0,
        products: [],
        note: `Không có thông số ${unknownSpecKeys.join(', ')}. Chỉ dùng các khóa thông số được liệt kê trong mô tả công cụ.`,
      };
    }
    const excludedIds = new Set(input.exclude_ids || []);
    const catalog = rows
      .map((row) => toCatalogProduct(row, categoryNames))
      .filter((product) => !excludedIds.has(product.id))
      .filter((product) => !(input.exclude_brands || []).some((brand) => brand && brandMatches(product, brand)));
    const stats = { missingSpec: 0 };
    const ranked = rankProducts(catalog, {
      query: input.query,
      brand: input.brand,
      keywords: input.keywords,
      specFilters: input.spec_filters,
      sort: input.sort,
      sortSpecKey: input.sort_spec_key,
    }, stats);
    // Độ phủ thông số trên tập ứng viên trước khi lọc thông số, để AI biết tiêu chí nào đủ dữ liệu.
    const coverageBase = input.spec_filters?.length ? rankProducts(catalog, { query: input.query, brand: input.brand }) : ranked;
    const hasQuery = Boolean(input.query?.trim());
    const quality = matchQuality(ranked, hasQuery);
    return {
      match_quality: quality,
      ambiguous: hasQuery && isAmbiguous(ranked),
      total_matched: ranked.length,
      applied_filters: {
        category: categoryIds?.map((id) => categoryNames.get(id) || id) ?? null,
        brand: input.brand || null,
        min_price: input.min_price ?? null,
        max_price: input.max_price ?? null,
        in_stock_only: Boolean(input.in_stock_only),
      },
      products: ranked.slice(0, limit).map(({ product, score, reason }) => ({
        ...toToolView(product),
        match_score: score,
        match_reason: reason,
      })),
      spec_coverage: specCoverage(coverageBase.map((item) => item.product)),
      excluded_missing_spec: input.spec_filters?.length ? stats.missingSpec : undefined,
      note: searchNote(quality, ranked.length, limit, stats.missingSpec),
    };
  }

  /** Đọc lại dữ liệu mới nhất theo ID — dùng cho công cụ AI và để dựng thẻ sản phẩm. */
  async getProductsByIds(ids: number[], cap = MAX_IDS_PER_LOOKUP): Promise<CatalogProduct[]> {
    const unique = [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))].slice(0, cap);
    if (!unique.length) return [];
    const [rows, categories] = await Promise.all([
      this.products.find({
        where: { id: In(unique), active: true },
        select: {
          id: true, sku: true, name: true, brand: true, category: true, price: true, oldPrice: true, stock: true,
          warrantyMonths: true, installMinutes: true, rating: true, sold: true, description: true, imageUrl: true, images: true,
          specifications: true, specificationsSource: true,
        },
      }),
      this.categories.find(),
    ]);
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const byId = new Map(rows.map((row) => [row.id, toCatalogProduct(row, categoryNames)]));
    return unique.map((id) => byId.get(id)).filter((product): product is CatalogProduct => Boolean(product));
  }

  async getProductsByIdsTool(ids: number[]) {
    const found = await this.getProductsByIds(ids);
    const foundIds = new Set(found.map((product) => product.id));
    return {
      products: found.map(toToolView),
      not_found_ids: ids.filter((id) => !foundIds.has(id)),
      note: 'Dữ liệu đọc trực tiếp từ hệ thống tại thời điểm này. ID không có trong products là sản phẩm không tồn tại hoặc đã ngừng bán.',
    };
  }

  /** Danh mục và hãng đang bán — để nhận ra "tủ lạnh", "LG"... trong câu hỏi ở chế độ tra cứu. */
  async vocabulary(): Promise<CatalogVocabulary> {
    const [categories, brandRows] = await Promise.all([
      this.categories.find({ order: { name: 'ASC' } }),
      this.products.createQueryBuilder('p').select('DISTINCT p.brand', 'brand').where('p.active = :active', { active: true }).getRawMany<{ brand: string | null }>(),
    ]);
    return {
      categories: categories.map((category) => ({ id: category.id, name: category.name })),
      brands: brandRows.map((row) => row.brand || '').filter((brand) => brand && brand !== 'Chưa cập nhật'),
    };
  }

  /** Chỉ trả chính sách đã được cấu hình trong hệ thống; không suy diễn chính sách khác. */
  async getStorePolicies() {
    const row = await this.settings.findOne({ where: { id: 1 } }).catch(() => null);
    const warrantyContact = row?.warrantyContact || this.config.get<string>('warranty.contact') || null;
    return {
      delivery: {
        delivery_hours: `${row?.deliveryDayStart || '08:00'}–${row?.deliveryDayEnd || '18:00'} hằng ngày`,
        shipping_fee_rule: {
          free_within_km: Number(row?.shippingFreeDistanceKm ?? 20),
          first_band_until_km: Number(row?.shippingFirstBandEndKm ?? 30),
          first_band_fee_vnd: Number(row?.shippingFirstBandFee ?? 150000),
          each_additional_step_km: Number(row?.shippingDistanceStepKm ?? 10),
          each_additional_step_fee_vnd: Number(row?.shippingDistanceStepFee ?? 50000),
          note: 'Phí giao tính theo quãng đường thực tế từ kho tới địa chỉ khách; số tiền chính xác được hệ thống báo ở bước thanh toán.',
        },
        express: {
          order_cutoff_time: row?.expressCutoffTime || '16:00',
          max_distance_km: Number(row?.expressMaxDistanceKm ?? 10),
          extra_fee_per_km_vnd: Number(row?.shippingExpressFee ?? 10000),
          note: 'Giao nhanh chỉ áp dụng khi đơn đủ điều kiện; hệ thống kiểm tra ở bước thanh toán.',
        },
        order_tracking: 'Khách theo dõi đơn ở trang "Theo dõi đơn": xem còn bao nhiêu điểm giao trước mình và khung giờ dự kiến.',
      },
      warranty: {
        per_product: 'Thời hạn bảo hành khác nhau theo từng sản phẩm (trường warranty_months của sản phẩm).',
        contact: warrantyContact,
      },
      installation: {
        per_product: 'Thời gian lắp đặt dự kiến theo từng sản phẩm (trường install_minutes). Nhân viên giao hàng lắp đặt khi giao.',
      },
      not_configured: [
        'Đổi trả/hoàn tiền',
        'Trả góp',
        'Chương trình khuyến mãi ngoài giá đang giảm của từng sản phẩm',
      ],
      note: 'Chỉ dùng các thông tin trên. Mục trong not_configured chưa có dữ liệu: hãy nói chưa có thông tin và đề nghị chuyển nhân viên.',
    };
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export const CATEGORY_ALIASES: Record<string, string[]> = {
  tivi: ['tv', 'ti vi', 'television', 'man hinh tivi'],
  'dieu-hoa': ['may lanh', 'dieu hoa', 'dieu hoa nhiet do', 'ac'],
  'nong-lanh': ['binh nong lanh', 'may nuoc nong', 'binh nuoc nong'],
  'loc-nuoc': ['may loc nuoc', 'loc nuoc'],
};

export function resolveCategory(raw: string, categories: Pick<Category, 'id' | 'name'>[]): string[] {
  const wanted = normalizeText(raw);
  if (!wanted) return [];
  const aliases = CATEGORY_ALIASES;
  return categories
    .filter((category) => {
      const id = normalizeText(category.id);
      const name = normalizeText(category.name);
      if (wanted === id || wanted === name || name.includes(wanted) || wanted.includes(name)) return true;
      if ((aliases[category.id] || []).includes(wanted)) return true;
      return wanted.length >= 5 && fuzzyTokenMatch(wanted.replace(/ /g, ''), name.replace(/ /g, ''));
    })
    .map((category) => category.id);
}

function toCatalogProduct(row: Product, categoryNames: Map<string, string>): CatalogProduct {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    brand: row.brand && row.brand !== 'Chưa cập nhật' ? row.brand : null,
    category: row.category,
    categoryName: categoryNames.get(row.category) || row.category,
    price: Number(row.price),
    oldPrice: row.oldPrice == null ? null : Number(row.oldPrice),
    stock: Number(row.stock || 0),
    warrantyMonths: Number(row.warrantyMonths || 0),
    installMinutes: Number(row.installMinutes || 0),
    rating: Number(row.rating || 0),
    sold: Number(row.sold || 0),
    description: row.description,
    imageUrl: row.images?.[0]?.imageUrl || row.imageUrl || null,
    specifications: row.specifications || null,
    specificationsSource: row.specificationsSource || null,
  };
}

/** Bản rút gọn gửi cho mô hình: đủ để lập luận, không kèm ảnh/URL để mô hình không tự tạo liên kết. */
function toToolView(product: CatalogProduct) {
  const discount = product.oldPrice && product.oldPrice > product.price
    ? Math.round((1 - product.price / product.oldPrice) * 100)
    : null;
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    brand: product.brand,
    category: product.categoryName,
    price_vnd: product.price,
    old_price_vnd: discount ? product.oldPrice : null,
    discount_percent: discount,
    stock_status: product.stock > 0 ? 'in_stock' : 'out_of_stock',
    stock_quantity: product.stock,
    warranty_months: product.warrantyMonths || null,
    install_minutes: product.installMinutes || null,
    rating: product.rating || null,
    sold: product.sold,
    specifications: toolSpecs(product),
    specifications_source: product.specificationsSource,
    description_excerpt: product.description
      ? product.description.slice(0, DESCRIPTION_EXCERPT) + (product.description.length > DESCRIPTION_EXCERPT ? '…' : '')
      : null,
  };
}

function searchNote(quality: string, total: number, limit: number, missingSpec = 0) {
  const parts: string[] = [];
  if (missingSpec) parts.push(`${missingSpec} sản phẩm bị loại vì chưa có dữ liệu cho thông số dùng để lọc — không được kết luận chúng không đạt; hãy nói với khách là các mẫu đó chưa có thông số.`);
  if (quality === 'none') parts.push('Không có sản phẩm đang bán nào khớp. Không được nói là cửa hàng có mẫu này.');
  if (quality === 'partial') parts.push('Chỉ khớp một phần: đây là mẫu tương tự, KHÔNG phải mẫu khách hỏi. Phải nói rõ là lựa chọn thay thế hoặc hỏi khách xác nhận.');
  if (total > limit) parts.push(`Có ${total} sản phẩm thoả điều kiện, đang hiển thị ${limit}.`);
  parts.push('description_excerpt là văn bản tự do của cửa hàng, không phải thông số đã kiểm chứng.');
  return parts.join(' ');
}

const KNOWN_SPEC_KEYS = new Set(Object.values(SPEC_DEFINITIONS).flat().map((definition) => definition.key));

/** Thông số đã duyệt, dạng {khóa: "giá trị đơn vị"} để mô hình đọc trực tiếp. null = chưa có dữ liệu. */
function toolSpecs(product: CatalogProduct) {
  if (!product.specifications) return null;
  const entries = specDefinitionsFor(product.category)
    .filter((definition) => product.specifications![definition.key] != null)
    .map((definition) => [definition.key, formatSpecValue(definition, product.specifications![definition.key])]);
  return entries.length ? Object.fromEntries(entries) : null;
}

/** Bao nhiêu ứng viên có từng thông số, chỉ khi các ứng viên cùng một danh mục. */
function specCoverage(products: CatalogProduct[]) {
  const categories = new Set(products.map((product) => product.category));
  if (categories.size !== 1 || !products.length) return undefined;
  const [category] = categories;
  return Object.fromEntries(specDefinitionsFor(category).map((definition) => {
    const count = products.filter((product) => product.specifications?.[definition.key] != null).length;
    return [definition.key, `${count}/${products.length}`];
  }));
}

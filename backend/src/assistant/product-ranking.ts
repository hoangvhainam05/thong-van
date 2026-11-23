import {
  QUERY_STOPWORDS,
  compactCode,
  fuzzyTokenMatch,
  isModelLike,
  modelCodes,
  normalizeText,
  boundedEditDistance,
  tokenize,
} from './text-normalize';
import { ProductSpecifications, SpecValue } from '../products/product-specs';

/** Trường công khai của sản phẩm mà trợ lý được phép đọc (không có giá vốn). */
export interface CatalogProduct {
  id: number;
  sku: string | null;
  name: string;
  brand: string | null;
  category: string;
  categoryName: string;
  price: number;
  oldPrice: number | null;
  stock: number;
  warrantyMonths: number;
  installMinutes: number;
  rating: number;
  sold: number;
  description: string | null;
  imageUrl: string | null;
  specifications: ProductSpecifications | null;
  specificationsSource: string | null;
}

export interface SpecFilter {
  key: string;
  min?: number;
  max?: number;
  equals?: SpecValue;
}

export type MatchQuality = 'exact' | 'strong' | 'partial' | 'none';

export interface RankedProduct {
  product: CatalogProduct;
  score: number;
  reason: string;
}

export interface RankCriteria {
  query?: string;
  brand?: string;
  keywords?: string[];
  specFilters?: SpecFilter[];
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'rating' | 'spec_asc' | 'spec_desc';
  sortSpecKey?: string;
}

/** Sản phẩm có thoả bộ lọc thông số không; null = thiếu dữ liệu để kết luận. */
export function specFilterResult(product: CatalogProduct, filters: SpecFilter[]): boolean | null {
  for (const filter of filters) {
    const value = product.specifications?.[filter.key];
    if (value == null) return null;
    if (filter.equals !== undefined) {
      const same = typeof value === 'string' && typeof filter.equals === 'string'
        ? normalizeText(value) === normalizeText(filter.equals)
        : value === filter.equals;
      if (!same) return false;
    }
    if (typeof value === 'number') {
      if (filter.min != null && value < filter.min) return false;
      if (filter.max != null && value > filter.max) return false;
    } else if (filter.min != null || filter.max != null) {
      return false;
    }
  }
  return true;
}

export const MIN_RELEVANCE = 30;

interface Scored { score: number; reason: string }

/**
 * Chấm điểm độ khớp tên/model/SKU theo thứ tự ưu tiên trong tài liệu thiết kế (mục 6.2):
 * SKU/model chính xác → tên chính xác → tên chứa cụm từ → khớp token gần đúng.
 * Mô tả chỉ là tín hiệu cộng thêm, không bao giờ tự đưa sản phẩm vào kết quả.
 */
export function scoreQuery(product: CatalogProduct, query: string): Scored {
  const queryText = normalizeText(query);
  if (!queryText) return { score: 0, reason: '' };
  const queryCompact = compactCode(query);
  const sku = compactCode(product.sku);
  const nameText = normalizeText(product.name);
  const queryModels = modelCodes(query);
  const productModels = new Set([...modelCodes(product.name), ...(sku ? [sku] : [])]);

  if (sku && (sku === queryCompact || queryModels.includes(sku))) return { score: 100, reason: 'Khớp chính xác mã SKU' };
  for (const code of queryModels) if (productModels.has(code)) return { score: 96, reason: `Khớp chính xác mã model ${code.toUpperCase()}` };
  if (nameText === queryText) return { score: 92, reason: 'Khớp chính xác tên sản phẩm' };

  // Mã model gõ sai nhẹ hoặc thiếu đuôi màu/phiên bản (RT35K5982 ~ RT35K5982S8).
  for (const code of queryModels) {
    for (const candidate of productModels) {
      if (code.length >= 6 && (candidate.startsWith(code) || code.startsWith(candidate)) && Math.min(code.length, candidate.length) >= 6) {
        return { score: 80, reason: `Mã model gần giống ${candidate.toUpperCase()}` };
      }
      if (boundedEditDistance(code, candidate, 2) <= (code.length >= 8 ? 2 : 1)) {
        return { score: 76, reason: `Mã model gần giống ${candidate.toUpperCase()} (có thể gõ sai)` };
      }
    }
  }

  if (queryText.length >= 4 && nameText.includes(queryText)) return { score: 72, reason: 'Tên sản phẩm chứa cụm từ tìm kiếm' };

  const meaningful = tokenize(query).filter((token) => !QUERY_STOPWORDS.has(token));
  if (!meaningful.length) return { score: 0, reason: '' };
  const haystack = new Set([
    ...tokenize(product.name),
    ...tokenize(product.brand),
    ...tokenize(product.categoryName),
    ...tokenize(product.category),
  ]);
  let matched = 0;
  let fuzzy = 0;
  for (const token of meaningful) {
    if (haystack.has(token)) { matched++; continue; }
    if (isModelLike(token)) continue; // mã model sai nhiều không được tính là khớp
    for (const candidate of haystack) {
      if (fuzzyTokenMatch(token, candidate)) { matched++; fuzzy++; break; }
    }
  }
  if (!matched) return { score: 0, reason: '' };
  const coverage = matched / meaningful.length;
  const score = Math.round(65 * coverage) - fuzzy * 3;
  return {
    score,
    reason: `Khớp ${matched}/${meaningful.length} từ khoá trong tên/hãng/danh mục${fuzzy ? ' (có sửa lỗi gõ)' : ''}`,
  };
}

export function brandMatches(product: CatalogProduct, brand: string): boolean {
  const wanted = normalizeText(brand);
  if (!wanted) return true;
  const actual = normalizeText(product.brand);
  if (actual && (actual === wanted || fuzzyTokenMatch(wanted, actual))) return true;
  // Một số sản phẩm chưa có hãng nhưng tên chứa hãng ("Tủ lạnh LG GN-...").
  return tokenize(product.name).some((token) => token === wanted || fuzzyTokenMatch(wanted, token));
}

export function keywordBonus(product: CatalogProduct, keywords: string[] = []): { bonus: number; hits: string[] } {
  const text = ` ${normalizeText(`${product.name} ${product.description || ''}`)} `;
  const hits = keywords
    .map((keyword) => normalizeText(keyword))
    .filter((keyword) => keyword.length >= 2 && text.includes(` ${keyword} `));
  return { bonus: Math.min(15, hits.length * 5), hits };
}

export function rankProducts(products: CatalogProduct[], criteria: RankCriteria, stats?: { missingSpec: number }): RankedProduct[] {
  const query = criteria.query?.trim() || '';
  const ranked: RankedProduct[] = [];
  for (const product of products) {
    if (criteria.brand && !brandMatches(product, criteria.brand)) continue;
    if (criteria.specFilters?.length) {
      const passes = specFilterResult(product, criteria.specFilters);
      if (passes === null && stats) stats.missingSpec++;
      if (!passes) continue;
    }
    const { bonus, hits } = keywordBonus(product, criteria.keywords);
    let score = 0;
    let reason = 'Thoả điều kiện lọc';
    if (query) {
      const scored = scoreQuery(product, query);
      if (scored.score < MIN_RELEVANCE) continue;
      score = scored.score;
      reason = scored.reason;
    }
    if (hits.length) reason += `; mô tả có từ khoá: ${hits.join(', ')}`;
    ranked.push({ product, score: score + bonus, reason });
  }

  // Khi đã có ứng viên khớp tốt, bỏ các mẫu chỉ khớp lẻ tẻ (vd. máy giặt LG khi hỏi "tivi LG").
  if (query && ranked.length) {
    const cutoff = Math.max(MIN_RELEVANCE, Math.max(...ranked.map((item) => item.score)) * 0.6);
    for (let index = ranked.length - 1; index >= 0; index--) if (ranked[index].score < cutoff) ranked.splice(index, 1);
  }

  const sort = criteria.sort || 'relevance';
  const byStock = (a: RankedProduct, b: RankedProduct) => Number(b.product.stock > 0) - Number(a.product.stock > 0);
  ranked.sort((a, b) => {
    if (sort === 'price_asc') return a.product.price - b.product.price || b.score - a.score;
    if (sort === 'price_desc') return b.product.price - a.product.price || b.score - a.score;
    if (sort === 'rating') return b.product.rating - a.product.rating || b.score - a.score;
    if ((sort === 'spec_asc' || sort === 'spec_desc') && criteria.sortSpecKey) {
      const value = (item: RankedProduct) => item.product.specifications?.[criteria.sortSpecKey!];
      const av = value(a), bv = value(b);
      const aNum = typeof av === 'number', bNum = typeof bv === 'number';
      if (aNum !== bNum) return aNum ? -1 : 1; // thiếu dữ liệu xếp cuối
      if (aNum && bNum) return (sort === 'spec_asc' ? (av as number) - (bv as number) : (bv as number) - (av as number)) || b.score - a.score;
      return b.score - a.score;
    }
    return b.score - a.score || byStock(a, b) || b.product.sold - a.product.sold || a.product.price - b.product.price;
  });
  return ranked;
}

export function matchQuality(ranked: RankedProduct[], hasQuery: boolean): MatchQuality {
  if (!ranked.length) return 'none';
  if (!hasQuery) return 'strong';
  const top = Math.max(...ranked.map((item) => item.score));
  if (top >= 92) return 'exact';
  if (top >= 70) return 'strong';
  return 'partial';
}

/** Nhiều mẫu điểm gần nhau → trợ lý phải hỏi khách xác nhận, không khẳng định. */
export function isAmbiguous(ranked: RankedProduct[]): boolean {
  if (ranked.length < 2) return false;
  const [first, second] = ranked.map((item) => item.score).sort((a, b) => b - a);
  return first < 96 && first - second <= 6;
}

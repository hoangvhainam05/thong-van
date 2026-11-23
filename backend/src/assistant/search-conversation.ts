// Hiểu hội thoại nhiều lượt cho CHẾ ĐỘ TRA CỨU (khi chưa có khóa AI), bằng quy tắc cố định:
// - nhớ danh mục / hãng / khoảng giá / yêu cầu còn hàng của các lượt trước;
// - hiểu câu nối tiếp: "còn LG thì sao", "rẻ hơn", "dưới 10 triệu", "mẫu khác", "hãng khác";
// - hiểu tham chiếu tới thẻ vừa hiện: "mẫu thứ 2", "cái đầu tiên", "nó bảo hành bao lâu", "so sánh 2 mẫu đầu".
// Không suy đoán dữ liệu: mọi câu trả lời lấy từ sản phẩm đọc lại trong database.

import { CatalogProduct, SpecFilter } from './product-ranking';
import { CatalogVocabulary } from './product-catalog.service';
import { CATEGORY_ALIASES } from './product-catalog.service';
import { QUERY_STOPWORDS, isModelLike, normalizeText, tokenize } from './text-normalize';
import { specificationRows } from '../products/product-specs';

export interface ParsedMessage {
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  cheaper: boolean;
  pricier: boolean;
  cheapest: boolean;
  inStock: boolean;
  inverter: boolean;
  otherBrand: boolean;
  otherModel: boolean;
  compare: boolean;
  modelQuery: boolean;
  query?: string;
  specFilters: SpecFilter[];
  topics: DetailTopic[];
  reference: Reference | null;
}

export type DetailTopic = 'price' | 'stock' | 'warranty' | 'install' | 'specs';
export type Reference = { kind: 'index'; indexes: number[] } | { kind: 'all' } | { kind: 'implicit' };

export interface SearchCriteria {
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock: boolean;
  inverter: boolean;
  excludeBrands: string[];
  excludeIds: number[];
  sort?: 'price_asc' | 'price_desc';
  query?: string;
  specFilters: SpecFilter[];
}

export const EMPTY_CRITERIA: SearchCriteria = { inStock: false, inverter: false, excludeBrands: [], excludeIds: [], specFilters: [] };

// Từ nối/đệm thường gặp trong câu hỏi tiếp nối, không phải tên sản phẩm.
const FOLLOWUP_STOPWORDS = new Set([
  ...QUERY_STOPWORDS,
  'thi', 'sao', 'nhi', 'nua', 'khac', 'hon', 're', 'dat', 'nhat', 'duoi', 'tren', 'khoang', 'tam', 'tu', 'den', 'trieu', 'tr',
  'cu', 'nghin', 'ngan', 'het', 'ton', 'kho', 'nao', 'nhung', 'cac', 'may', 'thu', 'dau', 'tien', 'cuoi', 'cung', 'nay',
  'kia', 'no', 'hai', 'ba', 'bon', 'tu', 'nam', 'so', 'sanh', 'giua', 'kem', 'hanh', 'lap', 'dat', 'lau', 'phut', 'thang',
  'thong', 'so', 'ngan', 'sach', 'tai', 'chinh', 'vnd', 'dong', 'd', 'tien', 'cao', 'cap', 'xin', 'thap', 'muc', 'tam',
  'bat', 'ky', 'xem', 'them', 'hay', 'hoac', 'voi', 'va', 'o', 'chi', 'it', 'toi', 'da', 'thieu', 'qua', 'lam', 'gio',
  'inverter', 'hang', 'mau', 'loai', 'nhe', 'ha', 'ban', 'can', 'nao', 'gi', 'oke', 'ok', 'roi', 'vay', 'sao',
  'inch', 'lit', 'l', 'kg', 'hp', 'btu', 'loi', 'ngua', 'nguoi', 'cua', 'truoc',
]);

// Thông số khách nói bằng số + đơn vị trong câu: "55 inch", "trên 300 lít", "9kg", "1.5 HP", "10 lõi".
const SPEC_UNITS: { unit: string; key: string; exact?: boolean }[] = [
  { unit: '(?:inch|in|")', key: 'screen_size_inch', exact: true },
  { unit: '(?:lit|l)', key: 'capacity_liters' },
  { unit: 'kg', key: 'capacity_kg' },
  { unit: 'hp', key: 'horsepower_hp', exact: true },
  { unit: 'btu', key: 'cooling_btu' },
  { unit: 'loi', key: 'filter_stages', exact: true },
];

function parseSpecFilters(text: string): SpecFilter[] {
  const filters: SpecFilter[] = [];
  for (const { unit, key, exact } of SPEC_UNITS) {
    const match = text.match(new RegExp(`\\b(?:(duoi|toi da|tren|tu|it nhat|toi thieu|khoang)\\s+)?(\\d+(?:[.,]\\d+)?)\\s*${unit}(?=\\W|$)`));
    if (!match) continue;
    const value = Number(match[2].replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0) continue;
    const bound = match[1];
    if (bound === 'duoi' || bound === 'toi da') filters.push({ key, max: value });
    else if (bound && bound !== 'khoang') filters.push({ key, min: value });
    else if (exact) filters.push({ key, min: value, max: value });
    else filters.push({ key, min: Math.round(value * 0.85 * 10) / 10, max: Math.round(value * 1.15 * 10) / 10 });
  }
  return filters;
}

const ORDINALS: Record<string, number> = { nhat: 0, '1': 0, hai: 1, '2': 1, ba: 2, '3': 2, tu: 3, '4': 3, nam: 4, '5': 4 };
const COUNT_WORDS: Record<string, number> = { hai: 2, '2': 2, ba: 3, '3': 3, bon: 4, '4': 4, nam: 5, '5': 5 };

/** Gộp nhóm chữ số "12.000.000" / "12,000,000" trước khi bỏ dấu câu. */
function joinDigitGroups(raw: string) {
  return raw
    .replace(/(\d)[.,](?=\d{3}(\D|$))/g, '$1')
    .replace(/(\d)\s*(₫|đ|vnđ|vnd)(?!\p{L})/giu, '$1 '); // "15.000.000đ" → "15000000 "
}

function money(amount: string, unit: string | undefined): number | undefined {
  const value = Number(amount.replace(',', '.'));
  if (!Number.isFinite(value)) return undefined;
  if (unit && /^(trieu|tr|cu)$/.test(unit)) return Math.round(value * 1_000_000);
  if (unit && /^(k|nghin|ngan)$/.test(unit)) return Math.round(value * 1_000);
  return value >= 100_000 ? value : undefined; // số trần nhỏ không phải giá
}

function parsePrice(text: string): { min?: number; max?: number } {
  const amount = '(\\d+(?:[.,]\\d+)?)\\s*(trieu|tr|cu|k|nghin|ngan)?\\b';
  // Duyệt mọi vị trí khớp: số đầu tiên trong câu có thể là thông số ("9.5kg"), không phải giá.
  const each = (pattern: string) => [...text.matchAll(new RegExp(pattern, 'g'))];
  for (const range of each(`\\btu\\s+${amount}\\s*(?:den|toi|-)\\s*${amount}`)) {
    const low = money(range[1], range[2] || range[4]);
    const high = money(range[3], range[4]);
    if (low && high) return { min: Math.min(low, high), max: Math.max(low, high) };
  }
  for (const under of each(`\\b(?:duoi|khong qua|toi da|it hon|nho hon|max)\\s+${amount}`)) {
    const max = money(under[1], under[2]);
    if (max) return { max };
  }
  for (const over of each(`\\b(?:tren|hon|it nhat|toi thieu|tu)\\s+${amount}(?:\\s+tro len)?`)) {
    const min = money(over[1], over[2]);
    if (min) return { min };
  }
  for (const around of each(`(?:^|\\s)${amount}`)) {
    if (!around[2] && Number(around[1]) < 100_000) continue;
    const value = money(around[1], around[2]);
    if (value) return { min: Math.round(value * 0.7), max: Math.round(value * 1.1) };
  }
  return {};
}

function findCategory(text: string, vocab: CatalogVocabulary): string | undefined {
  const padded = ` ${text} `;
  let best: { id: string; length: number } | undefined;
  for (const category of vocab.categories) {
    const phrases = [normalizeText(category.name), normalizeText(category.id), ...(CATEGORY_ALIASES[category.id] || [])];
    for (const phrase of phrases) {
      if (phrase && padded.includes(` ${phrase} `) && (!best || phrase.length > best.length)) best = { id: category.id, length: phrase.length };
    }
  }
  return best?.id;
}

function findBrand(text: string, vocab: CatalogVocabulary): string | undefined {
  const padded = ` ${text} `;
  return vocab.brands
    .map((brand) => ({ brand, phrase: normalizeText(brand) }))
    .filter(({ phrase }) => phrase.length >= 2 && padded.includes(` ${phrase} `))
    .sort((a, b) => b.phrase.length - a.phrase.length)[0]?.brand;
}

export function detectReference(text: string): Reference | null {
  const padded = ` ${text} `;
  const firstN = padded.match(/ (hai|ba|bon|nam|2|3|4|5) (?:mau|cai|chiec|san pham|loai) (?:dau|dau tien|tren)? /);
  if (firstN && / (dau|tren) /.test(firstN[0])) {
    return { kind: 'index', indexes: Array.from({ length: COUNT_WORDS[firstN[1]] }, (_, index) => index) };
  }
  const ordinals = [...padded.matchAll(/ (?:mau|cai|chiec|san pham|loai|so)?\s*(?:thu|so) (nhat|hai|ba|tu|nam|[1-5]) /g)]
    .map((match) => ORDINALS[match[1]]).filter((index) => index != null);
  const pairs = padded.match(/ (?:mau|cai|so) ([1-5]) (?:va|voi) (?:mau |cai |so )?([1-5]) /);
  if (pairs) return { kind: 'index', indexes: [Number(pairs[1]) - 1, Number(pairs[2]) - 1] };
  if (ordinals.length) return { kind: 'index', indexes: [...new Set(ordinals)] };
  if (/ (dau tien|mau dau|cai dau|chiec dau) /.test(padded)) return { kind: 'index', indexes: [0] };
  if (/ (cuoi cung|mau cuoi|cai cuoi) /.test(padded)) return { kind: 'index', indexes: [-1] };
  if (/ (cac|nhung|may|2|hai|ba) (mau|cai|loai|san pham) (nay|tren|do|vua roi) /.test(padded)) return { kind: 'all' };
  if (/ (mau|cai|chiec|san pham|loai) (nay|do|kia|vua roi) | no /.test(padded)) return { kind: 'implicit' };
  return null;
}

export function detectTopics(text: string): DetailTopic[] {
  const topics: DetailTopic[] = [];
  if (/\b(gia|bao nhieu tien|may tien|giam gia|khuyen mai)\b/.test(text)) topics.push('price');
  if (/\b(con hang|het hang|ton kho|con khong|co san|con ko|con k)\b/.test(text)) topics.push('stock');
  if (/\bbao hanh\b/.test(text)) topics.push('warranty');
  if (/\blap dat\b/.test(text)) topics.push('install');
  if (/\b(thong so|dung tich|kich thuoc|cong suat|inverter|bao nhieu lit|may lit|inch|do phan giai|tiet kiem dien|dien nang|so loi|kg)\b/.test(text)) topics.push('specs');
  return topics;
}

/** Như normalizeText nhưng giữ dấu thập phân ("1.5 HP", "9,5 triệu") để đọc số. */
function numericText(raw: string) {
  return joinDigitGroups(raw)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
    .replace(/(\d)[.,](\d)/g, '$1#$2')
    .replace(/[^a-z0-9#"]+/g, ' ')
    .replace(/#/g, '.')
    .trim();
}

export function parseMessage(raw: string, vocab: CatalogVocabulary): ParsedMessage {
  const text = normalizeText(joinDigitGroups(raw));
  const numbers = numericText(raw);
  const price = parsePrice(numbers);
  const category = findCategory(text, vocab);
  const brand = findBrand(text, vocab);
  const tokens = tokenize(text);
  const modelQuery = tokens.some(isModelLike);

  const removable = new Set<string>([
    ...tokenize(category ? vocab.categories.find((item) => item.id === category)?.name : ''),
    ...(category ? (CATEGORY_ALIASES[category] || []).flatMap((alias) => alias.split(' ')) : []),
    ...tokenize(brand),
  ]);
  const leftover = tokens.filter((token) => !removable.has(token) && !FOLLOWUP_STOPWORDS.has(token) && !/^\d+([.,]\d+)?$/.test(token));

  return {
    category,
    brand,
    minPrice: price.min,
    maxPrice: price.max,
    cheaper: /\b(re hon|gia thap hon|thap hon|mem hon|tiet kiem hon)\b/.test(text),
    pricier: /\b(dat hon|cao cap hon|xin hon|tot hon)\b/.test(text),
    cheapest: /\b(re nhat|gia thap nhat)\b/.test(text),
    // "còn hàng không?" là câu hỏi về tình trạng, không phải yêu cầu lọc.
    inStock: /\b(con hang|co san)\b/.test(text) && !/\b(con hang|co san) (khong|ko|k|chua)\b/.test(text),
    inverter: /\binverter\b/.test(text),
    otherBrand: /\b(hang khac|thuong hieu khac)\b/.test(text),
    otherModel: /\b(mau khac|loai khac|cai khac|lua chon khac|mau nao khac)\b/.test(text),
    compare: /\b(so sanh|khac nhau|khac gi|hon kem|nen chon mau nao|chon cai nao)\b/.test(text),
    modelQuery,
    query: leftover.length ? leftover.join(' ') : undefined,
    specFilters: parseSpecFilters(numbers),
    topics: detectTopics(text),
    reference: detectReference(text),
  };
}

/**
 * Tiêu chí hiệu lực của lượt mới = lượt mới ghi đè + thừa hưởng ngữ cảnh khi khách chưa đổi danh mục.
 * shownBefore: các sản phẩm vừa hiện ở lượt trả lời trước (dùng cho "rẻ hơn", "mẫu khác").
 */
export function mergeCriteria(previous: SearchCriteria, current: ParsedMessage, shownBefore: CatalogProduct[]): SearchCriteria {
  if (current.modelQuery && !current.category) {
    return { ...EMPTY_CRITERIA, query: current.query, inStock: current.inStock, specFilters: [] };
  }
  const sameCategory = !current.category || current.category === previous.category;
  const keep = <T>(value: T | undefined, inherited: T | undefined) => (value !== undefined ? value : sameCategory ? inherited : undefined);
  const shownPrices = shownBefore.map((product) => product.price);

  let minPrice = keep(current.minPrice, previous.minPrice);
  let maxPrice = keep(current.maxPrice, previous.maxPrice);
  if (current.minPrice !== undefined || current.maxPrice !== undefined) {
    minPrice = current.minPrice;
    maxPrice = current.maxPrice;
  }
  let sort: SearchCriteria['sort'] = current.cheapest ? 'price_asc' : sameCategory ? previous.sort : undefined;
  if (current.cheaper && shownPrices.length) {
    maxPrice = Math.min(...shownPrices) - 1;
    minPrice = undefined;
    sort = 'price_desc';
  }
  if (current.pricier && shownPrices.length) {
    minPrice = Math.max(...shownPrices) + 1;
    maxPrice = undefined;
    sort = 'price_asc';
  }

  const brand = current.brand ?? (sameCategory && !current.otherBrand ? previous.brand : undefined);
  const excludeBrands = current.otherBrand
    ? [...new Set([...previous.excludeBrands, ...(previous.brand ? [previous.brand] : [])])]
    : sameCategory && !current.brand ? previous.excludeBrands : [];
  const excludeIds = current.otherModel
    ? [...new Set([...previous.excludeIds, ...shownBefore.map((product) => product.id)])]
    : sameCategory ? previous.excludeIds : [];

  return {
    category: current.category ?? previous.category,
    brand,
    minPrice,
    maxPrice,
    inStock: current.inStock || (sameCategory && previous.inStock),
    inverter: current.inverter || (sameCategory && previous.inverter),
    excludeBrands,
    excludeIds,
    sort,
    // Từ khoá tự do chỉ lấy từ lượt hiện tại để câu cũ không làm hẹp kết quả.
    query: current.query,
    // Thông số: lượt mới ghi đè theo từng khóa, giữ các khóa cũ nếu vẫn cùng danh mục.
    specFilters: [
      ...(sameCategory ? previous.specFilters.filter((filter) => !current.specFilters.some((item) => item.key === filter.key)) : []),
      ...current.specFilters,
    ],
  };
}

export function isFollowUp(parsed: ParsedMessage) {
  return !parsed.category && !parsed.modelQuery;
}

export function pickReferenced(reference: Reference, shown: CatalogProduct[]): CatalogProduct[] {
  if (!shown.length) return [];
  if (reference.kind === 'all') return shown;
  // "nó"/"mẫu đó": một thẻ thì là thẻ đó; nhiều thẻ thì trả lời cho tất cả để khách không bị đoán sai.
  if (reference.kind === 'implicit') return shown;
  return reference.indexes
    .map((index) => (index < 0 ? shown[shown.length + index] : shown[index]))
    .filter((product): product is CatalogProduct => Boolean(product));
}

export const vnd = (value: number) => `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ₫`;

function specLine(product: CatalogProduct) {
  const rows = specificationRows(product.category, product.specifications);
  if (!rows.length) return 'Cửa hàng chưa có thông số kỹ thuật cho mẫu này';
  return rows.map((row) => `${row.label}: ${row.display}`).join(' · ');
}

export function productDetailLines(product: CatalogProduct, topics: DetailTopic[]) {
  const all = !topics.length;
  const lines: string[] = [];
  if (all || topics.includes('price')) {
    const discount = product.oldPrice && product.oldPrice > product.price
      ? ` (giảm ${Math.round((1 - product.price / product.oldPrice) * 100)}% từ ${vnd(product.oldPrice)})` : '';
    lines.push(`• Giá: ${vnd(product.price)}${discount}`);
  }
  if (all || topics.includes('stock')) lines.push(`• Tình trạng: ${product.stock > 0 ? 'còn hàng' : 'tạm hết hàng'}`);
  if (all || topics.includes('warranty')) lines.push(`• Bảo hành: ${product.warrantyMonths ? `${product.warrantyMonths} tháng` : 'chưa có thông tin'}`);
  if (all || topics.includes('install')) lines.push(`• Lắp đặt: ${product.installMinutes ? `khoảng ${product.installMinutes} phút, nhân viên lắp khi giao` : 'không cần lắp đặt'}`);
  if (all || topics.includes('specs')) lines.push(`• Thông số: ${specLine(product)}`);
  return lines;
}

export function detailReply(products: CatalogProduct[], topics: DetailTopic[]) {
  return products
    .map((product) => [`${product.name}${product.sku ? ` (${product.sku})` : ''}:`, ...productDetailLines(product, topics)].join('\n'))
    .join('\n\n');
}

export function compareReply(products: CatalogProduct[]) {
  const blocks = products.map((product, index) => [`${index + 1}. ${product.name}`, ...productDetailLines(product, [])].join('\n'));
  const notes: string[] = [];
  const cheapest = [...products].sort((a, b) => a.price - b.price)[0];
  notes.push(`Rẻ nhất: ${cheapest.name} (${vnd(cheapest.price)}).`);
  const warranties = products.map((product) => product.warrantyMonths);
  if (new Set(warranties).size > 1) {
    const longest = [...products].sort((a, b) => b.warrantyMonths - a.warrantyMonths)[0];
    notes.push(`Bảo hành lâu nhất: ${longest.name} (${longest.warrantyMonths} tháng).`);
  }
  if (products.some((product) => !product.specifications)) notes.push('Một số mẫu chưa có thông số kỹ thuật nên chưa so sánh được về cấu hình.');
  return `${blocks.join('\n\n')}\n\n${notes.join(' ')}`;
}

export function describeCriteria(criteria: SearchCriteria, vocab: CatalogVocabulary) {
  const parts: string[] = [];
  if (criteria.category) parts.push(vocab.categories.find((category) => category.id === criteria.category)?.name || criteria.category);
  if (criteria.brand) parts.push(`hãng ${criteria.brand}`);
  if (criteria.excludeBrands.length) parts.push(`khác ${criteria.excludeBrands.join(', ')}`);
  if (criteria.inverter) parts.push('Inverter');
  if (criteria.minPrice !== undefined && criteria.maxPrice !== undefined) parts.push(`từ ${vnd(criteria.minPrice)} đến ${vnd(criteria.maxPrice)}`);
  else if (criteria.maxPrice !== undefined) parts.push(`dưới ${vnd(criteria.maxPrice + (criteria.maxPrice % 1000 === 999 ? 1 : 0))}`);
  else if (criteria.minPrice !== undefined) parts.push(`trên ${vnd(criteria.minPrice - (criteria.minPrice % 1000 === 1 ? 1 : 0))}`);
  if (criteria.inStock) parts.push('còn hàng');
  for (const filter of criteria.specFilters) parts.push(specFilterText(filter));
  if (criteria.query) parts.push(`"${criteria.query}"`);
  return parts.join(' · ');
}

/** Lượt hiện tại có thêm/đổi điều kiện tìm kiếm không (khác với chỉ hỏi chi tiết về mẫu vừa hiện). */
export function hasSearchConstraint(parsed: ParsedMessage) {
  return Boolean(
    parsed.category || parsed.brand || parsed.minPrice !== undefined || parsed.maxPrice !== undefined || parsed.cheaper
    || parsed.pricier || parsed.cheapest || parsed.inStock || parsed.inverter || parsed.otherBrand || parsed.otherModel
    || parsed.modelQuery || parsed.query,
  );
}

/** Câu hỏi về các mẫu vừa hiện ("mẫu thứ 2 bảo hành bao lâu", "so sánh 2 mẫu đầu", "còn hàng không?"). */
export function isAboutShown(parsed: ParsedMessage, shownCount: number) {
  if (!shownCount || !isFollowUp(parsed)) return false;
  if (parsed.reference && parsed.reference.kind !== 'implicit') return true;
  if (parsed.compare && !parsed.brand && !parsed.query) return true;
  return (parsed.reference !== null || parsed.topics.length > 0) && !hasSearchConstraint(parsed);
}

const SPEC_FILTER_LABELS: Record<string, string> = {
  screen_size_inch: 'inch', capacity_liters: 'lít', capacity_kg: 'kg', horsepower_hp: 'HP', cooling_btu: 'BTU', filter_stages: 'lõi',
};

function specFilterText(filter: SpecFilter) {
  const unit = SPEC_FILTER_LABELS[filter.key] || filter.key;
  const n = (value: number) => new Intl.NumberFormat('vi-VN').format(value);
  if (filter.min !== undefined && filter.max !== undefined) return filter.min === filter.max ? `${n(filter.min)} ${unit}` : `${n(filter.min)}–${n(filter.max)} ${unit}`;
  if (filter.min !== undefined) return `từ ${n(filter.min)} ${unit}`;
  if (filter.max !== undefined) return `tối đa ${n(filter.max)} ${unit}`;
  return unit;
}

/**
 * Danh sách thẻ mà câu hỏi đang nhắc tới: lượt gần nhất có thẻ, nhưng nếu khách nói "2 mẫu đầu"/"so sánh"
 * mà lượt gần nhất chỉ còn 1 thẻ (ví dụ vừa hỏi chi tiết một mẫu) thì lùi về danh sách gần nhất đủ thẻ.
 */
export function shownListFor(parsed: ParsedMessage, recentLists: CatalogProduct[][]): CatalogProduct[] {
  const lists = recentLists.filter((list) => list.length);
  if (!lists.length) return [];
  const needed = parsed.reference?.kind === 'index'
    ? Math.max(...parsed.reference.indexes.map((index) => (index < 0 ? 1 : index + 1)))
    : parsed.compare ? 2 : 1;
  return lists.find((list) => list.length >= needed) || lists[0];
}

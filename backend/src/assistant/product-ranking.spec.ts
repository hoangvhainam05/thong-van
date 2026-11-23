import { CatalogProduct, isAmbiguous, matchQuality, rankProducts } from './product-ranking';
import { compactCode, modelCodes, normalizeText } from './text-normalize';
import { resolveCategory } from './product-catalog.service';

const base = { oldPrice: null, warrantyMonths: 24, installMinutes: 30, rating: 4.5, sold: 10, description: null, imageUrl: null, specifications: null, specificationsSource: null };
const catalog: CatalogProduct[] = [
  { ...base, id: 1, sku: 'TV-00001', name: 'Tủ lạnh Samsung Inverter 322 lít RT35K5982S8', brand: 'Samsung', category: 'tu-lanh', categoryName: 'Tủ lạnh', price: 9_990_000, stock: 4 },
  { ...base, id: 2, sku: 'TV-00002', name: 'Tủ lạnh Panasonic Inverter 420 lít NR-BX471GPKV', brand: 'Panasonic', category: 'tu-lanh', categoryName: 'Tủ lạnh', price: 15_490_000, stock: 0 },
  { ...base, id: 3, sku: 'TV-00003', name: 'Smart Tivi LG 4K 55 inch 55UR7550PSC', brand: 'LG', category: 'tivi', categoryName: 'Tivi', price: 11_290_000, stock: 2, description: 'Tivi LG hỗ trợ webOS, HDR10' },
  { ...base, id: 4, sku: 'TV-00004', name: 'Smart Tivi LG 4K 65 inch 65UR7550PSC', brand: 'LG', category: 'tivi', categoryName: 'Tivi', price: 16_990_000, stock: 0 },
  { ...base, id: 5, sku: 'TV-00005', name: 'Máy giặt LG Inverter 9 kg FV1409S4W', brand: 'LG', category: 'may-giat', categoryName: 'Máy giặt', price: 8_490_000, stock: 5 },
];

describe('text normalization', () => {
  test('strips Vietnamese accents, đ and casing', () => {
    expect(normalizeText('Tủ LẠNH  Điện máy')).toBe('tu lanh dien may');
    expect(compactCode('NR-BX471 GPKV')).toBe('nrbx471gpkv');
    expect(modelCodes('tủ lạnh NR-BX471GPKV')).toContain('nrbx471gpkv');
  });
});

describe('rankProducts', () => {
  test('exact model code wins and is reported as exact', () => {
    const ranked = rankProducts(catalog, { query: 'Shop có Samsung RT35K5982S8 không?' });
    expect(ranked[0].product.id).toBe(1);
    expect(matchQuality(ranked, true)).toBe('exact');
  });

  test('matches a model typed with dashes/spaces differently', () => {
    const ranked = rankProducts(catalog, { query: 'nr bx471gpkv' });
    expect(ranked[0].product.id).toBe(2);
    expect(matchQuality(ranked, true)).toBe('exact');
  });

  test('SKU lookup is exact', () => {
    const ranked = rankProducts(catalog, { query: 'tv-00005' });
    expect(ranked[0].product.id).toBe(5);
    expect(ranked[0].score).toBe(100);
  });

  test('accent-free and slightly misspelled names still find candidates', () => {
    const ranked = rankProducts(catalog, { query: 'tu lanh panasonik' });
    expect(ranked[0].product.id).toBe(2);
  });

  test('unknown model does not claim an exact match', () => {
    const ranked = rankProducts(catalog, { query: 'Samsung RT99X0000ZZ' });
    expect(matchQuality(ranked, true)).not.toBe('exact');
    expect(ranked.every((item) => item.score < 92)).toBe(true);
  });

  test('nonsense query returns nothing', () => {
    expect(rankProducts(catalog, { query: 'viết giúp tôi bài thơ' })).toHaveLength(0);
  });

  test('brand filter lists only that brand, in-stock first', () => {
    const ranked = rankProducts(catalog.filter((product) => product.category === 'tivi'), { brand: 'lg' });
    expect(ranked.map((item) => item.product.id)).toEqual([3, 4]);
  });

  test('near-identical models are ambiguous', () => {
    const ranked = rankProducts(catalog, { query: 'tivi LG 4K' });
    expect(isAmbiguous(ranked)).toBe(true);
  });

  test('description keywords only boost, never add products', () => {
    const ranked = rankProducts(catalog, { query: 'tivi LG', keywords: ['webos'] });
    expect(ranked[0].product.id).toBe(3);
    expect(ranked).toHaveLength(2);
  });

  test('price sort', () => {
    const ranked = rankProducts(catalog, { sort: 'price_asc' });
    expect(ranked[0].product.id).toBe(5);
  });
});

describe('spec filters and sorting', () => {
  const fridges: CatalogProduct[] = [
    { ...base, id: 11, sku: 'A', name: 'Tủ lạnh A', brand: 'X', category: 'tu-lanh', categoryName: 'Tủ lạnh', price: 9e6, stock: 1, specifications: { capacity_liters: 250, inverter: true, energy_kwh_per_year: 300 } },
    { ...base, id: 12, sku: 'B', name: 'Tủ lạnh B', brand: 'X', category: 'tu-lanh', categoryName: 'Tủ lạnh', price: 12e6, stock: 1, specifications: { capacity_liters: 360, inverter: true, energy_kwh_per_year: 280 } },
    { ...base, id: 13, sku: 'C', name: 'Tủ lạnh C', brand: 'X', category: 'tu-lanh', categoryName: 'Tủ lạnh', price: 11e6, stock: 1, specifications: { capacity_liters: 400, inverter: false } },
    { ...base, id: 14, sku: 'D', name: 'Tủ lạnh D 500 lít', brand: 'X', category: 'tu-lanh', categoryName: 'Tủ lạnh', price: 15e6, stock: 1 },
  ];

  test('numeric + boolean filters keep only verified matches and count missing data', () => {
    const stats = { missingSpec: 0 };
    const ranked = rankProducts(fridges, { specFilters: [{ key: 'capacity_liters', min: 300 }, { key: 'inverter', equals: true }] }, stats);
    expect(ranked.map((item) => item.product.id)).toEqual([12]);
    expect(stats.missingSpec).toBe(1); // D chỉ có "500 lít" trong tên, không được coi là đạt
  });

  test('spec sort puts products without data last', () => {
    const ranked = rankProducts(fridges, { sort: 'spec_asc', sortSpecKey: 'energy_kwh_per_year' });
    expect(ranked.map((item) => item.product.id).slice(0, 2)).toEqual([12, 11]);
  });
});

describe('resolveCategory', () => {
  const categories = [
    { id: 'tu-lanh', name: 'Tủ lạnh' }, { id: 'tivi', name: 'Tivi' }, { id: 'dieu-hoa', name: 'Điều hoà' }, { id: 'may-giat', name: 'Máy giặt' },
  ];
  test('resolves names, ids and aliases', () => {
    expect(resolveCategory('tủ lạnh', categories)).toEqual(['tu-lanh']);
    expect(resolveCategory('TV', categories)).toEqual(['tivi']);
    expect(resolveCategory('máy lạnh', categories)).toEqual(['dieu-hoa']);
    expect(resolveCategory('may-giat', categories)).toEqual(['may-giat']);
    expect(resolveCategory('xe máy', categories)).toEqual([]);
  });
});

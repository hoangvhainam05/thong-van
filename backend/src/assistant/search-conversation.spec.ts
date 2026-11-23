import { CatalogProduct } from './product-ranking';
import { EMPTY_CRITERIA, SearchCriteria, isAboutShown, mergeCriteria, parseMessage, pickReferenced, shownListFor } from './search-conversation';

const vocab = {
  categories: [
    { id: 'tu-lanh', name: 'Tủ lạnh' }, { id: 'tivi', name: 'Tivi' }, { id: 'dieu-hoa', name: 'Điều hoà' }, { id: 'may-giat', name: 'Máy giặt' },
  ],
  brands: ['Samsung', 'LG', 'Panasonic', 'Lock&Lock'],
};
const product = (id: number, price: number, brand = 'Samsung'): CatalogProduct => ({
  id, sku: `TV-${id}`, name: `Tủ lạnh ${brand} ${id}`, brand, category: 'tu-lanh', categoryName: 'Tủ lạnh', price, oldPrice: null,
  stock: 1, warrantyMonths: 24, installMinutes: 20, rating: 4, sold: 1, description: null, imageUrl: null, specifications: null, specificationsSource: null,
});

/** Chạy lần lượt các câu như một cuộc trò chuyện, trả về tiêu chí hiệu lực sau câu cuối. */
function converse(messages: string[], shownAfterEach: CatalogProduct[][] = []): SearchCriteria {
  let criteria = EMPTY_CRITERIA;
  let shown: CatalogProduct[] = [];
  messages.forEach((message, index) => {
    const parsed = parseMessage(message, vocab);
    if (!isAboutShown(parsed, shown.length)) criteria = mergeCriteria(criteria, parsed, shown);
    shown = shownAfterEach[index] || [];
  });
  return criteria;
}

describe('parseMessage', () => {
  test('category, brand, budget and flags', () => {
    const parsed = parseMessage('Tủ lạnh Samsung dưới 12 triệu còn hàng, có inverter', vocab);
    expect(parsed).toMatchObject({ category: 'tu-lanh', brand: 'Samsung', maxPrice: 12_000_000, inStock: true, inverter: true });
    expect(parsed.query).toBeUndefined();
  });

  test('price formats', () => {
    expect(parseMessage('từ 8 đến 10tr', vocab)).toMatchObject({ minPrice: 8_000_000, maxPrice: 10_000_000 });
    expect(parseMessage('trên 15.000.000đ', vocab)).toMatchObject({ minPrice: 15_000_000 });
    expect(parseMessage('khoảng 12 triệu', vocab)).toMatchObject({ minPrice: 8_400_000, maxPrice: 13_200_000 });
    expect(parseMessage('tủ lạnh 469 lít', vocab).maxPrice).toBeUndefined();
  });

  test('specs said with units, keeping decimals', () => {
    expect(parseMessage('còn tivi 55 inch thì sao', vocab)).toMatchObject({ category: 'tivi', specFilters: [{ key: 'screen_size_inch', min: 55, max: 55 }] });
    expect(parseMessage('tivi 55 inch', vocab).query).toBeUndefined();
    expect(parseMessage('tủ lạnh trên 300 lít', vocab).specFilters).toEqual([{ key: 'capacity_liters', min: 300 }]);
    expect(parseMessage('điều hoà 1.5 HP', vocab).specFilters).toEqual([{ key: 'horsepower_hp', min: 1.5, max: 1.5 }]);
    expect(parseMessage('máy giặt 9,5kg tầm 9,5 triệu', vocab)).toMatchObject({
      specFilters: [{ key: 'capacity_kg', min: 8.1, max: 10.9 }], minPrice: 6_650_000, maxPrice: 10_450_000,
    });
  });

  test('references to cards just shown', () => {
    expect(parseMessage('mẫu thứ 2 bảo hành bao lâu?', vocab)).toMatchObject({ reference: { kind: 'index', indexes: [1] }, topics: ['warranty'] });
    expect(parseMessage('so sánh 2 mẫu đầu', vocab)).toMatchObject({ compare: true, reference: { kind: 'index', indexes: [0, 1] } });
    expect(parseMessage('cái cuối cùng giá bao nhiêu', vocab).reference).toEqual({ kind: 'index', indexes: [-1] });
    expect(parseMessage('nó còn hàng không', vocab)).toMatchObject({ reference: { kind: 'implicit' }, inStock: false, topics: ['stock'] });
  });
});

describe('multi-turn context', () => {
  test('"còn LG thì sao?" keeps the category and budget', () => {
    expect(converse(['tủ lạnh dưới 12 triệu', 'còn LG thì sao?'])).toMatchObject({ category: 'tu-lanh', brand: 'LG', maxPrice: 12_000_000, query: undefined });
  });

  test('"rẻ hơn" is relative to the cards just shown', () => {
    const shown = [product(1, 13_000_000), product(2, 11_000_000)];
    expect(converse(['tủ lạnh samsung', 'có mẫu nào rẻ hơn không'], [shown])).toMatchObject({ category: 'tu-lanh', brand: 'Samsung', maxPrice: 10_999_999, sort: 'price_desc' });
  });

  test('"hãng khác" drops and excludes the previous brand; "mẫu khác" excludes shown cards', () => {
    expect(converse(['tủ lạnh samsung', 'hãng khác'])).toMatchObject({ brand: undefined, excludeBrands: ['Samsung'], category: 'tu-lanh' });
    expect(converse(['tủ lạnh', 'mẫu khác'], [[product(1, 9e6), product(2, 8e6)]]).excludeIds).toEqual([1, 2]);
  });

  test('a new category resets brand and budget', () => {
    expect(converse(['tủ lạnh LG dưới 10 triệu', 'xem tivi'])).toMatchObject({ category: 'tivi', brand: undefined, maxPrice: undefined });
  });

  test('a detail question about a shown card does not change the search context', () => {
    const shown = [product(1, 9e6), product(2, 8e6)];
    expect(converse(['tủ lạnh samsung', 'mẫu thứ 2 bảo hành bao lâu', 'còn hàng LG không'], [shown, shown]))
      .toMatchObject({ category: 'tu-lanh', brand: 'LG' });
  });

  test('a model code starts a fresh lookup', () => {
    const criteria = converse(['tủ lạnh samsung dưới 10 triệu', 'còn RT35K5982S8 không']);
    expect([criteria.category, criteria.brand, criteria.maxPrice, criteria.query]).toEqual([undefined, undefined, undefined, 'rt35k5982s8']);
  });

  test('spec filters carry over within the same category and reset on a new one', () => {
    expect(converse(['tủ lạnh trên 300 lít', 'còn Samsung không']).specFilters).toEqual([{ key: 'capacity_liters', min: 300 }]);
    expect(converse(['tủ lạnh trên 300 lít', 'xem tivi']).specFilters).toEqual([]);
  });

  test('references fall back to the latest list that has enough cards', () => {
    const list = [product(1, 1), product(2, 2), product(3, 3)];
    const single = [product(2, 2)];
    expect(shownListFor(parseMessage('so sánh 2 mẫu đầu', vocab), [single, list])).toBe(list);
    expect(shownListFor(parseMessage('nó còn hàng không', vocab), [single, list])).toBe(single);
    expect(shownListFor(parseMessage('mẫu thứ 3', vocab), [[], list])).toBe(list);
  });

  test('pickReferenced', () => {
    const shown = [product(1, 1), product(2, 2), product(3, 3)];
    expect(pickReferenced({ kind: 'index', indexes: [1, -1] }, shown).map((item) => item.id)).toEqual([2, 3]);
    expect(pickReferenced({ kind: 'index', indexes: [7] }, shown)).toEqual([]);
    expect(pickReferenced({ kind: 'implicit' }, shown)).toHaveLength(3);
  });
});

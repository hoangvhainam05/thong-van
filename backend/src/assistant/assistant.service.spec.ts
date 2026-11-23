import Anthropic from '@anthropic-ai/sdk';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { AssistantService, sanitizeTurns } from './assistant.service';

const fridge = {
  id: 7, sku: 'TV-00007', name: 'Tủ lạnh Samsung RT35K5982S8', brand: 'Samsung', category: 'tu-lanh', categoryName: 'Tủ lạnh',
  price: 9_990_000, oldPrice: 11_000_000, stock: 3, warrantyMonths: 24, installMinutes: 20, rating: 4.6, sold: 12, description: null, imageUrl: 'https://img/7.jpg', specifications: { capacity_liters: 322, inverter: true }, specificationsSource: null,
};

const fridgeLg = { ...fridge, id: 8, sku: 'TV-00008', name: 'Tủ lạnh LG GN-B222', brand: 'LG', price: 7_490_000, oldPrice: null, warrantyMonths: 36, specifications: null };

function makeCatalog() {
  return {
    searchProducts: jest.fn().mockResolvedValue({ match_quality: 'exact', ambiguous: false, total_matched: 1, products: [{ id: 7, name: fridge.name }], note: '' }),
    getProductsByIds: jest.fn().mockImplementation(async (ids: number[]) => ids.map((id) => ({ 7: fridge, 8: fridgeLg } as Record<number, unknown>)[id]).filter(Boolean)),
    vocabulary: jest.fn().mockResolvedValue({ categories: [{ id: 'tu-lanh', name: 'Tủ lạnh' }], brands: ['Samsung', 'LG'] }),
    getProductsByIdsTool: jest.fn(),
    getStorePolicies: jest.fn(),
  };
}

function makeService(catalog: ReturnType<typeof makeCatalog>, create?: jest.Mock) {
  const config = { get: (key: string, fallback: unknown) => (key === 'assistant.enabled' ? false : fallback) };
  const service = new AssistantService(catalog as never, config as never);
  if (create) (service as unknown as { client: unknown }).client = { beta: { messages: { create } } };
  return service;
}

const toolUse = {
  stop_reason: 'tool_use',
  content: [{ type: 'tool_use', id: 'tu_1', name: 'search_products', input: { query: 'RT35K5982S8', brand: 'Samsung' } }],
  usage: {},
};
const final = (body: object) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(body) }], usage: {} });

describe('AssistantService', () => {
  test('runs tools, then builds cards only from products the tools returned, re-read from the database', async () => {
    const catalog = makeCatalog();
    const create = jest.fn()
      .mockResolvedValueOnce(toolUse)
      .mockResolvedValueOnce(final({ reply: 'Có mẫu này.', product_ids: [7, 999], intent: 'product_lookup', needs_clarification: false, handoff_suggested: false }));
    const result = await makeService(catalog, create).chat([{ role: 'user', content: 'Có Samsung RT35K5982S8 không?' }]);

    expect(catalog.searchProducts).toHaveBeenCalledWith(expect.objectContaining({ query: 'RT35K5982S8', brand: 'Samsung' }));
    expect(catalog.getProductsByIds).toHaveBeenLastCalledWith([7]); // 999 bị loại vì công cụ không trả về
    expect(result.products).toEqual([expect.objectContaining({ id: 7, price: 9_990_000, oldPrice: 11_000_000, inStock: true, url: '/products/7', specs: [{ label: 'Dung tích tổng', display: '322 lít' }, { label: 'Công nghệ Inverter', display: 'Công nghệ Inverter' }] })]);
    expect(result.mode).toBe('ai');
    expect(result.intent).toBe('product_lookup');

    const secondCall = create.mock.calls[1][0];
    expect(secondCall.messages.at(-1).content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'tu_1' });
    expect(secondCall.fallbacks).toBe('default');
    expect(secondCall.output_config.format.type).toBe('json_schema');
  });

  test('a refusal becomes a polite in-scope redirect', async () => {
    const create = jest.fn().mockResolvedValue({ stop_reason: 'refusal', content: [], usage: {} });
    const result = await makeService(makeCatalog(), create).chat([{ role: 'user', content: 'abc' }]);
    expect(result.intent).toBe('out_of_scope');
    expect(result.products).toEqual([]);
  });

  test('AI failure surfaces a Vietnamese 503 so the UI can offer retry / staff', async () => {
    const create = jest.fn().mockRejectedValue(new Anthropic.APIConnectionError({ message: 'down' }));
    await expect(makeService(makeCatalog(), create).chat([{ role: 'user', content: 'tủ lạnh' }])).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  test('without an API key it answers from a direct database search', async () => {
    const catalog = makeCatalog();
    const result = await makeService(catalog).chat([{ role: 'user', content: 'RT35K5982S8' }]);
    expect(result.mode).toBe('search');
    expect(result.products.map((product) => product.id)).toEqual([7]);
  });
});

describe('sanitizeTurns', () => {
  test('drops leading assistant turns, merges repeats and trims long input', () => {
    const turns = sanitizeTurns([
      { role: 'assistant', content: 'Xin chào' },
      { role: 'user', content: 'a' },
      { role: 'user', content: 'x'.repeat(5000) },
    ]);
    expect(turns).toHaveLength(1);
    expect(turns[0].role).toBe('user');
    expect(turns[0].content.length).toBeLessThanOrEqual(802);
  });

  test('requires the last turn to be the customer', () => {
    expect(() => sanitizeTurns([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }])).toThrow(BadRequestException);
  });
});

describe('multi-turn memory', () => {
  const shownTwo = [
    { role: 'user' as const, content: 'tủ lạnh' },
    { role: 'assistant' as const, content: 'Đây là 2 mẫu:', productIds: [7, 8] },
  ];

  test('search mode answers "mẫu thứ 2" from the cards shown in the previous turn', async () => {
    const catalog = makeCatalog();
    const result = await makeService(catalog).chat([...shownTwo, { role: 'user', content: 'mẫu thứ 2 bảo hành bao lâu?' }]);
    expect(catalog.searchProducts).not.toHaveBeenCalled();
    expect(result.reply).toContain('Tủ lạnh LG GN-B222');
    expect(result.reply).toContain('Bảo hành: 36 tháng');
    expect(result.reply).not.toContain('Giá');
    expect(result.products.map((product) => product.id)).toEqual([8]);
  });

  test('search mode keeps the category when the customer only changes the brand', async () => {
    const catalog = makeCatalog();
    await makeService(catalog).chat([
      { role: 'user', content: 'tủ lạnh dưới 12 triệu' },
      { role: 'assistant', content: 'Đây là các mẫu:', productIds: [7] },
      { role: 'user', content: 'còn LG thì sao?' },
    ]);
    expect(catalog.searchProducts).toHaveBeenCalledWith(expect.objectContaining({ category: 'tu-lanh', brand: 'LG', max_price: 12_000_000 }));
  });

  test('search mode says when nothing is cheaper than the cheapest card just shown', async () => {
    const catalog = makeCatalog();
    catalog.searchProducts.mockResolvedValue({ match_quality: 'strong', total_matched: 0, products: [], note: '' });
    const result = await makeService(catalog).chat([...shownTwo, { role: 'user', content: 'có mẫu nào rẻ hơn không' }]);
    expect(catalog.searchProducts).toHaveBeenCalledWith(expect.objectContaining({ category: 'tu-lanh', max_price: 7_489_999 }));
    expect(result.reply).toContain('Tủ lạnh LG GN-B222 đang là mẫu rẻ nhất, giá 7.490.000 ₫');
    expect(result.products.map((product) => product.id)).toEqual([8]);
  });

  test('search mode compares the shown cards', async () => {
    const result = await makeService(makeCatalog()).chat([...shownTwo, { role: 'user', content: 'so sánh 2 mẫu này' }]);
    expect(result.intent).toBe('product_compare');
    expect(result.reply).toContain('Rẻ nhất: Tủ lạnh LG GN-B222');
  });

  test('AI mode tells the model which cards were shown and lets it re-show them', async () => {
    const create = jest.fn().mockResolvedValue(final({ reply: 'Mẫu thứ 2 là LG.', product_ids: [8], intent: 'product_lookup', needs_clarification: false, handoff_suggested: false }));
    const result = await makeService(makeCatalog(), create).chat([...shownTwo, { role: 'user', content: 'mẫu thứ 2 thế nào?' }]);
    const sent = create.mock.calls[0][0].messages;
    expect(sent).toHaveLength(3);
    expect(sent[1].content).toContain('[Thẻ sản phẩm đã hiển thị cho khách ở lượt này, theo thứ tự: 1. id 7 — Tủ lạnh Samsung RT35K5982S8 (TV-00007); 2. id 8 — Tủ lạnh LG GN-B222 (TV-00008)]');
    expect(result.products.map((product) => product.id)).toEqual([8]);
  });
});


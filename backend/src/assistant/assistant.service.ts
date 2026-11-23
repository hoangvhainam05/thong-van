import Anthropic from '@anthropic-ai/sdk';
import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { CatalogProduct } from './product-ranking';
import { MAX_IDS_PER_LOOKUP, ProductCatalogService, SearchProductsInput } from './product-catalog.service';
import { RESPONSE_SCHEMA, SYSTEM_PROMPT, TOOLS } from './assistant.prompt';
import { specificationRows } from '../products/product-specs';
import {
  EMPTY_CRITERIA, SearchCriteria, compareReply, describeCriteria, detailReply, isAboutShown, mergeCriteria, parseMessage, pickReferenced,
  shownListFor, vnd,
} from './search-conversation';

export type AssistantIntent =
  | 'product_lookup' | 'catalog_search' | 'product_advice' | 'product_compare'
  | 'store_policy' | 'order_support' | 'out_of_scope';

/** productIds: các thẻ sản phẩm đã hiện ở lượt trả lời đó — để hiểu "mẫu thứ 2", "rẻ hơn"... */
export interface ChatTurn { role: 'user' | 'assistant'; content: string; productIds?: number[] }

export interface ProductCard {
  id: number;
  sku: string | null;
  name: string;
  brand: string | null;
  category: string;
  price: number;
  oldPrice: number | null;
  inStock: boolean;
  warrantyMonths: number | null;
  imageUrl: string | null;
  url: string;
  specs: { label: string; display: string }[];
}

export interface AssistantReply {
  requestId: string;
  mode: 'ai' | 'search';
  reply: string;
  products: ProductCard[];
  intent: AssistantIntent;
  needsClarification: boolean;
  handoffSuggested: boolean;
}

export const MAX_HISTORY_TURNS = 12;
export const MAX_USER_CHARS = 800;
const MAX_ASSISTANT_CHARS = 2000;
const MAX_TOOL_ROUNDS = 4;
const MAX_CARDS = 5;
const MAX_HISTORY_PRODUCTS = 60;
const INTENTS = new Set(RESPONSE_SCHEMA.properties.intent.enum);

@Injectable()
export class AssistantService {
  private readonly logger = new Logger('Assistant');
  private readonly client: Anthropic | null;
  private readonly model: string;
  private readonly effort: 'low' | 'medium' | 'high';

  constructor(private readonly catalog: ProductCatalogService, config: ConfigService) {
    const enabled = config.get<boolean>('assistant.enabled', false);
    this.client = enabled ? new Anthropic({ timeout: 45_000, maxRetries: 1 }) : null;
    this.model = config.get<string>('assistant.model', 'claude-opus-5-5');
    this.effort = config.get<'low' | 'medium' | 'high'>('assistant.effort', 'low');
  }

  get aiEnabled() { return Boolean(this.client); }

  async chat(rawTurns: ChatTurn[]): Promise<AssistantReply> {
    const turns = sanitizeTurns(rawTurns);
    const requestId = randomUUID();
    const started = Date.now();
    // Đọc lại (từ DB) các sản phẩm đã hiện ở những lượt trước để cả hai chế độ hiểu câu nối tiếp.
    const historyProducts = new Map(
      (await this.catalog.getProductsByIds(turns.flatMap((turn) => turn.productIds || []), MAX_HISTORY_PRODUCTS))
        .map((product) => [product.id, product]),
    );
    if (!this.client) return this.searchOnlyReply(requestId, turns, historyProducts);

    const messages: Anthropic.Beta.BetaMessageParam[] = turns.map((turn) => ({
      role: turn.role,
      content: turn.role === 'assistant' ? withShownProducts(turn, historyProducts) : turn.content,
    }));
    // Sản phẩm từ lượt trước đã được xác minh còn bán, nên được phép hiện lại thành thẻ.
    const seenIds = new Set<number>(historyProducts.keys());
    const toolsCalled: string[] = [];
    let candidates = 0;

    try {
      for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
        const response = await this.client.beta.messages.create({
          model: this.model,
          max_tokens: 8000,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
          tools: TOOLS,
          // Lượt cuối: buộc trả lời bằng dữ liệu đã có, không gọi thêm công cụ.
          ...(round === MAX_TOOL_ROUNDS ? { tool_choice: { type: 'none' as const } } : {}),
          output_config: { effort: this.effort, format: { type: 'json_schema', schema: RESPONSE_SCHEMA } },
          messages,
        });

        if (response.stop_reason === 'refusal') {
          this.log({ requestId, outcome: 'refusal', toolsCalled, candidates, ms: Date.now() - started });
          return refusalReply(requestId);
        }

        const toolUses = response.content.filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === 'tool_use');
        if (response.stop_reason === 'tool_use' && toolUses.length) {
          messages.push({ role: 'assistant', content: response.content });
          const results = await Promise.all(toolUses.map(async (toolUse): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
            toolsCalled.push(toolUse.name);
            try {
              const output = await this.runTool(toolUse.name, toolUse.input, seenIds);
              if ('products' in output && Array.isArray(output.products)) candidates += output.products.length;
              return { type: 'tool_result', tool_use_id: toolUse.id, content: JSON.stringify(output) };
            } catch (error) {
              this.logger.warn(`[${requestId}] tool ${toolUse.name} failed: ${(error as Error).message}`);
              return { type: 'tool_result', tool_use_id: toolUse.id, is_error: true, content: 'Công cụ tra cứu tạm lỗi. Không được đoán dữ liệu; hãy báo khách thử lại hoặc chuyển nhân viên.' };
            }
          }));
          messages.push({ role: 'user', content: results });
          continue;
        }

        if (response.stop_reason === 'max_tokens') throw new Error('max_tokens');
        const text = response.content.filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text').map((block) => block.text).join('');
        const parsed = parseFinal(text);
        const products = await this.cardsFor(parsed.productIds.filter((id) => seenIds.has(id)));
        this.log({
          requestId, outcome: 'ok', intent: parsed.intent, toolsCalled, candidates, cards: products.length,
          ms: Date.now() - started, usage: response.usage,
        });
        return {
          requestId,
          mode: 'ai',
          reply: parsed.reply,
          products,
          intent: parsed.intent,
          needsClarification: parsed.needsClarification,
          handoffSuggested: parsed.handoffSuggested,
        };
      }
      throw new Error('tool loop limit');
    } catch (error) {
      this.log({ requestId, outcome: 'error', error: errorKind(error), toolsCalled, ms: Date.now() - started });
      if (error instanceof Anthropic.RateLimitError) {
        throw new ServiceUnavailableException('Trợ lý tư vấn đang quá tải. Bạn thử lại sau ít phút hoặc chat với nhân viên nhé.');
      }
      throw new ServiceUnavailableException('Trợ lý tư vấn tạm thời chưa trả lời được. Bạn thử lại hoặc chat với nhân viên nhé.');
    }
  }

  private async runTool(name: string, input: unknown, seenIds: Set<number>) {
    const args = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
    if (name === 'search_products') {
      const result = await this.catalog.searchProducts(sanitizeSearch(args));
      result.products.forEach((product) => seenIds.add(product.id));
      return result;
    }
    if (name === 'get_products_by_ids') {
      const ids = Array.isArray(args.product_ids) ? args.product_ids.map(Number).filter(Number.isInteger).slice(0, MAX_IDS_PER_LOOKUP) : [];
      const result = await this.catalog.getProductsByIdsTool(ids);
      result.products.forEach((product) => seenIds.add(product.id));
      return result;
    }
    if (name === 'get_store_policies') return this.catalog.getStorePolicies();
    throw new Error(`unknown tool ${name}`);
  }

  /** Thẻ sản phẩm luôn đọc lại từ DB theo ID — giá, ảnh, tồn kho không bao giờ lấy từ mô hình. */
  private async cardsFor(ids: number[]): Promise<ProductCard[]> {
    const products = await this.catalog.getProductsByIds(ids.slice(0, MAX_CARDS));
    return products.map(toCard);
  }

  /**
   * Chế độ dự phòng khi chưa cấu hình khóa AI: tra cứu database theo NGỮ CẢNH cả cuộc trò chuyện
   * (danh mục/hãng/giá đã nói trước đó, các thẻ vừa hiện), trả lời bằng dữ liệu đọc lại từ DB.
   */
  private async searchOnlyReply(requestId: string, turns: ChatTurn[], historyProducts: Map<number, CatalogProduct>): Promise<AssistantReply> {
    const vocab = await this.catalog.vocabulary();
    const shownIn = (turn: ChatTurn) => (turn.productIds || []).map((id) => historyProducts.get(id)).filter((product): product is CatalogProduct => Boolean(product));

    let criteria: SearchCriteria = EMPTY_CRITERIA;
    let shown: CatalogProduct[] = [];
    const recentLists: CatalogProduct[][] = []; // mới nhất trước
    for (const turn of turns.slice(0, -1)) {
      if (turn.role === 'assistant') {
        shown = shownIn(turn);
        if (shown.length) recentLists.unshift(shown);
        continue;
      }
      const parsed = parseMessage(turn.content, vocab);
      if (!isAboutShown(parsed, recentLists[0]?.length || 0)) criteria = mergeCriteria(criteria, parsed, shown);
    }

    const parsed = parseMessage(turns.at(-1)!.content, vocab);
    // Lượt trước không có thẻ (ví dụ không tìm thấy) thì "mẫu thứ 2"/"so sánh" nhắc tới danh sách gần nhất còn thẻ.
    const referable = shownListFor(parsed, recentLists);
    const reply = (text: string, products: CatalogProduct[], extra: Partial<AssistantReply> = {}): AssistantReply => ({
      requestId, mode: 'search', reply: text, products: products.slice(0, MAX_CARDS).map(toCard),
      intent: 'catalog_search', needsClarification: false, handoffSuggested: false, ...extra,
    });

    // 1) Hỏi tiếp về các mẫu vừa hiện.
    if (isAboutShown(parsed, referable.length)) {
      const targets = parsed.reference ? pickReferenced(parsed.reference, referable)
        : parsed.compare ? referable.slice(0, 3) : referable;
      if (!targets.length) {
        return reply(`Danh sách gần nhất chỉ có ${referable.length} mẫu. Bạn muốn hỏi mẫu nào (ví dụ "mẫu thứ 1")?`, referable, { needsClarification: true });
      }
      const fresh = await this.catalog.getProductsByIds(targets.map((product) => product.id), MAX_CARDS);
      this.log({ requestId, outcome: 'search_only', kind: parsed.compare ? 'compare' : 'detail', cards: fresh.length });
      if (!fresh.length) return reply('Các mẫu này hiện không còn được bán. Bạn muốn mình tìm mẫu tương tự không?', []);
      if (parsed.compare && fresh.length >= 2) return reply(compareReply(fresh), fresh, { intent: 'product_compare' });
      return reply(detailReply(fresh, parsed.topics), fresh, { intent: 'product_lookup' });
    }

    // 2) Tìm mới hoặc thu hẹp/đổi điều kiện dựa trên ngữ cảnh.
    const effective = mergeCriteria(criteria, parsed, shown);
    if (!effective.category && !effective.brand && !effective.query && effective.minPrice === undefined && effective.maxPrice === undefined && !effective.specFilters.length) {
      return reply('Bạn đang tìm loại sản phẩm nào? Ví dụ: "tủ lạnh Samsung dưới 12 triệu", "máy giặt cửa trước", hoặc nhập mã model.', [], { needsClarification: true });
    }
    const search = (withQuery: boolean, withPrice = true) => this.catalog.searchProducts({
      query: withQuery ? effective.query : undefined,
      category: effective.category,
      brand: effective.brand,
      min_price: withPrice ? effective.minPrice : undefined,
      max_price: withPrice ? effective.maxPrice : undefined,
      in_stock_only: effective.inStock,
      spec_filters: [...effective.specFilters, ...(effective.inverter ? [{ key: 'inverter', equals: true }] : [])],
      sort: effective.sort,
      exclude_brands: effective.excludeBrands,
      exclude_ids: effective.excludeIds,
      limit: MAX_CARDS,
    });
    let result = await search(true);
    // Từ thừa trong câu nối tiếp ("thì sao nhỉ") không được làm rỗng kết quả khi đã có danh mục/hãng.
    if (!result.products.length && effective.query && (effective.category || effective.brand)) result = await search(false);
    const products = await this.catalog.getProductsByIds(result.products.map((product) => product.id), MAX_CARDS);
    const description = describeCriteria(effective, vocab);
    const missingSpec = 'excluded_missing_spec' in result ? Number(result.excluded_missing_spec || 0) : 0;
    this.log({ requestId, outcome: 'search_only', kind: 'search', quality: result.match_quality, cards: products.length });

    if (!products.length && (parsed.cheaper || parsed.pricier) && shown.length) {
      // "Rẻ hơn"/"đắt hơn" mà không còn mẫu nào: mẫu rẻ/đắt nhất vừa xem đã là giới hạn.
      const edge = [...shown].sort((a, b) => (parsed.cheaper ? a.price - b.price : b.price - a.price))[0];
      const [fresh] = await this.catalog.getProductsByIds([edge.id], 1);
      const withoutPrice = describeCriteria({ ...effective, minPrice: undefined, maxPrice: undefined }, vocab);
      if (fresh) {
        return reply(
          `Không còn mẫu nào ${parsed.cheaper ? 'rẻ' : 'đắt'} hơn theo yêu cầu (${withoutPrice}). ${fresh.name} đang là mẫu ${parsed.cheaper ? 'rẻ' : 'cao cấp'} nhất, giá ${vnd(fresh.price)}.`,
          [fresh],
        );
      }
    }
    if (!products.length) {
      // Gợi ý khi chỉ vì khoảng giá mà không còn mẫu nào.
      if (effective.minPrice !== undefined || effective.maxPrice !== undefined) {
        const relaxed = await search(false, false);
        const alternatives = await this.catalog.getProductsByIds(relaxed.products.map((product) => product.id), MAX_CARDS);
        if (alternatives.length) {
          return reply(
            `Không có mẫu nào theo yêu cầu (${description}). Nếu bỏ giới hạn giá thì có ${relaxed.total_matched} mẫu, ví dụ:`,
            alternatives,
          );
        }
      }
      return reply(
        `Hiện chưa có sản phẩm đang bán theo yêu cầu: ${description}. Bạn thử nới khoảng giá, đổi hãng hoặc chat với nhân viên nhé.`,
        [], { handoffSuggested: true },
      );
    }
    const modelLookup = parsed.modelQuery && !parsed.category;
    let text: string;
    if (modelLookup && result.match_quality === 'exact') text = 'Mình tìm thấy đúng mẫu bạn hỏi trong danh mục đang bán:';
    else if (modelLookup || result.match_quality === 'partial') text = 'Mình chưa thấy đúng mẫu bạn hỏi. Đây là các sản phẩm gần giống nhất — bạn kiểm tra lại giúp mình nhé:';
    else text = `Theo yêu cầu (${description}), có ${result.total_matched} mẫu đang bán${result.total_matched > products.length ? `, đây là ${products.length} mẫu phù hợp nhất` : ''}:`;
    if (missingSpec) text += `\n(${missingSpec} mẫu khác chưa có thông số này trong dữ liệu nên chưa được liệt kê.)`;
    return reply(text, products);
  }

  private log(event: Record<string, unknown>) {
    // Không ghi nội dung hội thoại hay khóa API; chỉ số liệu vận hành.
    this.logger.log(JSON.stringify(event));
  }
}

export function sanitizeTurns(raw: ChatTurn[]): ChatTurn[] {
  const turns = (Array.isArray(raw) ? raw : [])
    .filter((turn) => turn && (turn.role === 'user' || turn.role === 'assistant') && typeof turn.content === 'string')
    .map((turn): ChatTurn => ({
      role: turn.role,
      content: turn.content.trim().slice(0, turn.role === 'user' ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS),
      ...(turn.role === 'assistant' && Array.isArray(turn.productIds)
        ? { productIds: [...new Set(turn.productIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))].slice(0, 10) }
        : {}),
    }))
    .filter((turn) => turn.content);
  const recent = turns.slice(-MAX_HISTORY_TURNS);
  while (recent.length && recent[0].role !== 'user') recent.shift();
  const last = recent.at(-1);
  if (!last || last.role !== 'user') throw new BadRequestException('Vui lòng nhập câu hỏi.');
  // Gộp các lượt liên tiếp cùng vai trò để luôn xen kẽ user/assistant.
  return recent.reduce<ChatTurn[]>((merged, turn) => {
    const previous = merged.at(-1);
    if (previous && previous.role === turn.role) {
      previous.content += `\n${turn.content}`;
      if (turn.productIds?.length) previous.productIds = [...(previous.productIds || []), ...turn.productIds];
    } else merged.push({ ...turn });
    return merged;
  }, []);
}

export function sanitizeSearch(args: Record<string, unknown>): SearchProductsInput {
  const text = (value: unknown, max = 120) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined);
  const money = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e11 ? value : undefined);
  const sorts = ['relevance', 'price_asc', 'price_desc', 'rating', 'spec_asc', 'spec_desc'] as const;
  const specFilters = Array.isArray(args.spec_filters)
    ? args.spec_filters
      .filter((filter): filter is Record<string, unknown> => Boolean(filter) && typeof filter === 'object')
      .map((filter) => ({
        key: text(filter.key, 60) || '',
        min: typeof filter.min === 'number' && Number.isFinite(filter.min) ? filter.min : undefined,
        max: typeof filter.max === 'number' && Number.isFinite(filter.max) ? filter.max : undefined,
        equals: ['string', 'number', 'boolean'].includes(typeof filter.equals) ? (filter.equals as string | number | boolean) : undefined,
      }))
      .filter((filter) => filter.key)
      .slice(0, 5)
    : undefined;
  return {
    query: text(args.query, 160),
    brand: text(args.brand, 60),
    category: text(args.category, 60),
    min_price: money(args.min_price),
    max_price: money(args.max_price),
    in_stock_only: args.in_stock_only === true,
    keywords: Array.isArray(args.keywords) ? args.keywords.map((keyword) => text(keyword, 40)).filter((keyword): keyword is string => Boolean(keyword)).slice(0, 6) : undefined,
    spec_filters: specFilters?.length ? specFilters : undefined,
    sort: sorts.includes(args.sort as (typeof sorts)[number]) ? (args.sort as SearchProductsInput['sort']) : undefined,
    sort_spec_key: text(args.sort_spec_key, 60),
    limit: typeof args.limit === 'number' ? args.limit : undefined,
  };
}

export function parseFinal(text: string) {
  let data: Record<string, unknown>;
  try { data = JSON.parse(text); } catch { throw new Error('invalid_final_json'); }
  const reply = typeof data.reply === 'string' ? data.reply.trim() : '';
  if (!reply) throw new Error('empty_reply');
  const intent = INTENTS.has(data.intent as never) ? (data.intent as AssistantIntent) : 'catalog_search';
  return {
    reply,
    intent,
    productIds: Array.isArray(data.product_ids) ? [...new Set(data.product_ids.map(Number).filter(Number.isInteger))] : [],
    needsClarification: data.needs_clarification === true,
    handoffSuggested: data.handoff_suggested === true,
  };
}

export function toCard(product: CatalogProduct): ProductCard {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    brand: product.brand,
    category: product.categoryName,
    price: product.price,
    oldPrice: product.oldPrice && product.oldPrice > product.price ? product.oldPrice : null,
    inStock: product.stock > 0,
    warrantyMonths: product.warrantyMonths || null,
    imageUrl: product.imageUrl,
    url: `/products/${product.id}`,
    // Chip trên thẻ: thông số Có/Không hiện tên tính năng ("Công nghệ Inverter"), bỏ các mục "Không".
    specs: specificationRows(product.category, product.specifications)
      .filter((row) => row.value !== false)
      .slice(0, 4)
      .map(({ label, display, value }) => ({ label, display: typeof value === 'boolean' ? label : display })),
  };
}

function refusalReply(requestId: string): AssistantReply {
  return {
    requestId,
    mode: 'ai',
    reply: 'Mình là trợ lý mua sắm của Thông Vân, có thể giúp bạn tìm và so sánh sản phẩm hoặc kiểm tra thông tin cửa hàng. Bạn đang quan tâm sản phẩm nào?',
    products: [],
    intent: 'out_of_scope',
    needsClarification: false,
    handoffSuggested: false,
  };
}

function errorKind(error: unknown) {
  if (error instanceof Anthropic.APIError) return `api_${error.status ?? 'connection'}`;
  return (error as Error)?.message || 'unknown';
}

/**
 * Lượt trả lời cũ + danh sách thẻ đã hiện (tên/SKU đọc lại từ DB, không kèm giá) để mô hình hiểu
 * "mẫu thứ 2", "cái đó", "rẻ hơn" mà vẫn phải gọi công cụ khi cần giá/tồn kho hiện hành.
 */
export function withShownProducts(turn: ChatTurn, products: Map<number, CatalogProduct>) {
  const shown = (turn.productIds || []).map((id) => products.get(id)).filter((product): product is CatalogProduct => Boolean(product));
  if (!shown.length) return turn.content;
  const list = shown.map((product, index) => `${index + 1}. id ${product.id} — ${product.name}${product.sku ? ` (${product.sku})` : ''}`).join('; ');
  return `${turn.content}\n\n[Thẻ sản phẩm đã hiển thị cho khách ở lượt này, theo thứ tự: ${list}]`;
}

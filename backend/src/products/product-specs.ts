// Bộ thông số kỹ thuật chuẩn theo danh mục — nguồn duy nhất cho validate, form quản trị,
// trang chi tiết và trợ lý AI. Giá trị chỉ do nhân viên nhập/duyệt, không do AI sinh.
// Thêm danh mục mới: thêm một mục vào SPEC_DEFINITIONS (khóa = product_category.id).

export type SpecType = 'number' | 'boolean' | 'enum' | 'text';

export interface SpecDefinition {
  key: string;
  label: string;
  type: SpecType;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  maxLength?: number;
  hint?: string;
}

export type SpecValue = number | boolean | string;
export type ProductSpecifications = Record<string, SpecValue>;

const width: SpecDefinition = { key: 'width_cm', label: 'Chiều rộng sản phẩm', type: 'number', unit: 'cm', min: 1, max: 500, step: 0.1, hint: 'Kích thước thật của máy, không phải kiện hàng' };
const depth: SpecDefinition = { key: 'depth_cm', label: 'Chiều sâu sản phẩm', type: 'number', unit: 'cm', min: 1, max: 500, step: 0.1 };
const height: SpecDefinition = { key: 'height_cm', label: 'Chiều cao sản phẩm', type: 'number', unit: 'cm', min: 1, max: 500, step: 0.1 };
const inverter: SpecDefinition = { key: 'inverter', label: 'Công nghệ Inverter', type: 'boolean' };
const energyStars: SpecDefinition = { key: 'energy_label_stars', label: 'Nhãn năng lượng', type: 'number', unit: 'sao', min: 1, max: 5, step: 1 };
const powerW: SpecDefinition = { key: 'power_w', label: 'Công suất', type: 'number', unit: 'W', min: 1, max: 20000, step: 1 };
const madeIn: SpecDefinition = { key: 'made_in', label: 'Xuất xứ', type: 'text', maxLength: 60 };

export const SPEC_DEFINITIONS: Record<string, SpecDefinition[]> = {
  'tu-lanh': [
    { key: 'capacity_liters', label: 'Dung tích tổng', type: 'number', unit: 'lít', min: 10, max: 2000, step: 1 },
    { key: 'door_type', label: 'Kiểu tủ', type: 'enum', options: ['1 cửa', 'Ngăn đá trên', 'Ngăn đá dưới', 'Side by side', 'Multi door'] },
    { key: 'recommended_people', label: 'Số người dùng phù hợp', type: 'text', maxLength: 40, hint: 'Theo khuyến nghị của hãng, ví dụ "3–4 người"' },
    inverter,
    { key: 'energy_kwh_per_year', label: 'Điện năng tiêu thụ', type: 'number', unit: 'kWh/năm', min: 1, max: 5000, step: 1 },
    energyStars, width, depth, height, madeIn,
  ],
  'may-giat': [
    { key: 'capacity_kg', label: 'Khối lượng giặt', type: 'number', unit: 'kg', min: 1, max: 40, step: 0.5 },
    { key: 'load_type', label: 'Kiểu máy', type: 'enum', options: ['Cửa trên', 'Cửa trước'] },
    { key: 'dryer_capacity_kg', label: 'Khối lượng sấy', type: 'number', unit: 'kg', min: 1, max: 40, step: 0.5, hint: 'Chỉ điền nếu máy có sấy' },
    inverter,
    { key: 'energy_wh_per_kg', label: 'Điện năng tiêu thụ', type: 'number', unit: 'Wh/kg', min: 1, max: 500, step: 0.1 },
    energyStars, width, depth, height, madeIn,
  ],
  'may-say': [
    { key: 'capacity_kg', label: 'Khối lượng sấy', type: 'number', unit: 'kg', min: 1, max: 40, step: 0.5 },
    { key: 'dryer_type', label: 'Công nghệ sấy', type: 'enum', options: ['Thông hơi', 'Ngưng tụ', 'Bơm nhiệt'] },
    inverter, energyStars, width, depth, height, madeIn,
  ],
  'dieu-hoa': [
    { key: 'horsepower_hp', label: 'Công suất', type: 'number', unit: 'HP', min: 0.5, max: 10, step: 0.5 },
    { key: 'cooling_btu', label: 'Công suất làm lạnh', type: 'number', unit: 'BTU', min: 1000, max: 100000, step: 1 },
    { key: 'mode', label: 'Loại máy', type: 'enum', options: ['1 chiều', '2 chiều'] },
    { key: 'room_area_max_m2', label: 'Phạm vi làm lạnh tối đa', type: 'number', unit: 'm²', min: 1, max: 500, step: 1, hint: 'Theo khuyến nghị của hãng' },
    inverter,
    { key: 'energy_kwh_per_year', label: 'Điện năng tiêu thụ', type: 'number', unit: 'kWh/năm', min: 1, max: 20000, step: 1 },
    energyStars,
    { key: 'refrigerant', label: 'Gas', type: 'enum', options: ['R32', 'R410A', 'R22'] },
    madeIn,
  ],
  tivi: [
    { key: 'screen_size_inch', label: 'Kích thước màn hình', type: 'number', unit: 'inch', min: 10, max: 150, step: 1 },
    { key: 'resolution', label: 'Độ phân giải', type: 'enum', options: ['HD', 'Full HD', '4K', '8K'] },
    { key: 'panel_type', label: 'Công nghệ màn hình', type: 'enum', options: ['LED', 'QLED', 'NanoCell', 'Mini LED', 'OLED', 'QD-OLED'] },
    { key: 'smart_platform', label: 'Hệ điều hành', type: 'enum', options: ['Tizen', 'webOS', 'Google TV', 'Android TV', 'VIDAA', 'Khác', 'Không phải Smart TV'] },
    { key: 'refresh_rate_hz', label: 'Tần số quét', type: 'number', unit: 'Hz', min: 30, max: 500, step: 1 },
    powerW, madeIn,
  ],
  'loc-nuoc': [
    { key: 'technology', label: 'Công nghệ lọc', type: 'enum', options: ['RO', 'Nano', 'UF', 'Hydrogen', 'Khác'] },
    { key: 'filter_stages', label: 'Số lõi lọc', type: 'number', unit: 'lõi', min: 1, max: 20, step: 1 },
    { key: 'flow_liters_per_hour', label: 'Công suất lọc', type: 'number', unit: 'lít/giờ', min: 1, max: 1000, step: 1 },
    { key: 'hot_cold', label: 'Có chức năng nóng lạnh', type: 'boolean' },
    { key: 'tank_liters', label: 'Dung tích bình chứa', type: 'number', unit: 'lít', min: 1, max: 100, step: 0.5 },
    madeIn,
  ],
  'nong-lanh': [
    { key: 'capacity_liters', label: 'Dung tích', type: 'number', unit: 'lít', min: 1, max: 500, step: 1 },
    { key: 'heater_type', label: 'Kiểu làm nóng', type: 'enum', options: ['Gián tiếp', 'Trực tiếp'] },
    powerW,
    { key: 'anti_shock', label: 'Chống giật', type: 'boolean' },
    madeIn,
  ],
  'gia-dung': [
    powerW,
    { key: 'capacity_liters', label: 'Dung tích', type: 'number', unit: 'lít', min: 0.1, max: 100, step: 0.1 },
    madeIn,
  ],
};

export function specDefinitionsFor(category: string | null | undefined): SpecDefinition[] {
  return (category && SPEC_DEFINITIONS[category]) || [];
}

export class SpecValidationError extends Error {}

/**
 * Chuẩn hoá và kiểm tra thông số theo danh mục. Giá trị rỗng/null bị bỏ (nghĩa là "chưa biết").
 * Khóa không thuộc danh mục hoặc sai kiểu → lỗi tiếng Việt để hiện trong form quản trị.
 */
export function normalizeSpecifications(category: string, raw: unknown): ProductSpecifications | null {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new SpecValidationError('Thông số kỹ thuật không hợp lệ.');
  const definitions = new Map(specDefinitionsFor(category).map((definition) => [definition.key, definition]));
  const result: ProductSpecifications = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value == null || value === '') continue;
    const definition = definitions.get(key);
    if (!definition) throw new SpecValidationError(`Danh mục này không có thông số "${key}".`);
    result[key] = coerce(definition, value);
  }
  return Object.keys(result).length ? result : null;
}

function coerce(definition: SpecDefinition, value: unknown): SpecValue {
  const label = definition.label;
  if (definition.type === 'number') {
    const number = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
    if (!Number.isFinite(number)) throw new SpecValidationError(`${label} phải là số.`);
    if (definition.min != null && number < definition.min) throw new SpecValidationError(`${label} tối thiểu ${definition.min}${definition.unit ? ` ${definition.unit}` : ''}.`);
    if (definition.max != null && number > definition.max) throw new SpecValidationError(`${label} tối đa ${definition.max}${definition.unit ? ` ${definition.unit}` : ''}.`);
    return Math.round(number * 1000) / 1000;
  }
  if (definition.type === 'boolean') {
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === 'Có') return true;
    if (value === 'false' || value === 'Không') return false;
    throw new SpecValidationError(`${label} chỉ nhận Có hoặc Không.`);
  }
  const text = String(value).trim();
  if (definition.type === 'enum') {
    if (!definition.options!.includes(text)) throw new SpecValidationError(`${label} phải là một trong: ${definition.options!.join(', ')}.`);
    return text;
  }
  if (text.length > (definition.maxLength || 120)) throw new SpecValidationError(`${label} quá dài.`);
  return text;
}

export function formatSpecValue(definition: SpecDefinition, value: SpecValue): string {
  if (definition.type === 'boolean') return value ? 'Có' : 'Không';
  if (definition.type === 'number') {
    const text = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(value as number);
    return definition.unit ? `${text} ${definition.unit}` : text;
  }
  return String(value);
}

/** Danh sách đã gắn nhãn, theo thứ tự định nghĩa — dùng cho trang chi tiết và thẻ AI. */
export function specificationRows(category: string, specs: ProductSpecifications | null | undefined) {
  if (!specs) return [];
  return specDefinitionsFor(category)
    .filter((definition) => specs[definition.key] != null)
    .map((definition) => ({ key: definition.key, label: definition.label, value: specs[definition.key], display: formatSpecValue(definition, specs[definition.key]) }));
}

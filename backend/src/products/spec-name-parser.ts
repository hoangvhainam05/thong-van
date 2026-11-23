import { ProductSpecifications, normalizeSpecifications } from './product-specs';

// Tách thông số đã ghi sẵn trong TÊN sản phẩm của cửa hàng (ví dụ "Tủ lạnh ... 469 lít Inverter").
// Quy tắc cố định, không dùng AI, không suy đoán: chỉ lấy điều tên ghi rõ; vắng "Inverter" KHÔNG có nghĩa là không có.
// Kết quả là đề xuất để nhân viên kiểm tra (xem scripts/suggest-specs-from-names.ts).

const plain = (value: string) => value
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const num = (value: string) => Number(value.replace(',', '.'));

export function suggestSpecsFromName(category: string, name: string): ProductSpecifications | null {
  const text = ` ${plain(name)} `;
  const specs: Record<string, unknown> = {};
  const match = (pattern: RegExp) => text.match(pattern)?.[1];
  const has = (pattern: RegExp) => pattern.test(text);

  if (has(/\binverter\b/) && ['tu-lanh', 'may-giat', 'may-say', 'dieu-hoa'].includes(category)) specs.inverter = true;

  switch (category) {
    case 'tu-lanh': {
      const liters = match(/\b(\d{2,4})\s*(?:l|lit)\b/);
      if (liters) specs.capacity_liters = num(liters);
      if (has(/side[\s-]*by[\s-]*side/)) specs.door_type = 'Side by side';
      else if (has(/multi[\s-]*door/)) specs.door_type = 'Multi door';
      else if (has(/ngan da duoi/)) specs.door_type = 'Ngăn đá dưới';
      else if (has(/ngan da tren/)) specs.door_type = 'Ngăn đá trên';
      break;
    }
    case 'may-giat': {
      const kg = match(/\b(\d{1,2}(?:[.,]\d)?)\s*kg\b/);
      if (kg) specs.capacity_kg = num(kg);
      if (has(/cua tren|long dung/)) specs.load_type = 'Cửa trên';
      else if (has(/cua truoc|long ngang/)) specs.load_type = 'Cửa trước';
      break;
    }
    case 'may-say': {
      const kg = match(/\b(\d{1,2}(?:[.,]\d)?)\s*kg\b/);
      if (kg) specs.capacity_kg = num(kg);
      if (has(/bom nhiet/)) specs.dryer_type = 'Bơm nhiệt';
      else if (has(/ngung tu/)) specs.dryer_type = 'Ngưng tụ';
      else if (has(/thong hoi/)) specs.dryer_type = 'Thông hơi';
      break;
    }
    case 'dieu-hoa': {
      const hp = match(/\b(\d(?:[.,]\d)?)\s*hp\b/);
      if (hp) specs.horsepower_hp = num(hp);
      const btu = match(/\b(\d{4,6})\s*btu\b/);
      if (btu) specs.cooling_btu = num(btu);
      if (has(/\b1 chieu\b/)) specs.mode = '1 chiều';
      else if (has(/\b2 chieu\b/)) specs.mode = '2 chiều';
      break;
    }
    case 'tivi': {
      const inch = match(/\b(\d{2,3})\s*(?:inch|in|")(?=\W)/);
      if (inch) specs.screen_size_inch = num(inch);
      if (has(/\b8k\b/)) specs.resolution = '8K';
      else if (has(/\b4k\b|\buhd\b/)) specs.resolution = '4K';
      else if (has(/full hd|\bfhd\b/)) specs.resolution = 'Full HD';
      if (has(/qd[\s-]*oled/)) specs.panel_type = 'QD-OLED';
      else if (has(/\boled\b/)) specs.panel_type = 'OLED';
      else if (has(/\bqled\b/)) specs.panel_type = 'QLED';
      else if (has(/mini\s*led/)) specs.panel_type = 'Mini LED';
      else if (has(/nanocell/)) specs.panel_type = 'NanoCell';
      if (has(/google tv/)) specs.smart_platform = 'Google TV';
      break;
    }
    case 'loc-nuoc': {
      const stages = match(/\b(\d{1,2})\s*loi\b/);
      if (stages) specs.filter_stages = num(stages);
      if (has(/\bro\b/)) specs.technology = 'RO';
      if (has(/nong lanh/)) specs.hot_cold = true;
      break;
    }
    case 'nong-lanh': {
      const liters = match(/\b(\d{1,3})\s*(?:l|lit)\b/);
      if (liters) specs.capacity_liters = num(liters);
      if (has(/gian tiep/)) specs.heater_type = 'Gián tiếp';
      else if (has(/truc tiep/)) specs.heater_type = 'Trực tiếp';
      break;
    }
    case 'gia-dung': {
      const liters = match(/\b(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:l|lit)\b/);
      if (liters) specs.capacity_liters = num(liters);
      break;
    }
  }
  try {
    return normalizeSpecifications(category, specs);
  } catch {
    return null; // giá trị ngoài khoảng hợp lệ → bỏ, để nhân viên tự nhập
  }
}

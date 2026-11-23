import { suggestSpecsFromName } from './spec-name-parser';

describe('suggestSpecsFromName', () => {
  test.each([
    ['tu-lanh', 'Tủ lạnh Samsung Inverter 469 lít', { capacity_liters: 469, inverter: true }],
    ['tu-lanh', 'Tủ lạnh side-by-side 600L', { capacity_liters: 600, door_type: 'Side by side' }],
    ['may-giat', 'Máy giặt Samsung Inverter 9.5kg', { capacity_kg: 9.5, inverter: true }],
    ['dieu-hoa', 'Điều hoà Panasonic Inverter 1.5 HP CU/CS-XU12ZKH-8', { horsepower_hp: 1.5, inverter: true }],
    ['dieu-hoa', 'Điều hoà 1 chiều 9000BTU', { cooling_btu: 9000, mode: '1 chiều' }],
    ['tivi', 'Smart Tivi LG 4K 50 inch', { screen_size_inch: 50, resolution: '4K' }],
    ['loc-nuoc', 'Máy lọc nước RO nóng lạnh Karofi KAD-D66', { technology: 'RO', hot_cold: true }],
    ['loc-nuoc', 'Máy lọc nước Karofi 10 lõi', { filter_stages: 10 }],
    ['gia-dung', 'Nồi chiên không dầu Philips 6.2 lít HD9270/90', { capacity_liters: 6.2 }],
  ])('%s: %s', (category, name, expected) => {
    expect(suggestSpecsFromName(category, name)).toEqual(expected);
  });

  test('never infers what the name does not say', () => {
    expect(suggestSpecsFromName('tu-lanh', 'Tủ lạnh Hitachi')).toBeNull();
    expect(suggestSpecsFromName('tivi', 'Tivi 55 inch')).toEqual({ screen_size_inch: 55 });
  });
});

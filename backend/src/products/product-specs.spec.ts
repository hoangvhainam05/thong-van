import { SpecValidationError, normalizeSpecifications, specificationRows } from './product-specs';

describe('product specifications', () => {
  test('coerces form values and drops empty ones', () => {
    expect(normalizeSpecifications('tu-lanh', { capacity_liters: '322', inverter: 'true', door_type: 'Ngăn đá dưới', width_cm: '', made_in: null }))
      .toEqual({ capacity_liters: 322, inverter: true, door_type: 'Ngăn đá dưới' });
    expect(normalizeSpecifications('tu-lanh', {})).toBeNull();
  });

  test('rejects keys from another category, bad enums and out-of-range numbers', () => {
    expect(() => normalizeSpecifications('tu-lanh', { screen_size_inch: 55 })).toThrow(SpecValidationError);
    expect(() => normalizeSpecifications('tivi', { resolution: '16K' })).toThrow(/Độ phân giải/);
    expect(() => normalizeSpecifications('tivi', { screen_size_inch: 999 })).toThrow(/tối đa/);
  });

  test('labels rows in definition order with units', () => {
    expect(specificationRows('tu-lanh', { inverter: false, capacity_liters: 322 }).map((row) => row.display)).toEqual(['322 lít', 'Không']);
  });
});

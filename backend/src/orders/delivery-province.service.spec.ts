import { DeliveryProvinceService, sameProvince } from './delivery-province.service';

describe('delivery province', () => {
  const daNang = { countryCode: 'vn', stateCode: 'VN-DN', state: 'Thành phố Đà Nẵng' };
  it('compares authoritative province codes and normalizes names when codes are missing', () => {
    expect(sameProvince(daNang, { ...daNang, state: 'Đà Nẵng' })).toBe(true);
    expect(sameProvince(daNang, { ...daNang, state: 'Thành phố Đà Nẵng' })).toBe(true);
    expect(sameProvince(daNang, { countryCode: 'vn', stateCode: null, state: 'Đà Nẵng' })).toBe(true);
    expect(sameProvince(daNang, { countryCode: 'vn', stateCode: 'VN-26', state: 'Quảng Nam' })).toBe(false);
  });
  it('recognizes a province-level city returned as the city field', async () => {
    const oldKey = process.env.GEOAPIFY_API_KEY;
    const oldFetch = global.fetch;
    process.env.GEOAPIFY_API_KEY = 'test';
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ results: [{ country_code: 'vn', city: 'Thành phố Đà Nẵng' }] }) })) as any;
    try {
      await expect(new DeliveryProvinceService().resolve(16.1, 108.2)).resolves.toMatchObject({ state: 'Thành phố Đà Nẵng' });
    } finally { global.fetch = oldFetch; if (oldKey === undefined) delete process.env.GEOAPIFY_API_KEY; else process.env.GEOAPIFY_API_KEY = oldKey; }
  });
  it('rejects missing province data rather than assuming a local delivery', async () => {
    const oldKey = process.env.GEOAPIFY_API_KEY;
    const oldFetch = global.fetch;
    process.env.GEOAPIFY_API_KEY = 'test';
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ results: [{ country_code: 'vn' }] }) })) as any;
    try { await expect(new DeliveryProvinceService().resolve(16.1, 108.2)).rejects.toThrow('Không xác định được tỉnh'); }
    finally { global.fetch = oldFetch; if (oldKey === undefined) delete process.env.GEOAPIFY_API_KEY; else process.env.GEOAPIFY_API_KEY = oldKey; }
  });
});

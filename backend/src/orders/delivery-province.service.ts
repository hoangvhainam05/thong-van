import { Injectable, ServiceUnavailableException } from '@nestjs/common';

type Province = { countryCode: string; stateCode: string | null; state: string };

const provinceLevelCities = new Set(['ha noi', 'ho chi minh', 'da nang', 'hai phong', 'can tho', 'hue']);

function province(value: any): Province {
  const countryCode = String(value?.country_code || '').toLowerCase();
  const stateCode = typeof value?.state_code === 'string' && value.state_code.trim()
    ? value.state_code.trim().toUpperCase() : null;
  const city = String(value?.city || '').trim();
  const normalizedCity = normalizedName(city);
  // Geoapify may return Vietnam's centrally governed cities as `city` and omit
  // `state`; in that case the city itself is the province-level region.
  const cityAsProvince = countryCode === 'vn' && provinceLevelCities.has(normalizedCity) ? city : '';
  const state = String(value?.state || value?.state_name || stateCode || cityAsProvince).trim();
  if (countryCode !== 'vn' || !state) throw new ServiceUnavailableException('Không xác định được tỉnh của địa chỉ. Vui lòng kiểm tra lại vị trí.');
  return { countryCode, stateCode, state };
}

function normalizedName(value: string) {
  return value.normalize('NFD').toLocaleLowerCase('vi-VN')
    .replace(/\p{Diacritic}/gu, '').replace(/đ/gu, 'd')
    .replace(/^(?:tỉnh|thành phố|tp\.?)\s*/u, '').trim();
}

export function sameProvince(left: Province, right: Province): boolean {
  if (left.countryCode !== right.countryCode) return false;
  if (left.stateCode && right.stateCode) return left.stateCode === right.stateCode;
  return normalizedName(left.state) === normalizedName(right.state);
}

@Injectable()
export class DeliveryProvinceService {
  async resolve(lat: number, lng: number): Promise<Province> {
    const key = process.env.GEOAPIFY_API_KEY?.trim();
    if (!key) throw new ServiceUnavailableException('Chưa cấu hình dịch vụ xác định tỉnh giao hàng.');
    const params = new URLSearchParams({ apiKey: key, lat: String(lat), lon: String(lng), format: 'json', lang: 'vi', limit: '1' });
    let data: any;
    try {
      const response = await fetch(`https://api.geoapify.com/v1/geocode/reverse?${params}`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('reverse geocoding failed');
      data = await response.json();
    } catch {
      throw new ServiceUnavailableException('Không xác định được tỉnh giao hàng. Vui lòng thử lại.');
    }
    return province(data?.results?.[0]);
  }

  async compare(warehouse: { lat: number; lng: number }, destination: { lat: number; lng: number }) {
    const [origin, target] = await Promise.all([this.resolve(warehouse.lat, warehouse.lng), this.resolve(destination.lat, destination.lng)]);
    return { origin, target, sameProvince: sameProvince(origin, target) };
  }
}

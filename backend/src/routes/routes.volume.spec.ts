import { RoutesService } from './routes.service';

describe('route volume display', () => {
  it('uses the saved package dimensions for item volumes and the saved order volume for vehicle load', () => {
    const service = new (RoutesService as any)({} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    const order = {
      volumeM3: '2.3200', weightKg: '360', customer: {}, timeWindowStart: '08:00', timeWindowEnd: '18:00',
      packageDetails: [{ productId: 1, lengthCm: 80, widthCm: 58, heightCm: 100, quantity: 5, weightKg: 72 }],
      items: [{ product: { id: 1, name: 'Tủ lạnh', volumeM3: '0.750', installMinutes: 0 }, quantity: 5 }],
    };
    const result = (service as any).toOut({ id: 1, routeDate: '2026-11-28', vehicle: { plate: 'XE-02', capacityM3: '3.5', capacityKg: '800' }, totalKm: 0, baselineKm: null, stops: [{ sequence: 1, order }] });
    expect(result.total_volume_m3).toBe(2.32);
    expect(result.stops[0].volume_m3).toBe(2.32);
    expect(result.stops[0].items[0].volume_m3).toBeCloseTo(2.32);
    order.packageDetails = null as any;
    expect((service as any).toOut({ id: 1, routeDate: '2026-11-28', vehicle: { plate: 'XE-02' }, totalKm: 0, baselineKm: null, stops: [{ sequence: 1, order }] }).stops[0].items[0].volume_m3).toBeNull();
  });
});


import { CanActivate, ExecutionContext, HttpException, Injectable } from '@nestjs/common';

// Giới hạn theo IP trong từng tiến trình (khách chưa đăng nhập cũng dùng được trợ lý).
// Khi chạy nhiều bản sao cần chuyển sang bộ đếm dùng chung.
const LIMITS = [
  { windowMs: 60_000, max: 12 },
  { windowMs: 60 * 60_000, max: 120 },
];

@Injectable()
export class AssistantRateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{ ip?: string }>();
    const key = req.ip || 'unknown';
    const now = Date.now();
    const longest = Math.max(...LIMITS.map((limit) => limit.windowMs));
    if (this.buckets.size >= 10_000) {
      for (const [bucketKey, hits] of this.buckets) if (!hits.length || hits[hits.length - 1] <= now - longest) this.buckets.delete(bucketKey);
    }
    const hits = (this.buckets.get(key) || []).filter((time) => time > now - longest);
    for (const limit of LIMITS) {
      if (hits.filter((time) => time > now - limit.windowMs).length >= limit.max) {
        throw new HttpException('Bạn hỏi hơi nhanh, đợi một chút rồi thử lại nhé.', 429);
      }
    }
    hits.push(now);
    this.buckets.set(key, hits);
    return true;
  }
}

import 'server-only'
import { LIMITS } from '../constants'

/** Sliding-window limiter, per server instance. */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>()

  constructor(
    private readonly limit: number = LIMITS.RATE_LIMIT_PER_MINUTE,
    private readonly windowMs: number = LIMITS.RATE_WINDOW_MS,
    private readonly now: () => number = Date.now,
  ) {}

  allow(key: string): boolean {
    const cutoff = this.now() - this.windowMs
    const recent = (this.hits.get(key) ?? []).filter((time) => time > cutoff)
    if (recent.length >= this.limit) {
      this.hits.set(key, recent)
      return false
    }
    this.hits.set(key, [...recent, this.now()])
    return true
  }
}

export function clientKey(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded && forwarded.length > 0 ? forwarded : 'local'
}

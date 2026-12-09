// Per-client sliding-window rate limiter.

import 'server-only'

import { LIMITS } from '@/lib/constants'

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
    if (this.hits.size > LIMITS.RATE_LIMIT_KEYS) this.forgetIdle(cutoff)
    return true
  }

  get trackedClients(): number {
    return this.hits.size
  }

  /** Drops clients with no request inside the window, so the map cannot grow without bound. */
  private forgetIdle(cutoff: number): void {
    for (const [key, times] of this.hits) {
      if (times.every((time) => time <= cutoff)) this.hits.delete(key)
    }
  }
}

/**
 * The client address as the nearest proxy saw it. `x-real-ip` is set by the hosting proxy (Vercel and most
 * reverse proxies); otherwise the last `x-forwarded-for` hop is used, because a client can prepend any value
 * it likes to that header but cannot change the hop the proxy appends.
 */
export function clientKey(headers: Headers): string {
  const realIp = headers.get('x-real-ip')?.trim()
  if (realIp) return realIp
  const lastHop = headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()
  return lastHop || 'local'
}

// In-memory LRU cache with an expiry time, and the content hash that keys it.

import { createHash } from 'node:crypto'

interface Entry<T> {
  value: T
  expiresAt: number
}

/** Small LRU + TTL cache. Per server instance by design (documented in EFFICIENCY.md, "Cache"). */
export class LruCache<T> {
  private readonly store = new Map<string, Entry<T>>()

  constructor(
    private readonly maxEntries: number,
    private readonly ttlMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  get(key: string): T | undefined {
    const entry = this.store.get(key)
    if (!entry) return undefined
    if (entry.expiresAt <= this.now()) {
      this.store.delete(key)
      return undefined
    }
    this.store.delete(key)
    this.store.set(key, entry)
    return entry.value
  }

  set(key: string, value: T): void {
    this.store.delete(key)
    this.store.set(key, { value, expiresAt: this.now() + this.ttlMs })
    this.evict()
  }

  get size(): number {
    return this.store.size
  }

  private evict(): void {
    // Map keys iterate in insertion order, and get() re-inserts on use, so the first keys are the least recently used.
    for (const key of this.store.keys()) {
      if (this.store.size <= this.maxEntries) return
      this.store.delete(key)
    }
  }
}

export function contentHash(...parts: readonly string[]): string {
  const hash = createHash('sha256')
  for (const part of parts) hash.update(`${part.length}:${part}`)
  return hash.digest('hex')
}

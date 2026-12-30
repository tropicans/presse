import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearRateLimitStoreForTest, getClientIp, MAX_STORE_SIZE, rateLimit } from './rate-limit'

describe('rateLimit', () => {
  beforeEach(() => {
    clearRateLimitStoreForTest()
  })

  it('allows requests up to configured limit then rejects', () => {
    const config = { limit: 2, windowMs: 60_000 }

    expect(rateLimit('client-a', config)).toMatchObject({ allowed: true, remaining: 1 })
    expect(rateLimit('client-a', config)).toMatchObject({ allowed: true, remaining: 0 })
    expect(rateLimit('client-a', config)).toMatchObject({ allowed: false, remaining: 0 })
  })

  it('prunes expired entries before evicting active entries when store hits MAX_STORE_SIZE', () => {
    vi.useFakeTimers()
    try {
      const shortConfig = { limit: 2, windowMs: 1_000 }
      const longConfig = { limit: 2, windowMs: 60_000 }

      // Insert 1 active key and fill the rest with short-lived keys
      expect(rateLimit('active-key', longConfig)).toMatchObject({ allowed: true, remaining: 1 })
      for (let i = 0; i < MAX_STORE_SIZE - 1; i++) {
        rateLimit(`expired-${i}`, shortConfig)
      }

      // Expire the short-lived entries
      vi.advanceTimersByTime(1_500)

      // Inserting a new key should prune expired entries rather than evicting active-key
      expect(rateLimit('new-key', longConfig)).toMatchObject({ allowed: true, remaining: 1 })
      expect(rateLimit('active-key', longConfig)).toMatchObject({ allowed: true, remaining: 0 })
    } finally {
      vi.useRealTimers()
    }
  })

  it('evicts the oldest inserted key when all MAX_STORE_SIZE entries are still active', () => {
    const config = { limit: 2, windowMs: 60_000 }

    for (let i = 0; i < MAX_STORE_SIZE; i++) {
      rateLimit(`client-${i}`, config)
    }
    // Exhaust client-0 so we can detect eviction
    expect(rateLimit('client-0', config)).toMatchObject({ allowed: true, remaining: 0 })
    expect(rateLimit('client-0', config)).toMatchObject({ allowed: false, remaining: 0 })

    // Trigger eviction of oldest key (client-0)
    expect(rateLimit('client-overflow', config)).toMatchObject({ allowed: true, remaining: 1 })

    // client-1 remains tracked; check before re-inserting client-0 (which evicts client-1)
    expect(rateLimit('client-1', config)).toMatchObject({ allowed: true, remaining: 0 })
    // client-0 was evicted and starts fresh
    expect(rateLimit('client-0', config)).toMatchObject({ allowed: true, remaining: 1 })
  })
})

describe('getClientIp', () => {
  it('prefers x-real-ip over spoofed x-forwarded-for', () => {
    const headers = new Headers({
      'x-forwarded-for': '203.0.113.1, 10.0.0.1',
      'x-real-ip': ' 198.51.100.1 ',
    })

    expect(getClientIp(headers)).toBe('198.51.100.1')
  })

  it('uses rightmost non-empty x-forwarded-for address when x-real-ip is absent', () => {
    const headers = new Headers({
      'x-forwarded-for': '198.51.100.99, 203.0.113.10,  ',
    })

    expect(getClientIp(headers)).toBe('203.0.113.10')
  })

  it('falls back to unknown when headers are absent or blank', () => {
    expect(getClientIp(new Headers())).toBe('unknown')
    expect(getClientIp(new Headers({ 'x-real-ip': '   ', 'x-forwarded-for': ' , ' }))).toBe(
      'unknown',
    )
  })
})

import Redis from 'ioredis'

/**
 * Shared Redis + bounded in-memory rate limiter.
 * - Multi-instance deployments: set REDIS_URL (redis:// or rediss://) to share
 *   atomic fixed-window counters across all app replicas.
 * - Single-instance deployments without REDIS_URL: must set
 *   RATE_LIMIT_SINGLE_INSTANCE_OK=true in production to use the bounded
 *   in-memory store.
 */

interface RateLimitEntry {
  count: number
  resetAt: number
}

export interface RateLimitConfig {
  /** Max requests per window */
  limit: number
  /** Window size in milliseconds */
  windowMs: number
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  resetAt: number
}

export interface RedisRateLimitClient {
  evalFixedWindow(key: string, windowMs: number): Promise<[number, number]>
}

export const MAX_STORE_SIZE = 10_000
const REDIS_KEY_PREFIX = 'isian:rl:'
const REDIS_BACKOFF_MS = 15_000
const REDIS_LOG_THROTTLE_MS = 30_000

const FIXED_WINDOW_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { current, ttl }
`

const store = new Map<string, RateLimitEntry>()

const globalForRedis = globalThis as typeof globalThis & {
  __isianRateLimitRedisClient?: Redis
  __isianRateLimitRedisUrl?: string
  __isianRateLimitConnectPromise?: Promise<void> | null
}

let redisOverride: RedisRateLimitClient | null = null
let redisBackoffUntil = 0
let lastRedisWarnAt = 0

// Cleanup expired entries every 60 seconds
const cleanupTimer = setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of store) {
    if (now > entry.resetAt) {
      store.delete(key)
    }
  }
}, 60_000)
cleanupTimer.unref?.()

function logRedisWarning(message: string, error: unknown) {
  const now = Date.now()
  if (now - lastRedisWarnAt < REDIS_LOG_THROTTLE_MS) {
    return
  }
  lastRedisWarnAt = now
  console.warn(`[rate-limit] ${message}`, error instanceof Error ? error.message : error)
}

function getValidatedRedisUrl(): string | null {
  const raw = process.env.REDIS_URL?.trim()
  if (!raw) {
    return null
  }
  if (!raw.startsWith('redis://') && !raw.startsWith('rediss://')) {
    throw new Error('REDIS_URL harus diawali redis:// atau rediss://')
  }
  return raw
}

function assertRateLimitStoreAllowed() {
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.RATE_LIMIT_SINGLE_INSTANCE_OK !== 'true'
  ) {
    throw new Error(
      'RATE_LIMIT_SINGLE_INSTANCE_OK wajib true untuk production single-instance atau gunakan shared Redis rate limiter (REDIS_URL)',
    )
  }
}

function rateLimitInMemory(key: string, config: RateLimitConfig): RateLimitResult {
  const now = Date.now()
  const entry = store.get(key)

  // No entry or expired window — start fresh
  if (!entry || now > entry.resetAt) {
    if (entry) {
      store.delete(key)
    } else if (store.size >= MAX_STORE_SIZE) {
      for (const [existingKey, existingEntry] of store) {
        if (now > existingEntry.resetAt) {
          store.delete(existingKey)
        }
      }
      while (store.size >= MAX_STORE_SIZE) {
        const oldestKey = store.keys().next().value
        if (oldestKey === undefined) break
        store.delete(oldestKey)
      }
    }

    store.set(key, {
      count: 1,
      resetAt: now + config.windowMs,
    })
    return {
      allowed: true,
      remaining: config.limit - 1,
      resetAt: now + config.windowMs,
    }
  }

  // Within window
  entry.count++

  if (entry.count > config.limit) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: entry.resetAt,
    }
  }

  return {
    allowed: true,
    remaining: config.limit - entry.count,
    resetAt: entry.resetAt,
  }
}

function getSharedRedisClient(redisUrl: string): Redis {
  if (
    globalForRedis.__isianRateLimitRedisClient &&
    globalForRedis.__isianRateLimitRedisUrl === redisUrl
  ) {
    return globalForRedis.__isianRateLimitRedisClient
  }

  if (globalForRedis.__isianRateLimitRedisClient) {
    globalForRedis.__isianRateLimitRedisClient.disconnect()
  }

  const client = new Redis(redisUrl, {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 2_000,
    commandTimeout: 1_500,
  })

  client.on('error', (error) => {
    logRedisWarning('Koneksi Redis bermasalah; fallback sementara ke in-memory.', error)
  })

  globalForRedis.__isianRateLimitRedisClient = client
  globalForRedis.__isianRateLimitRedisUrl = redisUrl
  globalForRedis.__isianRateLimitConnectPromise = null
  return client
}

async function evalWithSharedRedis(
  redisUrl: string,
  prefixedKey: string,
  windowMs: number,
): Promise<[number, number]> {
  const client = getSharedRedisClient(redisUrl)

  if (client.status !== 'ready') {
    if (!globalForRedis.__isianRateLimitConnectPromise) {
      globalForRedis.__isianRateLimitConnectPromise = client.connect().finally(() => {
        globalForRedis.__isianRateLimitConnectPromise = null
      })
    }
    await globalForRedis.__isianRateLimitConnectPromise
  }

  const rawResult = await client.eval(FIXED_WINDOW_LUA, 1, prefixedKey, String(windowMs))
  if (!Array.isArray(rawResult) || rawResult.length < 2) {
    throw new Error('Respons Redis Lua tidak valid')
  }

  return [Number(rawResult[0]), Number(rawResult[1])]
}

export function rateLimit(key: string, config: RateLimitConfig): RateLimitResult {
  assertRateLimitStoreAllowed()
  return rateLimitInMemory(key, config)
}

export async function rateLimitAsync(
  key: string,
  config: RateLimitConfig,
): Promise<RateLimitResult> {
  const redisUrl = getValidatedRedisUrl()

  if (!redisOverride && !redisUrl) {
    return rateLimit(key, config)
  }

  const now = Date.now()
  if (now < redisBackoffUntil) {
    return rateLimitInMemory(key, config)
  }

  const prefixedKey = `${REDIS_KEY_PREFIX}${key}`
  try {
    const [count, ttlMs] = redisOverride
      ? await redisOverride.evalFixedWindow(prefixedKey, config.windowMs)
      : await evalWithSharedRedis(redisUrl!, prefixedKey, config.windowMs)

    if (!Number.isFinite(count) || !Number.isFinite(ttlMs)) {
      throw new Error('Nilai counter/TTL Redis tidak valid')
    }

    const safeTtlMs = Math.max(ttlMs, 0)
    return {
      allowed: count <= config.limit,
      remaining: Math.max(config.limit - count, 0),
      resetAt: now + safeTtlMs,
    }
  } catch (error) {
    redisBackoffUntil = Date.now() + REDIS_BACKOFF_MS
    logRedisWarning('Redis tidak tersedia; fallback sementara ke in-memory.', error)
    return rateLimitInMemory(key, config)
  }
}

/**
 * Extract client IP from request headers.
 * Works behind proxies (X-Forwarded-For) and direct connections.
 */
export function getClientIp(headers: Headers): string {
  const realIp = headers.get('x-real-ip')?.trim()
  if (realIp) {
    return realIp
  }

  const forwardedFor = headers.get('x-forwarded-for')
  if (forwardedFor) {
    const rightmost = forwardedFor
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .at(-1)
    if (rightmost) {
      return rightmost
    }
  }

  return 'unknown'
}

export function setRedisRateLimitClientForTest(client: RedisRateLimitClient | null) {
  redisOverride = client
  redisBackoffUntil = 0
}

export function clearRateLimitStoreForTest() {
  store.clear()
  redisOverride = null
  redisBackoffUntil = 0
  lastRedisWarnAt = 0
}

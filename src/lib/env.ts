type EnvSource = Record<string, string | undefined>

export function readRequiredEnv(env: EnvSource, name: string): string {
  const value = env[name]?.trim()

  if (!value) {
    throw new Error(`${name} wajib diisi`)
  }

  return value
}

export function readRequiredEnvList(env: EnvSource, name: string): string[] {
  return readRequiredEnv(env, name)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

export function readPositiveIntEnv(
  env: EnvSource,
  name: string,
  fallback: number,
  max: number
): number {
  const raw = env[name]?.trim()
  if (!raw || !/^\d+$/.test(raw)) {
    return fallback
  }

  const parsed = Number.parseInt(raw, 10)
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return fallback
  }

  return Math.min(parsed, max)
}

const STORAGE_BUCKET_PATTERN = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/

export interface StorageConfig {
  endpoint: string
  port: number
  useSSL: boolean
  accessKey: string
  secretKey: string
  bucket: string
}

export function getStorageConfig(env: EnvSource = process.env): StorageConfig {
  const endpoint = readRequiredEnv(env, 'MINIO_ENDPOINT')

  const rawPort = readRequiredEnv(env, 'MINIO_PORT')
  const port = Number.parseInt(rawPort, 10)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('MINIO_PORT tidak valid')
  }

  const rawUseSSL = (env.MINIO_USE_SSL ?? '').trim().toLowerCase()
  const useSSL = rawUseSSL === 'true' || rawUseSSL === '1'

  const accessKey = readRequiredEnv(env, 'MINIO_ACCESS_KEY')
  const secretKey = readRequiredEnv(env, 'MINIO_SECRET_KEY')

  const bucket = readRequiredEnv(env, 'MINIO_BUCKET')
  if (!STORAGE_BUCKET_PATTERN.test(bucket)) {
    throw new Error('MINIO_BUCKET tidak valid')
  }

  return { endpoint, port, useSSL, accessKey, secretKey, bucket }
}

interface RequestLike {
  nextUrl?: { origin?: string }
  headers?: { get(name: string): string | null }
}

export function getAppBaseUrl(req?: RequestLike): string {
  const isProduction = process.env.NODE_ENV === 'production'

  // 1. Prioritize canonical NEXTAUTH_URL if configured and not 0.0.0.0
  const nextAuthUrl = process.env.NEXTAUTH_URL?.trim()
  if (nextAuthUrl && !nextAuthUrl.includes('0.0.0.0')) {
    const parsed = new URL(nextAuthUrl)
    const validProtocol = isProduction
      ? parsed.protocol === 'https:'
      : parsed.protocol === 'http:' || parsed.protocol === 'https:'
    if (!validProtocol) {
      throw new Error(
        isProduction
          ? 'NEXTAUTH_URL wajib menggunakan HTTPS untuk production'
          : 'NEXTAUTH_URL harus menggunakan protokol http atau https',
      )
    }
    return parsed.origin.replace(/\/$/, '')
  }

  // 2. Fail closed in production instead of trusting request headers
  if (isProduction) {
    throw new Error('NEXTAUTH_URL wajib dikonfigurasi untuk production')
  }

  // 3. Outside production, fallback only to validated request origin (never forwarded host headers)
  const origin = req?.nextUrl?.origin
  if (origin && !origin.includes('0.0.0.0')) {
    try {
      const parsed = new URL(origin)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin.replace(/\/$/, '')
      }
    } catch {
      // Ignore invalid origin and fall back to localhost
    }
  }

  // 4. Safe default
  return 'http://localhost:3456'
}

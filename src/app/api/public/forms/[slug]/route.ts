import { NextResponse } from 'next/server'
import { readPositiveIntEnv } from '@/lib/env'
import { getPublicFormBySlug } from '@/lib/forms'
import { getClientIp, rateLimitAsync } from '@/lib/rate-limit'

const VALID_SLUG_PATTERN = /^[a-z0-9-]+$/
const MAX_SLUG_LENGTH = 120

function getFormGetRateLimit() {
  return {
    limit: readPositiveIntEnv(process.env, 'PUBLIC_FORM_GET_RATE_LIMIT', 120, 10_000),
    windowMs: 60_000,
  }
}

interface RouteContext {
  params: Promise<{
    slug: string
  }>
}

export async function GET(request: Request, context: RouteContext) {
  const { slug } = await context.params
  if (!slug || slug.length > MAX_SLUG_LENGTH || !VALID_SLUG_PATTERN.test(slug)) {
    return NextResponse.json({ error: 'Form tidak ditemukan' }, { status: 404 })
  }

  const getRateLimit = getFormGetRateLimit()
  const ip = getClientIp(request.headers)
  const rl = await rateLimitAsync(`public-form-get:${ip}`, getRateLimit)

  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Terlalu banyak permintaan. Silakan coba lagi nanti.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
          'X-RateLimit-Limit': String(getRateLimit.limit),
          'X-RateLimit-Remaining': '0',
        },
      }
    )
  }

  const form = await getPublicFormBySlug(slug)

  if (!form) {
    return NextResponse.json({ error: 'Form tidak ditemukan' }, { status: 404 })
  }

  return NextResponse.json(
    { form },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=300',
      },
    }
  )
}

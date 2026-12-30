import { NextResponse } from 'next/server'
import { getPublicFormBySlug } from '@/lib/forms'
import { getClientIp, rateLimit } from '@/lib/rate-limit'

const VALID_SLUG_PATTERN = /^[a-z0-9-]+$/
const MAX_SLUG_LENGTH = 120
const GET_RATE_LIMIT = { limit: 120, windowMs: 60_000 }

interface RouteContext {
  params: Promise<{
    slug: string
  }>
}

export async function GET(request: Request, context: RouteContext) {
  const ip = getClientIp(request.headers)
  const rl = rateLimit(`public-form-get:${ip}`, GET_RATE_LIMIT)

  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Terlalu banyak permintaan. Silakan coba lagi nanti.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
          'X-RateLimit-Limit': String(GET_RATE_LIMIT.limit),
          'X-RateLimit-Remaining': '0',
        },
      }
    )
  }

  const { slug } = await context.params
  if (!slug || slug.length > MAX_SLUG_LENGTH || !VALID_SLUG_PATTERN.test(slug)) {
    return NextResponse.json({ error: 'Form tidak ditemukan' }, { status: 404 })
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

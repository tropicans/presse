import { NextRequest, NextResponse } from 'next/server'
import { readPositiveIntEnv } from '@/lib/env'
import { getClientIp, rateLimitAsync } from '@/lib/rate-limit'
import { createPublicFormSubmission, FormSubmissionError } from '@/lib/forms'

const VALID_SLUG_PATTERN = /^[a-z0-9-]+$/
const MAX_SLUG_LENGTH = 120

function getPostRateLimit() {
  return {
    limit: readPositiveIntEnv(process.env, 'PUBLIC_SUBMIT_RATE_LIMIT', 5, 5_000),
    windowMs: 60_000,
  }
}

interface RouteContext {
  params: Promise<{
    slug: string
  }>
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { slug } = await context.params
    if (!slug || slug.length > MAX_SLUG_LENGTH || !VALID_SLUG_PATTERN.test(slug)) {
      return NextResponse.json({ error: 'Form tidak ditemukan' }, { status: 404 })
    }

    const postRateLimit = getPostRateLimit()
    const ip = getClientIp(request.headers)
    const rl = await rateLimitAsync(`public-form:${slug}:${ip}`, postRateLimit)

    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Terlalu banyak permintaan. Silakan coba lagi nanti.' },
        {
          status: 429,
          headers: {
            'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
            'X-RateLimit-Limit': String(postRateLimit.limit),
            'X-RateLimit-Remaining': '0',
          },
        }
      )
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Format permintaan tidak valid' }, { status: 400 })
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Format permintaan tidak valid' }, { status: 400 })
    }
    const result = await createPublicFormSubmission(slug, body as Record<string, unknown>)

    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    if (error instanceof FormSubmissionError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error('Error creating public form submission:', error)
    return NextResponse.json(
      { error: 'Terjadi kesalahan server. Silakan coba lagi.' },
      { status: 500 }
    )
  }
}

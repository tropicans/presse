import { NextRequest, NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/auth'
import { getFormAiAnalysis, generateAndSaveFormAiAnalysis } from '@/lib/ai-analysis'
import { isAllowedOrigin } from '@/lib/csrf'
import { rateLimitAsync } from '@/lib/rate-limit'

const AI_ANALYSIS_RATE_LIMIT = { limit: 5, windowMs: 10 * 60_000 }
const SAFE_AI_ERROR_MESSAGES = new Set([
  'Form tidak ditemukan atau data kosong',
  'Tidak ada data kiriman yang bisa dianalisis',
])

interface RouteContext {
  params: Promise<{
    id: string
  }>
}

export async function GET(_: NextRequest, context: RouteContext) {
  const session = await getAdminSession()

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id } = await context.params
    const analysis = await getFormAiAnalysis(id)

    if (!analysis) {
      return NextResponse.json({ error: 'Analisis AI belum dibuat' }, { status: 404 })
    }

    return NextResponse.json({ data: analysis })
  } catch (error) {
    console.error('Error fetching AI analysis:', error)
    return NextResponse.json({ error: 'Gagal mengambil analisis AI' }, { status: 500 })
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan' }, { status: 403 })
  }

  const session = await getAdminSession()

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id } = await context.params
    const adminKey = session.user?.email?.toLowerCase() ?? 'unknown'
    const rl = await rateLimitAsync(`ai-analysis:${adminKey}:${id}`, AI_ANALYSIS_RATE_LIMIT)

    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Terlalu banyak permintaan analisis AI. Silakan coba lagi nanti.' },
        {
          status: 429,
          headers: {
            'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
          },
        }
      )
    }

    const analysis = await generateAndSaveFormAiAnalysis(id)

    return NextResponse.json({ data: analysis })
  } catch (error) {
    console.error('Error generating AI analysis:', error)
    const rawMessage = error instanceof Error ? error.message : ''
    const safeMessage = SAFE_AI_ERROR_MESSAGES.has(rawMessage) || rawMessage.startsWith('Konfigurasi LLM')
      ? rawMessage
      : 'Gagal membuat analisis AI'
    return NextResponse.json(
      { error: safeMessage },
      { status: 500 }
    )
  }
}

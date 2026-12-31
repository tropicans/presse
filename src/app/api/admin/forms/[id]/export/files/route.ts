import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/auth'
import { FormSubmissionError, normalizeAdminSubmissionFilters } from '@/lib/forms'
import { exportAdminFormFilesZip } from '@/lib/file-export'
import { rateLimitAsync } from '@/lib/rate-limit'

const EXPORT_FILES_RATE_LIMIT = { limit: 10, windowMs: 600_000 } // 10 exports per 10 minutes per admin

interface RouteContext {
  params: Promise<{
    id: string
  }>
}

export async function GET(request: Request, context: RouteContext) {
  const session = await getAdminSession()

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const adminKey = session.user?.email?.trim().toLowerCase() || 'unknown'
  const rl = await rateLimitAsync(`admin-export-files:${adminKey}`, EXPORT_FILES_RATE_LIMIT)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Terlalu banyak permintaan ekspor berkas. Silakan coba lagi nanti.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
          'X-RateLimit-Limit': String(EXPORT_FILES_RATE_LIMIT.limit),
          'X-RateLimit-Remaining': '0',
        },
      },
    )
  }

  try {
    const { id } = await context.params
    const url = new URL(request.url)
    const participantType = url.searchParams.get('participantType')
    const quizStatus = url.searchParams.get('quizStatus')
    const sortBy = url.searchParams.get('sortBy')
    const normalizedParticipantType =
      participantType === 'all' || participantType === 'internal' || participantType === 'external'
        ? participantType
        : undefined
    const normalizedQuizStatus =
      quizStatus === 'all' || quizStatus === 'passed' || quizStatus === 'failed' || quizStatus === 'ungraded'
        ? quizStatus
        : undefined
    const normalizedSortBy =
      sortBy === 'newest' || sortBy === 'oldest' || sortBy === 'score-desc' || sortBy === 'score-asc'
        ? sortBy
        : undefined
    const submissionIdsParam = url.searchParams.get('submissionIds')
    const submissionIds = submissionIdsParam ? submissionIdsParam.split(',').map((s) => s.trim()).filter(Boolean) : undefined

    const result = await exportAdminFormFilesZip(
      id,
      normalizeAdminSubmissionFilters({
        participantType: normalizedParticipantType,
        quizStatus: normalizedQuizStatus,
        sortBy: normalizedSortBy,
        submissionIds: submissionIds,
      }),
      { signal: request.signal },
    )

    if (result.totalFiles === 0 || !result.stream) {
      return NextResponse.json(
        { error: 'Tidak ada berkas yang diunggah untuk data kiriman ini.' },
        { status: 404 },
      )
    }

    const safeFilename = result.filename.replace(/[\r\n"\\/]/g, '_')

    return new Response(result.stream, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${safeFilename}"`,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    if (error instanceof FormSubmissionError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error('Error exporting form files zip:', error)
    return NextResponse.json({ error: 'Gagal mengekspor berkas ZIP' }, { status: 500 })
  }
}

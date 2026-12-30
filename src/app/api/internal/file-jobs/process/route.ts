import { createHash, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { processQueuedFileUploadJobs } from '@/lib/file-sync'
import { readRequiredEnv } from '@/lib/env'

const DEFAULT_BATCH_SIZE = 10
const MAX_BATCH_SIZE = 50

function tokensMatch(provided: string, expected: string): boolean {
  const providedDigest = createHash('sha256').update(provided).digest()
  const expectedDigest = createHash('sha256').update(expected).digest()
  return timingSafeEqual(providedDigest, expectedDigest)
}

export async function POST(request: NextRequest) {
  const token = request.headers.get('x-worker-token')?.trim()
  const expectedToken = readRequiredEnv(process.env, 'INTERNAL_WORKER_TOKEN')

  if (!token || !tokensMatch(token, expectedToken)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const batchParam = request.nextUrl.searchParams.get('batch')
  let batchSize = DEFAULT_BATCH_SIZE
  if (batchParam !== null) {
    const parsed = Number(batchParam)
    if (!batchParam.trim() || !Number.isInteger(parsed) || parsed < 1) {
      return NextResponse.json({ error: 'Parameter batch tidak valid' }, { status: 400 })
    }
    batchSize = Math.min(parsed, MAX_BATCH_SIZE)
  }

  const result = await processQueuedFileUploadJobs(batchSize)
  return NextResponse.json(result)
}

import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/auth'
import { isAllowedOrigin } from '@/lib/csrf'
import { prisma } from '@/lib/prisma'
import { recordFileUpload } from '@/lib/file-storage'
import { validateUploadFile, MAX_GLOBAL_FILE_SIZE_MB } from '@/lib/file-upload-validation'
import { stripImageMetadata } from '@/lib/image-exif'
import { rateLimitAsync } from '@/lib/rate-limit'
import { PayloadTooLargeError, readLimitedFormData } from '@/lib/stream-limit'

const MAX_REQUEST_BYTES = 55 * 1024 * 1024
const ADMIN_UPLOAD_RATE_LIMIT = { limit: 60, windowMs: 600_000 } // 60 uploads per 10 minutes per admin

export async function POST(request: Request): Promise<Response> {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan' }, { status: 403 })
  }

  const contentLengthHeader = request.headers.get('content-length')
  if (contentLengthHeader !== null) {
    const trimmed = contentLengthHeader.trim()
    const parsed = Number(trimmed)
    if (!trimmed || !/^\d+$/.test(trimmed) || !Number.isFinite(parsed) || parsed < 0) {
      return NextResponse.json({ error: 'Header Content-Length tidak valid' }, { status: 400 })
    }
    if (parsed > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: 'Ukuran payload melebihi batas 50 MB' }, { status: 413 })
    }
  }

  const session = await getAdminSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const adminKey = session.user?.email?.trim().toLowerCase() || 'unknown'
  const rl = await rateLimitAsync(`admin-upload:${adminKey}`, ADMIN_UPLOAD_RATE_LIMIT)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Terlalu banyak permintaan unggah berkas. Silakan coba lagi nanti.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
          'X-RateLimit-Limit': String(ADMIN_UPLOAD_RATE_LIMIT.limit),
          'X-RateLimit-Remaining': '0',
        },
      },
    )
  }

  let formData: FormData
  try {
    formData = await readLimitedFormData(request, MAX_REQUEST_BYTES)
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      return NextResponse.json({ error: 'Ukuran payload melebihi batas 50 MB' }, { status: 413 })
    }
    console.warn('[admin-file-upload] Gagal membaca multipart form data:', err)
    return NextResponse.json({ error: 'Format berkas atau form tidak valid' }, { status: 400 })
  }

  const fileEntry = formData.get('file')
  const submissionId = formData.get('submissionId')

  if (!fileEntry || !(fileEntry instanceof Blob)) {
    return NextResponse.json({ error: 'Berkas wajib dilampirkan' }, { status: 400 })
  }

  if (!submissionId || typeof submissionId !== 'string' || !submissionId.trim()) {
    return NextResponse.json({ error: 'submissionId wajib diisi' }, { status: 400 })
  }

  const cleanSubmissionId = submissionId.trim()

  // Verify that the submission exists
  const existingSubmissions = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id
    FROM "submissions"
    WHERE id = ${cleanSubmissionId}
    LIMIT 1
  `

  if (!existingSubmissions || existingSubmissions.length === 0) {
    return NextResponse.json({ error: 'Submission tidak ditemukan' }, { status: 404 })
  }

  const maxBytes = MAX_GLOBAL_FILE_SIZE_MB * 1024 * 1024
  if (fileEntry.size > maxBytes) {
    return NextResponse.json(
      {
        error: `Ukuran file (${(fileEntry.size / (1024 * 1024)).toFixed(1)} MB) melebihi batas maksimum ${MAX_GLOBAL_FILE_SIZE_MB} MB.`,
      },
      { status: 413 },
    )
  }

  const arrayBuffer = await fileEntry.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)
  const originalFilename = fileEntry instanceof File ? fileEntry.name : 'upload.bin'

  const validation = await validateUploadFile({
    buffer,
    originalFilename,
    allowedPreset: 'images_and_pdf',
    maxSizeMB: MAX_GLOBAL_FILE_SIZE_MB,
  })

  if (!validation.valid) {
    return NextResponse.json({ error: validation.error || 'Berkas tidak valid' }, { status: 400 })
  }

  const fileId = randomUUID()
  const sanitizedFilename = validation.sanitizedFilename ?? originalFilename
  const mime = validation.detectedMime ?? 'application/octet-stream'

  // FILE-27: Strip EXIF/GPS/comments metadata before storage (fail closed on malformed images)
  let cleanBuffer: Buffer
  try {
    cleanBuffer = stripImageMetadata(buffer, mime)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Berkas gambar tidak valid atau rusak.'
    return NextResponse.json({ error: message }, { status: 400 })
  }

  // Spool in local Postgres and queue for sync
  await recordFileUpload({
    fileId,
    originalFilename,
    sanitizedFilename,
    mime,
    size: cleanBuffer.byteLength,
    checksum: validation.checksum,
    payload: cleanBuffer,
  })

  // Link file directly to submission with field_id = NULL (marking it as admin origin)
  await prisma.$executeRaw`
    UPDATE "submission_files"
    SET
      submission_id = ${cleanSubmissionId},
      field_id = NULL,
      status = 'QUEUED',
      updated_at = NOW() AT TIME ZONE 'UTC'
    WHERE id = ${fileId}
  `

  return NextResponse.json(
    {
      success: true,
      file: {
        id: fileId,
        submissionId: cleanSubmissionId,
        fieldId: null,
        originalFilename,
        sanitizedFilename,
        mime,
        size: cleanBuffer.byteLength,
        status: 'QUEUED',
        origin: 'admin',
        createdAt: new Date().toISOString(),
      },
    },
    { status: 201 },
  )
}

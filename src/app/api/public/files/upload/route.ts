import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'node:crypto'
import { getClientIp, rateLimitAsync } from '@/lib/rate-limit'
import { readPositiveIntEnv } from '@/lib/env'
import { getPublicFormBySlug } from '@/lib/forms'
import { validateUploadFile, MAX_GLOBAL_FILE_SIZE_MB } from '@/lib/file-upload-validation'
import { recordFileUpload } from '@/lib/file-storage'
import { stripImageMetadata } from '@/lib/image-exif'
import { PayloadTooLargeError, readLimitedFormData } from '@/lib/stream-limit'

const MAX_REQUEST_BYTES = 55 * 1024 * 1024

function getUploadRateLimit() {
  return {
    limit: readPositiveIntEnv(process.env, 'PUBLIC_UPLOAD_RATE_LIMIT', 30, 5_000),
    windowMs: 600_000, // 10 minutes
  }
}

export async function POST(request: NextRequest) {
  try {
    const contentLengthHeader = request.headers.get('content-length')
    if (contentLengthHeader !== null) {
      const trimmed = contentLengthHeader.trim()
      const parsed = Number(trimmed)
      if (!trimmed || !/^\d+$/.test(trimmed) || !Number.isFinite(parsed) || parsed < 0) {
        return NextResponse.json({ error: 'Header Content-Length tidak valid.' }, { status: 400 })
      }
      if (parsed > MAX_REQUEST_BYTES) {
        return NextResponse.json({ error: 'Ukuran payload melebihi batas 50 MB' }, { status: 413 })
      }
    }

    const uploadRateLimit = getUploadRateLimit()
    const ip = getClientIp(request.headers)
    const rl = await rateLimitAsync(`public-file-upload:${ip}`, uploadRateLimit)

    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Terlalu banyak permintaan unggah file. Silakan coba lagi nanti.' },
        {
          status: 429,
          headers: {
            'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
            'X-RateLimit-Limit': String(uploadRateLimit.limit),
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
      return NextResponse.json(
        { error: 'Payload tidak valid. Gunakan format multipart/form-data.' },
        { status: 400 },
      )
    }

    const slug = formData.get('slug')
    const fieldId = formData.get('fieldId')
    const fileEntry = formData.get('file')

    if (!slug || typeof slug !== 'string') {
      return NextResponse.json({ error: 'Parameter slug form diperlukan.' }, { status: 400 })
    }

    if (!fieldId || typeof fieldId !== 'string') {
      return NextResponse.json({ error: 'Parameter fieldId diperlukan.' }, { status: 400 })
    }

    if (!fileEntry || !(fileEntry instanceof Blob)) {
      return NextResponse.json({ error: 'File tidak ditemukan dalam form data.' }, { status: 400 })
    }

    // Load form definition to verify field exists and get allowed file config
    const form = await getPublicFormBySlug(slug)
    if (!form) {
      return NextResponse.json({ error: 'Formulir tidak ditemukan.' }, { status: 404 })
    }

    const field = form.fields.find((f) => f.id === fieldId || f.name === fieldId)
    if (!field) {
      return NextResponse.json({ error: 'Field tidak ditemukan pada formulir ini.' }, { status: 400 })
    }

    if (field.type !== 'file') {
      return NextResponse.json({ error: 'Field bukan bertipe file upload.' }, { status: 400 })
    }

    const allowedPreset =
      (field as unknown as { allowedPreset?: string }).allowedPreset ?? 'images_and_pdf'
    const configuredMaxSizeMB =
      (field as unknown as { maxSizeMB?: number }).maxSizeMB ?? MAX_GLOBAL_FILE_SIZE_MB
    const maxSizeMB = Math.min(configuredMaxSizeMB, MAX_GLOBAL_FILE_SIZE_MB)
    const maxBytes = maxSizeMB * 1024 * 1024

    if (fileEntry.size > maxBytes) {
      return NextResponse.json(
        {
          error: `Ukuran file (${(fileEntry.size / (1024 * 1024)).toFixed(1)} MB) melebihi batas maksimum ${maxSizeMB} MB.`,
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
      allowedPreset,
      maxSizeMB,
    })

    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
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

    // Spool file to Postgres. Even if MinIO is degraded/down, this succeeds.
    await recordFileUpload({
      fileId,
      formId: form.id,
      fieldId: field.id,
      originalFilename,
      sanitizedFilename,
      mime,
      size: cleanBuffer.byteLength,
      checksum: validation.checksum,
      payload: cleanBuffer,
    })

    return NextResponse.json(
      {
        fileId,
        originalFilename,
        sanitizedFilename,
        size: cleanBuffer.byteLength,
        mime,
      },
      { status: 200 },
    )
  } catch (error) {
    console.error('Error in public file upload route:', error)
    return NextResponse.json(
      { error: 'Terjadi kesalahan pada server saat memproses unggahan berkas.' },
      { status: 500 },
    )
  }
}

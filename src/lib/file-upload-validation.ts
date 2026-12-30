import { createHash } from 'node:crypto'
import { fileTypeFromBuffer } from 'file-type'

export const MAX_GLOBAL_FILE_SIZE_MB = 50
const MAX_SANITIZED_FILENAME_LENGTH = 120

export const ALLOWED_MIME_PRESETS: Record<string, string[]> = {
  images: ['image/jpeg', 'image/png', 'image/webp'],
  pdf: ['application/pdf'],
  images_and_pdf: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
}

export const EXTENSION_BY_MIME: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
}

export function sanitizeFilename(filename: string): string {
  if (!filename || typeof filename !== 'string') {
    return 'upload'
  }

  // Remove path traversal and directory separators
  const basename = filename.split(/[/\\]/).pop() ?? 'upload'

  // Replace control characters and dangerous characters, strip leading dots,
  // and collapse consecutive dots.
  let sanitized = basename
    .replace(/[^\w\s.-]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .trim()

  if (sanitized.length > MAX_SANITIZED_FILENAME_LENGTH) {
    const dotIdx = sanitized.lastIndexOf('.')
    if (dotIdx > 0 && sanitized.length - dotIdx <= 16) {
      const ext = sanitized.slice(dotIdx)
      const base = sanitized.slice(0, MAX_SANITIZED_FILENAME_LENGTH - ext.length)
      sanitized = `${base}${ext}`
    } else {
      sanitized = sanitized.slice(0, MAX_SANITIZED_FILENAME_LENGTH)
    }
  }

  return sanitized.length > 0 ? sanitized : 'upload'
}

export function computeBufferChecksum(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex')
}

export interface FileUploadValidationResult {
  valid: boolean
  error?: string
  detectedMime?: string
  sanitizedFilename?: string
  checksum?: string
}

export async function validateUploadFile(params: {
  buffer: Buffer
  originalFilename: string
  allowedPreset?: string
  maxSizeMB?: number
}): Promise<FileUploadValidationResult> {
  const { buffer, originalFilename, allowedPreset = 'images_and_pdf' } = params
  const maxSizeMB = Math.min(params.maxSizeMB ?? MAX_GLOBAL_FILE_SIZE_MB, MAX_GLOBAL_FILE_SIZE_MB)
  const maxSizeBytes = maxSizeMB * 1024 * 1024

  if (!buffer || buffer.byteLength === 0) {
    return {
      valid: false,
      error: 'File kosong atau tidak valid.',
    }
  }

  if (buffer.byteLength > maxSizeBytes) {
    return {
      valid: false,
      error: `Ukuran file (${(buffer.byteLength / (1024 * 1024)).toFixed(1)} MB) melebihi batas maksimum ${maxSizeMB} MB.`,
    }
  }

  const detected = await fileTypeFromBuffer(buffer)
  if (!detected) {
    return {
      valid: false,
      error: 'Format file tidak dapat dikenali atau tidak didukung.',
    }
  }

  const allowedMimes = ALLOWED_MIME_PRESETS[allowedPreset] ?? ALLOWED_MIME_PRESETS.images_and_pdf
  if (!allowedMimes.includes(detected.mime)) {
    return {
      valid: false,
      error: `Tipe file '${detected.mime}' tidak diizinkan. Tipe yang diperbolehkan: ${allowedMimes.join(', ')}.`,
      detectedMime: detected.mime,
    }
  }

  const sanitizedFilename = sanitizeFilename(originalFilename)
  const dotIdx = sanitizedFilename.lastIndexOf('.')
  if (dotIdx > 0) {
    const ext = sanitizedFilename.slice(dotIdx).toLowerCase()
    const allowedExtensions = EXTENSION_BY_MIME[detected.mime]
    if (allowedExtensions && !allowedExtensions.includes(ext)) {
      return {
        valid: false,
        error: 'Ekstensi berkas tidak sesuai dengan isi berkas yang terdeteksi.',
        detectedMime: detected.mime,
      }
    }
  }

  const checksum = computeBufferChecksum(buffer)

  return {
    valid: true,
    detectedMime: detected.mime,
    sanitizedFilename,
    checksum,
  }
}

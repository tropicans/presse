import { PassThrough, Readable, Transform } from 'node:stream'
import { ZipArchive } from 'archiver'
import {
  FormSubmissionError,
  listAdminFormSubmissions,
  type AdminSubmissionFilters,
} from './forms'
import { getFileForServing } from './file-storage'
import * as storage from './storage'
import { sanitizeFilename } from './file-upload-validation'

const MAX_ARCHIVE_BYTES = 500 * 1024 * 1024 // 500 MB
const MAX_ARCHIVE_FILES = 1000

class ArchiveLimitExceededError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ArchiveLimitExceededError'
  }
}

export interface ExportFormFilesZipOptions {
  signal?: AbortSignal
}

export interface ExportFormFilesZipResult {
  filename: string
  totalFiles: number
  stream: ReadableStream | null
}

function getSubmitterIdentifier(answers: Record<string, string>): string {
  for (const [key, value] of Object.entries(answers)) {
    const k = key.toLowerCase()
    if ((k.includes('nama') || k.includes('name')) && value?.trim()) {
      return sanitizeFilename(value.trim())
    }
  }
  return ''
}

async function loadObjectStream(objectKey: string): Promise<Readable> {
  if ('getObjectStream' in storage && typeof storage.getObjectStream === 'function') {
    return storage.getObjectStream(objectKey)
  }
  const bytes = await storage.getObjectBytes(objectKey)
  return Readable.from(Buffer.from(bytes))
}

function waitForStreamEnd(stream: Readable): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false
    const onDone = () => {
      if (settled) return
      settled = true
      cleanup()
      resolve()
    }
    const onError = (err: Error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(err)
    }
    const cleanup = () => {
      stream.off('end', onDone)
      stream.off('close', onDone)
      stream.off('error', onError)
    }
    stream.once('end', onDone)
    stream.once('close', onDone)
    stream.once('error', onError)
  })
}

export async function exportAdminFormFilesZip(
  formId: string,
  filters?: Partial<AdminSubmissionFilters>,
  options?: ExportFormFilesZipOptions,
): Promise<ExportFormFilesZipResult> {
  const data = await listAdminFormSubmissions(formId, filters, {
    page: 1,
    pageSize: 2000,
  })

  if (!data) {
    return { filename: '', totalFiles: 0, stream: null }
  }

  const safeSlug = sanitizeFilename(data.form.slug)

  // Collect all files across submissions
  interface FileTask {
    fileId: string
    entryName: string
  }

  const tasks: FileTask[] = []
  const usedEntryNames = new Set<string>()

  data.items.forEach((item, index) => {
    const files = item.files ?? []
    if (files.length === 0) return

    const numPrefix = String(index + 1).padStart(3, '0')
    const submitter = getSubmitterIdentifier(item.answers)

    files.forEach((file) => {
      if (tasks.length >= MAX_ARCHIVE_FILES) {
        throw new FormSubmissionError(
          `Jumlah berkas melebihi batas maksimum ekspor ZIP (${MAX_ARCHIVE_FILES} berkas).`,
          413,
        )
      }

      const originalName = sanitizeFilename(
        file.sanitizedFilename || file.originalFilename || 'berkas',
      )

      const baseCandidate = submitter
        ? `${numPrefix}_${submitter}_${originalName}`
        : `${numPrefix}_${originalName}`
      const dotIdx = baseCandidate.lastIndexOf('.')
      const base = dotIdx > 0 ? baseCandidate.slice(0, dotIdx) : baseCandidate
      const ext = dotIdx > 0 ? baseCandidate.slice(dotIdx) : ''

      let candidateName = baseCandidate
      let counter = 1
      while (usedEntryNames.has(candidateName.toLowerCase())) {
        candidateName = `${base}_${counter}${ext}`
        counter++
      }
      usedEntryNames.add(candidateName.toLowerCase())

      tasks.push({
        fileId: file.id,
        entryName: candidateName,
      })
    })
  })

  if (tasks.length === 0) {
    return {
      filename: `berkas-${safeSlug}.zip`,
      totalFiles: 0,
      stream: null,
    }
  }

  const archive = new ZipArchive({ zlib: { level: 6 } })
  const passThrough = new PassThrough()
  archive.pipe(passThrough)

  archive.on('warning', (err) => {
    console.warn('[export-files-zip] Archive warning:', err)
  })

  archive.on('error', (err) => {
    console.error('[export-files-zip] Archive error:', err)
    passThrough.destroy(err)
  })

  const signal = options?.signal
  let aborted = false
  let activeStream: Readable | null = null

  const handleAbort = () => {
    aborted = true
    activeStream?.destroy(new Error('Ekspor dibatalkan oleh klien.'))
    archive.abort()
    passThrough.destroy(new Error('Ekspor dibatalkan oleh klien.'))
  }

  if (signal) {
    if (signal.aborted) {
      handleAbort()
    } else {
      signal.addEventListener('abort', handleAbort, { once: true })
    }
  }

  // Asynchronously stream file bytes into the archive with cumulative byte limit
  ;(async () => {
    let cumulativeBytes = 0
    try {
      for (const task of tasks) {
        if (aborted) break

        try {
          const fileRecord = await getFileForServing(task.fileId)
          if (!fileRecord || fileRecord.status === 'ORPHANED' || aborted) continue

          if (fileRecord.payload) {
            if (cumulativeBytes + fileRecord.payload.byteLength > MAX_ARCHIVE_BYTES) {
              throw new ArchiveLimitExceededError(
                'Total ukuran berkas melebihi batas maksimum ekspor ZIP (500 MB).',
              )
            }
            cumulativeBytes += fileRecord.payload.byteLength
            archive.append(fileRecord.payload, { name: task.entryName })
          } else if (fileRecord.status === 'SYNCED' && fileRecord.objectKey) {
            if (
              Number.isFinite(fileRecord.size) &&
              fileRecord.size > 0 &&
              cumulativeBytes + fileRecord.size > MAX_ARCHIVE_BYTES
            ) {
              throw new ArchiveLimitExceededError(
                'Total ukuran berkas melebihi batas maksimum ekspor ZIP (500 MB).',
              )
            }

            const sourceStream = await loadObjectStream(fileRecord.objectKey)
            if (aborted) {
              sourceStream.destroy()
              break
            }
            activeStream = sourceStream

            const limiter = new Transform({
              transform(chunk: Buffer, _encoding, callback) {
                cumulativeBytes += chunk.byteLength
                if (cumulativeBytes > MAX_ARCHIVE_BYTES) {
                  const limitErr = new ArchiveLimitExceededError(
                    'Total ukuran berkas melebihi batas maksimum ekspor ZIP (500 MB).',
                  )
                  sourceStream.destroy(limitErr)
                  callback(limitErr)
                  return
                }
                callback(null, chunk)
              },
            })

            sourceStream.on('error', (err) => {
              limiter.destroy(err)
            })
            sourceStream.pipe(limiter)

            const streamDone = waitForStreamEnd(limiter)
            archive.append(limiter, { name: task.entryName })
            await streamDone
            activeStream = null
          }
        } catch (fileErr) {
          activeStream = null
          if (fileErr instanceof ArchiveLimitExceededError || aborted) {
            throw fileErr
          }
          console.error(`[export-files-zip] Gagal memuat berkas ${task.fileId}:`, fileErr)
          // Continue with remaining files so one corrupt file doesn't block the whole export
        }
      }

      if (!aborted) {
        await archive.finalize()
      }
    } catch (finalErr) {
      if (!aborted) {
        console.error('[export-files-zip] Fatal error finalizing archive:', finalErr)
        archive.abort()
        passThrough.destroy(finalErr instanceof Error ? finalErr : new Error(String(finalErr)))
      }
    } finally {
      signal?.removeEventListener('abort', handleAbort)
    }
  })()

  const webStream = Readable.toWeb(passThrough) as ReadableStream
  const dateStr = new Date().toISOString().split('T')[0]
  const filename = `berkas-${safeSlug}-${dateStr}.zip`

  return {
    filename,
    totalFiles: tasks.length,
    stream: webStream,
  }
}

import type React from 'react'
import type {
  SubmissionColumn,
  SubmissionData,
  SubmissionFileMeta,
  SubmissionItem,
} from '@/components/form-submissions/types'

export const numberFormatter = new Intl.NumberFormat('id-ID')

export function getParticipantLabel(participantType: SubmissionItem['meta']['participantType']) {
  if (participantType === 'internal') return 'Internal'
  if (participantType === 'external') return 'Eksternal'
  return '-'
}

export function getParticipantClass(participantType: SubmissionItem['meta']['participantType']) {
  if (participantType === 'internal') return 'internal'
  if (participantType === 'external') return 'external'
  return 'neutral'
}

export function formatAnswer(value: string | undefined) {
  const normalized = value?.trim() ?? ''
  return normalized.length > 0 ? normalized : '-'
}

export function isSignatureImage(value: string | undefined) {
  return /^data:image\/(png|jpeg|jpg);base64,/i.test(value ?? '')
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0)} ${units[i]}`
}

export function getAnswerPreview(
  value: string | undefined,
  type: SubmissionColumn['type'],
  files?: SubmissionFileMeta[],
): React.ReactNode {
  if (type === 'signature' && isSignatureImage(value)) {
    return 'Tanda tangan tersimpan'
  }

  if (type === 'file') {
    const fileId = (value ?? '').trim()
    if (!fileId) return '-'
    const matching = files?.find((f) => f.id === fileId)
    const label = matching?.originalFilename || 'Unduh Berkas'
    return (
      <a
        href={`/api/files/${encodeURIComponent(fileId)}`}
        target="_blank"
        rel="noopener noreferrer"
        download
        className="submissions-file-link"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span>{label}</span>
      </a>
    )
  }

  if (type === 'checkbox') {
    const raw = (value ?? '').trim().toLowerCase()
    const isApproved = raw === 'true' || raw === '1' || raw === 'setuju' || raw === 'ya'
    if (isApproved) {
      return (
        <span className="submissions-agreement-badge">
          <span aria-hidden="true">✓</span>
          <span>Disetujui</span>
        </span>
      )
    }
    return '-'
  }

  const normalized = formatAnswer(value)
  return normalized.length > 140 ? `${normalized.slice(0, 140)}…` : normalized
}

export function getQuizPercentage(item: SubmissionItem) {
  if (!item.meta.quiz) return null
  return Math.round((item.meta.quiz.score / Math.max(item.meta.quiz.maxScore, 1)) * 100)
}

export function computeSubmissionsSummary(data: SubmissionData) {
  const quizItems = data.items.filter((item) => item.meta.quiz)
  const passedQuizCount = quizItems.filter((item) => item.meta.quiz?.passed).length
  const failedQuizCount = quizItems.filter((item) => item.meta.quiz && !item.meta.quiz.passed).length
  const internalCount = data.items.filter((item) => item.meta.participantType === 'internal').length
  const externalCount = data.items.filter((item) => item.meta.participantType === 'external').length

  const averageQuizPercentage = quizItems.length > 0
    ? Math.round(
        (quizItems.reduce((sum, item) => {
          const quiz = item.meta.quiz
          if (!quiz) return sum
          return sum + ((quiz.score / Math.max(quiz.maxScore, 1)) * 100)
        }, 0) / quizItems.length) * 10
      ) / 10
    : null

  const passRate = quizItems.length > 0
    ? Math.round((passedQuizCount / quizItems.length) * 100)
    : null

  const bestQuizSubmission = data.items.reduce<SubmissionItem | null>((best, item) => {
    const currentPercentage = getQuizPercentage(item)
    const bestPercentage = best ? getQuizPercentage(best) : null
    if (currentPercentage === null) return best
    if (bestPercentage === null || currentPercentage > bestPercentage) return item
    return best
  }, null)

  return {
    passedQuizCount,
    failedQuizCount,
    internalCount,
    externalCount,
    averageQuizPercentage,
    passRate,
    bestQuizSubmission,
    bestQuizPercentage: bestQuizSubmission ? getQuizPercentage(bestQuizSubmission) : null,
  }
}

export async function downloadResponseBlob(res: Response, fallbackFilename: string): Promise<string> {
  const contentDisposition = res.headers.get('Content-Disposition')
  let filename = fallbackFilename
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="(.+?)"/)
    if (match && match[1]) {
      filename = match[1]
    }
  }

  const blob = await res.blob()
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  window.URL.revokeObjectURL(url)
  document.body.removeChild(link)
  return filename
}

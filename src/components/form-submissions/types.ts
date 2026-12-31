export interface SubmissionFileMeta {
  id: string
  submissionId: string
  fieldId: string | null
  originalFilename: string
  sanitizedFilename: string
  mime: string
  size: number
  status: 'PENDING_UPLOAD' | 'QUEUED' | 'SYNCED' | 'FAILED' | 'ORPHANED'
  origin: 'participant' | 'admin'
  createdAt: string
}

export interface SubmissionColumn {
  id: string
  name: string
  label: string
  type: 'text' | 'textarea' | 'radio' | 'select' | 'likert' | 'signature' | 'yes_no' | 'checkbox' | 'file'
}

export interface SubmissionItem {
  id: string
  createdAt: string
  answers: Record<string, string>
  files?: SubmissionFileMeta[]
  meta: {
    participantType: 'internal' | 'external' | null
    quiz: {
      score: number
      maxScore: number
      correctAnswers: number
      totalQuestions: number
      passingScore: number
      passed: boolean
    } | null
  }
}

export interface SubmissionData {
  form: {
    id: string
    slug: string
    title: string
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  }
  totalItems: number
  filteredItems: number
  page: number
  pageSize: number
  totalPages: number
  hasParticipantType: boolean
  hasQuiz: boolean
  columns: SubmissionColumn[]
  items: SubmissionItem[]
}

export interface AiAnalysisRecord {
  id: string
  formId: string
  analysisText: string
  analyzedCount: number
  modelUsed: string
  createdAt: string
  updatedAt: string
}

export type ParticipantFilter = 'all' | 'internal' | 'external'
export type QuizFilter = 'all' | 'passed' | 'failed' | 'ungraded'
export type SubmissionSortBy = 'newest' | 'oldest' | 'score-desc' | 'score-asc'

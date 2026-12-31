import type {
  AdminFormSubmissionItem,
  AdminSubmissionFilters,
  AdminSubmissionPagination,
} from '@/lib/form-types'

export const DEFAULT_ADMIN_SUBMISSION_PAGE_SIZE = 20
export const MAX_ADMIN_SUBMISSION_PAGE_SIZE = 100

function getDefaultAdminSubmissionFilters(): AdminSubmissionFilters {
  return {
    participantType: 'all',
    quizStatus: 'all',
    sortBy: 'newest',
  }
}

export function normalizeAdminSubmissionFilters(
  filters?: Partial<AdminSubmissionFilters>,
): AdminSubmissionFilters {
  const defaults = getDefaultAdminSubmissionFilters()

  return {
    participantType:
      filters?.participantType === 'internal' || filters?.participantType === 'external'
        ? filters.participantType
        : defaults.participantType,
    quizStatus:
      filters?.quizStatus === 'passed'
      || filters?.quizStatus === 'failed'
      || filters?.quizStatus === 'ungraded'
        ? filters.quizStatus
        : defaults.quizStatus,
    sortBy:
      filters?.sortBy === 'oldest'
      || filters?.sortBy === 'score-desc'
      || filters?.sortBy === 'score-asc'
        ? filters.sortBy
        : defaults.sortBy,
    submissionIds: filters?.submissionIds,
  }
}

export function normalizeAdminSubmissionPagination(
  pagination?: Partial<AdminSubmissionPagination>,
  maxPageSize = MAX_ADMIN_SUBMISSION_PAGE_SIZE,
): AdminSubmissionPagination {
  const requestedPage = pagination?.page ?? 1
  const requestedPageSize = pagination?.pageSize ?? DEFAULT_ADMIN_SUBMISSION_PAGE_SIZE
  const page = Number.isFinite(requestedPage) && requestedPage > 0
    ? Math.floor(requestedPage)
    : 1
  const pageSize = Number.isFinite(requestedPageSize) && requestedPageSize > 0
    ? Math.min(Math.floor(requestedPageSize), maxPageSize)
    : DEFAULT_ADMIN_SUBMISSION_PAGE_SIZE

  return { page, pageSize }
}

export function paginateAdminSubmissions(
  items: AdminFormSubmissionItem[],
  pagination?: Partial<AdminSubmissionPagination>,
  maxPageSize = MAX_ADMIN_SUBMISSION_PAGE_SIZE,
) {
  const normalizedPagination = normalizeAdminSubmissionPagination(pagination, maxPageSize)
  const start = (normalizedPagination.page - 1) * normalizedPagination.pageSize
  return items.slice(start, start + normalizedPagination.pageSize)
}

function getQuizScoreRatio(item: AdminFormSubmissionItem) {
  const quiz = item.meta.quiz

  if (!quiz || quiz.maxScore <= 0) {
    return null
  }

  return quiz.score / quiz.maxScore
}

export function applyAdminSubmissionFilters(
  items: AdminFormSubmissionItem[],
  filters?: Partial<AdminSubmissionFilters>,
) {
  const normalizedFilters = normalizeAdminSubmissionFilters(filters)

  return [...items]
    .filter((item) => {
      if (
        normalizedFilters.participantType !== 'all'
        && item.meta.participantType !== normalizedFilters.participantType
      ) {
        return false
      }

      if (normalizedFilters.quizStatus === 'passed' && item.meta.quiz?.passed !== true) {
        return false
      }

      if (normalizedFilters.quizStatus === 'failed' && (!item.meta.quiz || item.meta.quiz.passed !== false)) {
        return false
      }

      if (normalizedFilters.quizStatus === 'ungraded' && item.meta.quiz) {
        return false
      }

      if (normalizedFilters.submissionIds && normalizedFilters.submissionIds.length > 0) {
        if (!normalizedFilters.submissionIds.includes(item.id)) {
          return false
        }
      }

      return true
    })
    .sort((left, right) => {
      if (normalizedFilters.sortBy === 'oldest') {
        return new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()
      }

      if (normalizedFilters.sortBy === 'score-desc') {
        return (getQuizScoreRatio(right) ?? -1) - (getQuizScoreRatio(left) ?? -1)
      }

      if (normalizedFilters.sortBy === 'score-asc') {
        return (getQuizScoreRatio(left) ?? Number.MAX_SAFE_INTEGER)
          - (getQuizScoreRatio(right) ?? Number.MAX_SAFE_INTEGER)
      }

      return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
    })
}

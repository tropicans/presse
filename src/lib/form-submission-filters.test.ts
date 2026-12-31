import { describe, expect, it } from 'vitest'
import type { AdminFormSubmissionItem } from './form-types'
import {
  applyAdminSubmissionFilters,
  DEFAULT_ADMIN_SUBMISSION_PAGE_SIZE,
  MAX_ADMIN_SUBMISSION_PAGE_SIZE,
  normalizeAdminSubmissionFilters,
  normalizeAdminSubmissionPagination,
  paginateAdminSubmissions,
} from './form-submission-filters'

const sampleItems: AdminFormSubmissionItem[] = [
  {
    id: 's1',
    createdAt: '2026-12-01T10:00:00.000Z',
    answers: { nama: 'Satu' },
    meta: {
      participantType: 'internal',
      quiz: { score: 8, maxScore: 10, correctAnswers: 8, totalQuestions: 10, passingScore: 7, passed: true },
    },
  },
  {
    id: 's2',
    createdAt: '2026-12-02T10:00:00.000Z',
    answers: { nama: 'Dua' },
    meta: {
      participantType: 'external',
      quiz: { score: 4, maxScore: 10, correctAnswers: 4, totalQuestions: 10, passingScore: 7, passed: false },
    },
  },
  {
    id: 's3',
    createdAt: '2026-12-03T10:00:00.000Z',
    answers: { nama: 'Tiga' },
    meta: {
      participantType: 'internal',
      quiz: null,
    },
  },
]

describe('form-submission-filters', () => {
  it('normalizes invalid filter values back to defaults', () => {
    expect(
      normalizeAdminSubmissionFilters({
        participantType: 'bogus' as 'all',
        quizStatus: 'unknown' as 'all',
        sortBy: 'random' as 'newest',
      }),
    ).toEqual({
      participantType: 'all',
      quizStatus: 'all',
      sortBy: 'newest',
      submissionIds: undefined,
    })
  })

  it('normalizes and clamps pagination boundaries', () => {
    expect(normalizeAdminSubmissionPagination({ page: -1, pageSize: 0 })).toEqual({
      page: 1,
      pageSize: DEFAULT_ADMIN_SUBMISSION_PAGE_SIZE,
    })
    expect(normalizeAdminSubmissionPagination({ page: 2.9, pageSize: 500 })).toEqual({
      page: 2,
      pageSize: MAX_ADMIN_SUBMISSION_PAGE_SIZE,
    })
    expect(paginateAdminSubmissions(sampleItems, { page: 2, pageSize: 2 }).map((i) => i.id)).toEqual(['s3'])
  })

  it('filters by participantType, quizStatus, and submissionIds and sorts cleanly', () => {
    expect(applyAdminSubmissionFilters(sampleItems, { participantType: 'external' }).map((i) => i.id)).toEqual(['s2'])
    expect(applyAdminSubmissionFilters(sampleItems, { quizStatus: 'passed' }).map((i) => i.id)).toEqual(['s1'])
    expect(applyAdminSubmissionFilters(sampleItems, { quizStatus: 'failed' }).map((i) => i.id)).toEqual(['s2'])
    expect(applyAdminSubmissionFilters(sampleItems, { quizStatus: 'ungraded' }).map((i) => i.id)).toEqual(['s3'])
    expect(applyAdminSubmissionFilters(sampleItems, { submissionIds: ['s1', 's3'] }).map((i) => i.id)).toEqual(['s3', 's1'])
    expect(applyAdminSubmissionFilters(sampleItems, { sortBy: 'oldest' }).map((i) => i.id)).toEqual(['s1', 's2', 's3'])
    expect(applyAdminSubmissionFilters(sampleItems, { sortBy: 'score-desc' }).map((i) => i.id)).toEqual(['s1', 's2', 's3'])
    expect(applyAdminSubmissionFilters(sampleItems, { sortBy: 'score-asc' }).map((i) => i.id)).toEqual(['s2', 's1', 's3'])
  })
})

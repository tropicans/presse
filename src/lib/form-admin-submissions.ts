import type { JsonValue } from '@prisma/client/runtime/client'
import { prisma } from '@/lib/prisma'
import { deleteSubmissionFiles } from '@/lib/file-storage'
import {
  computeAnalyticsKPIs,
  computeDailyVolume,
  computeQuestionDistributions,
  filterSubmissions,
  type DateRangeFilter,
  type ParticipantFilter,
  type SubmissionColumn,
  type SubmissionItem,
} from '@/lib/form-analytics'
import { ADMIN_EXCEL_EXPORT_ROW_LIMIT } from '@/lib/form-excel-export'
import { ATTENDANCE_FORM_SLUG } from '@/lib/form-settings'
import {
  applyAdminSubmissionFilters,
  MAX_ADMIN_SUBMISSION_PAGE_SIZE,
  normalizeAdminSubmissionPagination,
  paginateAdminSubmissions,
} from '@/lib/form-submission-filters'
import { readSubmissionMeta } from '@/lib/form-submission-validation'
import {
  FormSubmissionError,
  type AdminFormDetail,
  type AdminFormSubmissionItem,
  type AdminFormSubmissionsResult,
  type AdminSubmissionFileItem,
  type AdminSubmissionFilters,
  type AdminSubmissionPagination,
  type FormAnalyticsOptions,
  type FormAnalyticsResult,
} from '@/lib/form-types'

interface SubmissionRow {
  id: string
  createdAt: Date
  fieldId: string
  valueText: string | null
  pathJson: JsonValue | null
}

interface SubmissionAnswerRow {
  fieldId: string
  valueText: string | null
}

export async function listAdminFormSubmissionsRecord(
  id: string,
  getAdminFormDetail: (formId: string) => Promise<AdminFormDetail | null>,
  filters?: Partial<AdminSubmissionFilters>,
  pagination?: Partial<AdminSubmissionPagination>,
): Promise<AdminFormSubmissionsResult | null> {
  const detail = await getAdminFormDetail(id)

  if (!detail) {
    return null
  }

  const rows = await prisma.$queryRaw<SubmissionRow[]>`
    SELECT
      s.id,
      s.created_at AS "createdAt",
      s.path_json AS "pathJson",
      sa.field_id AS "fieldId",
      sa.value_text AS "valueText"
    FROM submissions s
    LEFT JOIN submission_answers sa ON sa.submission_id = s.id
    WHERE s.form_id = ${id}
    ORDER BY s.created_at DESC, sa.created_at ASC
  `

  const itemsById = new Map<string, AdminFormSubmissionItem>()

  for (const row of rows) {
    const item = itemsById.get(row.id) ?? {
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      answers: {},
      meta: readSubmissionMeta(row.pathJson),
    }

    const field = detail.fields.find((candidate) => candidate.id === row.fieldId)
    if (field) {
      item.answers[field.name] = row.valueText ?? ''
    }

    itemsById.set(row.id, item)
  }

  const allItems = Array.from(itemsById.values())
  const filteredItems = applyAdminSubmissionFilters(allItems, filters)
  const maxPageLimit = pagination?.pageSize === ADMIN_EXCEL_EXPORT_ROW_LIMIT
    ? ADMIN_EXCEL_EXPORT_ROW_LIMIT
    : pagination?.pageSize && pagination.pageSize > MAX_ADMIN_SUBMISSION_PAGE_SIZE
      ? Math.min(pagination.pageSize, 1000)
      : MAX_ADMIN_SUBMISSION_PAGE_SIZE
  const normalizedPagination = normalizeAdminSubmissionPagination(
    pagination,
    maxPageLimit,
  )
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / normalizedPagination.pageSize))
  const safePage = Math.min(normalizedPagination.page, totalPages)
  const safePagination = { ...normalizedPagination, page: safePage }

  return {
    form: {
      id: detail.id,
      slug: detail.slug,
      title: detail.title,
      status: detail.status,
    },
    totalItems: allItems.length,
    hasParticipantType: allItems.some((item) => item.meta.participantType !== null),
    hasQuiz: allItems.some((item) => item.meta.quiz !== null),
    columns: detail.fields.map((field) => ({
      id: field.id,
      name: field.name,
      label: field.label,
      type: field.type,
    })),
    items: await (async () => {
      const pagedItems = paginateAdminSubmissions(filteredItems, safePagination, normalizedPagination.pageSize)
      const pageSubmissionIds = pagedItems.map((item) => item.id)

      if (pageSubmissionIds.length > 0) {
        try {
          const fileRows = await prisma.$queryRaw<Array<{
            id: string
            submissionId: string
            fieldId: string | null
            originalFilename: string
            sanitizedFilename: string
            mime: string
            size: number
            status: string
            createdAt: Date
          }>>`
            SELECT
              id,
              submission_id AS "submissionId",
              field_id AS "fieldId",
              original_filename AS "originalFilename",
              sanitized_filename AS "sanitizedFilename",
              mime,
              size,
              status,
              created_at AS "createdAt"
            FROM "submission_files"
            WHERE submission_id = ANY(${pageSubmissionIds})
            ORDER BY created_at ASC
          `

          const filesBySubId = new Map<string, AdminSubmissionFileItem[]>()
          for (const row of fileRows) {
            const list = filesBySubId.get(row.submissionId) ?? []
            list.push({
              id: row.id,
              submissionId: row.submissionId,
              fieldId: row.fieldId,
              originalFilename: row.originalFilename,
              sanitizedFilename: row.sanitizedFilename,
              mime: row.mime,
              size: Number(row.size),
              status: row.status as AdminSubmissionFileItem['status'],
              origin: row.fieldId ? 'participant' : 'admin',
              createdAt: row.createdAt.toISOString(),
            })
            filesBySubId.set(row.submissionId, list)
          }

          for (const item of pagedItems) {
            item.files = filesBySubId.get(item.id) ?? []
          }
        } catch (err) {
          console.warn('[listAdminFormSubmissions] Gagal mengambil relasi berkas submission:', err)
          for (const item of pagedItems) {
            item.files = []
          }
        }
      }

      return pagedItems
    })(),
    filteredItems: filteredItems.length,
    page: safePagination.page,
    pageSize: safePagination.pageSize,
    totalPages,
  }
}

export async function deleteAdminFormSubmissionRecord(
  formId: string,
  submissionId: string,
  getAdminFormDetail: (id: string) => Promise<AdminFormDetail | null>,
) {
  const detail = await getAdminFormDetail(formId)

  if (!detail) {
    throw new FormSubmissionError('Form tidak ditemukan', 404)
  }

  const submissionRows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id
    FROM submissions
    WHERE id = ${submissionId} AND form_id = ${formId}
    LIMIT 1
  `

  if (submissionRows.length === 0) {
    throw new FormSubmissionError('Submission tidak ditemukan', 404)
  }

  const answers = await prisma.$queryRaw<SubmissionAnswerRow[]>`
    SELECT
      field_id AS "fieldId",
      value_text AS "valueText"
    FROM submission_answers
    WHERE submission_id = ${submissionId}
  `

  const nipField = detail.fields.find((field) => field.name === 'nipNrp')
  const nipValue = nipField
    ? answers.find((answer) => answer.fieldId === nipField.id)?.valueText?.trim() ?? ''
    : ''

  // Cascade cleanup for attached files (MinIO objects, jobs, and submission_files)
  await deleteSubmissionFiles(submissionId)

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      DELETE FROM submission_jobs
      WHERE submission_id = ${submissionId}
    `

    await tx.$executeRaw`
      DELETE FROM submissions
      WHERE id = ${submissionId} AND form_id = ${formId}
    `

    if (detail.slug === ATTENDANCE_FORM_SLUG && nipValue) {
      await tx.attendance.deleteMany({
        where: { nipNrp: nipValue },
      })
    }
  })

  return { success: true }
}

export async function getFormAnalyticsRecord(
  id: string,
  getAdminFormDetail: (formId: string) => Promise<AdminFormDetail | null>,
  options?: FormAnalyticsOptions,
): Promise<FormAnalyticsResult | null> {
  const detail = await getAdminFormDetail(id)

  if (!detail) {
    return null
  }

  const rows = await prisma.$queryRaw<SubmissionRow[]>`
    SELECT
      s.id,
      s.created_at AS "createdAt",
      s.path_json AS "pathJson",
      sa.field_id AS "fieldId",
      sa.value_text AS "valueText"
    FROM submissions s
    LEFT JOIN submission_answers sa ON sa.submission_id = s.id
    WHERE s.form_id = ${id}
    ORDER BY s.created_at DESC, sa.created_at ASC
  `

  const itemsById = new Map<string, SubmissionItem>()

  for (const row of rows) {
    const item = itemsById.get(row.id) ?? {
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      answers: {},
      meta: readSubmissionMeta(row.pathJson),
    }

    const field = detail.fields.find((candidate) => candidate.id === row.fieldId)
    if (field) {
      item.answers[field.name] = row.valueText ?? ''
    }

    itemsById.set(row.id, item)
  }

  const allItems = Array.from(itemsById.values())
  const dateRange: DateRangeFilter =
    options?.range === '7d' || options?.range === '30d' || options?.range === 'month'
      ? options.range
      : 'all'
  const participantFilter: ParticipantFilter =
    options?.participantType === 'internal' || options?.participantType === 'external'
      ? options.participantType
      : 'all'
  const searchQuery = (options?.search ?? '').trim()

  const filtered = filterSubmissions(allItems, dateRange, participantFilter, searchQuery)

  const columns: SubmissionColumn[] = detail.fields.map((field) => ({
    id: field.id,
    name: field.name,
    label: field.label,
    type: field.type,
  }))

  const hasParticipantType = allItems.some(
    (item) => item.meta?.participantType !== null && item.meta?.participantType !== undefined,
  )
  const hasQuiz = allItems.some(
    (item) => item.meta?.quiz !== null && item.meta?.quiz !== undefined,
  )
  const kpis = computeAnalyticsKPIs(filtered, allItems.length, hasQuiz)
  const dailyVolume = computeDailyVolume(filtered)
  const questionDistributions = computeQuestionDistributions(columns, filtered)

  return {
    form: {
      id: detail.id,
      slug: detail.slug,
      title: detail.title,
      status: detail.status,
    },
    totalItems: allItems.length,
    filteredItems: filtered.length,
    hasParticipantType,
    hasQuiz,
    columns,
    kpis,
    dailyVolume,
    questionDistributions,
  }
}

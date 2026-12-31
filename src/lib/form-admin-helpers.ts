import type { JsonValue } from '@prisma/client/runtime/client'
import { prisma } from '@/lib/prisma'
import {
  CONDITIONAL_ROUTE_SUBMIT,
  createConditionalRouteKey,
  createDefaultFormPages,
} from '@/lib/form-settings'
import type {
  AdminEditableFieldOption,
  AdminFormListItem,
  AdminFormPage,
  FieldType,
  FileFieldPreset,
  FormConditionalRoute,
  FormFieldType,
  FormMode,
  FormPageDefinition,
  QuizSettings,
} from '@/lib/form-types'

export interface AdminFormRow {
  id: string
  slug: string
  title: string
  description: string | null
  successMessage: string | null
  status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  mode?: FormMode
  settingsJson?: JsonValue | null
  updatedAt?: Date
  submissionCount?: number
}

export interface AdminFieldRow {
  id: string
  formId: string
  label: string
  type: FieldType
  order: number
  required: boolean
  placeholder: string | null
}

export interface AdminFieldOptionRow {
  fieldId: string
  label: string
  value: string
  order: number
  isCorrect: boolean
  points: number
}

interface QuizSummaryRow {
  formId: string
  totalQuizSubmissions: number
  passedCount: number
  failedCount: number
  averageScorePercentage: number | null
}

export interface UpdateAdminFormPayload {
  title: string
  description: string
  successMessage: string
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  mode: FormMode
  quizSettings: QuizSettings
  pages: AdminFormPage[]
  fields: Array<{
    id: string
    type: FormFieldType
    label: string
    required: boolean
    placeholder?: string
    pageId: string
    options?: AdminEditableFieldOption[]
    copyFromFieldId?: string
    copyFromLabel?: string
    maxSizeMB?: number
    allowedPreset?: FileFieldPreset
    maxFiles?: number
  }>
}

export interface FormAdminDeps {
  seedAttendanceTemplate: () => Promise<void>
  getFormRowsById: (id: string) => Promise<{
    form: AdminFormRow
    fields: AdminFieldRow[]
    options: AdminFieldOptionRow[]
  } | null>
  invalidatePublicFormCache: (slug?: string) => void
  resolveFormFieldType: <T extends { isCorrect: boolean }>(
    type: FieldType,
    options: T[],
  ) => FormFieldType | null
  mapFieldName: (field: Pick<AdminFieldRow, 'id' | 'label' | 'order'>) => string
  buildAdminOptionsByField: (options: AdminFieldOptionRow[]) => Record<string, AdminEditableFieldOption[]>
  slugify: (value: string) => string
  randomId: (prefix: string) => string
}

export function mapFormFieldTypeToDb(type: FormFieldType): FieldType {
  switch (type) {
    case 'text':
      return 'SHORT_TEXT'
    case 'textarea':
      return 'LONG_TEXT'
    case 'radio':
    case 'likert':
      return 'RADIO'
    case 'select':
      return 'SELECT'
    case 'signature':
      return 'SIGNATURE'
    case 'yes_no':
      return 'YES_NO'
    case 'checkbox':
      return 'CHECKBOX'
    case 'file':
      return 'FILE'
  }
}

export function normalizeAdminFormPages(
  pages: AdminFormPage[] | undefined,
  fields: Array<{ id: string; pageId?: string }>,
) {
  const uniqueFieldIds = Array.from(new Set(fields.map((field) => field.id)))
  const fallbackPages = createDefaultFormPages(uniqueFieldIds).map((page) => ({ id: page.id }))
  const inputPages = pages && pages.length > 0 ? pages : fallbackPages

  const normalizedPages = inputPages.map((page, index) => ({
    id: page.id?.trim() || `page-${index + 1}`,
  }))

  const pageIds = new Set(normalizedPages.map((page) => page.id))
  const firstPageId = normalizedPages[0]?.id ?? 'page-1'
  const fieldsByPageId = new Map<string, string[]>()

  for (const page of normalizedPages) {
    fieldsByPageId.set(page.id, [])
  }

  for (const field of fields) {
    const pageId = field.pageId && pageIds.has(field.pageId) ? field.pageId : firstPageId
    fieldsByPageId.get(pageId)?.push(field.id)
  }

  return normalizedPages.map<FormPageDefinition>((page) => ({
    id: page.id,
    fieldIds: fieldsByPageId.get(page.id) ?? [],
  }))
}

export function normalizeAdminConditionalRoutes(
  fields: Array<{
    id: string
    type: FormFieldType
    options?: AdminEditableFieldOption[]
  }>,
  pages: FormPageDefinition[],
) {
  const pageIndexById = new Map(pages.map((page, index) => [page.id, index]))
  const pageIdByFieldId = new Map<string, string>()
  const seenKeys = new Set<string>()
  const routes: FormConditionalRoute[] = []

  for (const page of pages) {
    for (const fieldId of page.fieldIds) {
      pageIdByFieldId.set(fieldId, page.id)
    }
  }

  for (const field of fields) {
    if (field.type !== 'radio' && field.type !== 'select') continue
    const currentPageId = pageIdByFieldId.get(field.id)
    const currentPageIndex = currentPageId ? pageIndexById.get(currentPageId) ?? -1 : -1
    if (currentPageIndex < 0) continue

    const allowedPageIds = new Set(pages.slice(currentPageIndex + 1).map((page) => page.id))
    for (const option of field.options ?? []) {
      const optionLabel = option.label.trim()
      const nextPageId = option.nextPageId?.trim()
      if (!optionLabel || !nextPageId) continue
      if (nextPageId !== CONDITIONAL_ROUTE_SUBMIT && !allowedPageIds.has(nextPageId)) continue

      const key = createConditionalRouteKey(field.id, optionLabel)
      if (seenKeys.has(key)) continue
      seenKeys.add(key)
      routes.push({ fieldId: field.id, optionLabel, nextPageId })
    }
  }

  return routes
}

export async function listAdminFormsRecord(
  seedAttendanceTemplate: () => Promise<void>,
): Promise<AdminFormListItem[]> {
  await seedAttendanceTemplate()

  const rows = await prisma.$queryRaw<AdminFormRow[]>`
    SELECT
      f.id,
      f.slug,
      f.title,
      f.description,
      f.success_message AS "successMessage",
      f.status::text AS status,
      f.mode::text AS mode,
      f.updated_at AS "updatedAt",
      COUNT(s.id)::int AS "submissionCount"
    FROM forms f
    LEFT JOIN submissions s ON s.form_id = f.id
    GROUP BY f.id
    ORDER BY f.updated_at DESC, f.created_at DESC
  `

  const quizRows = await prisma.$queryRaw<QuizSummaryRow[]>`
    SELECT
      s.form_id AS "formId",
      COUNT(*) FILTER (
        WHERE jsonb_typeof(s.path_json -> 'quiz') = 'object'
      )::int AS "totalQuizSubmissions",
      COUNT(*) FILTER (
        WHERE jsonb_typeof(s.path_json -> 'quiz') = 'object'
          AND COALESCE(s.path_json -> 'quiz' ->> 'passed', 'false') = 'true'
      )::int AS "passedCount",
      COUNT(*) FILTER (
        WHERE jsonb_typeof(s.path_json -> 'quiz') = 'object'
          AND COALESCE(s.path_json -> 'quiz' ->> 'passed', 'false') <> 'true'
      )::int AS "failedCount",
      ROUND(
        AVG(
          CASE
            WHEN jsonb_typeof(s.path_json -> 'quiz') = 'object'
              AND COALESCE(s.path_json -> 'quiz' ->> 'maxScore', '') <> ''
              AND (s.path_json -> 'quiz' ->> 'maxScore')::numeric > 0
            THEN (
              ((s.path_json -> 'quiz' ->> 'score')::numeric
                / (s.path_json -> 'quiz' ->> 'maxScore')::numeric) * 100
            )
            ELSE NULL
          END
        ),
        1
      )::float8 AS "averageScorePercentage"
    FROM submissions s
    GROUP BY s.form_id
  `

  const quizSummaryByFormId = new Map(quizRows.map((row) => [row.formId, row]))

  return rows.map((row) => ({
    quizSummary: row.mode === 'QUIZ' || row.mode === 'ATTENDANCE'
      ? (() => {
          const quizRow = quizSummaryByFormId.get(row.id)
          const totalQuizSubmissions = quizRow?.totalQuizSubmissions ?? 0
          const passedCount = quizRow?.passedCount ?? 0
          const failedCount = quizRow?.failedCount ?? 0

          return {
            totalQuizSubmissions,
            passedCount,
            failedCount,
            passRate: totalQuizSubmissions > 0
              ? Math.round((passedCount / totalQuizSubmissions) * 100)
              : null,
            averageScorePercentage: quizRow?.averageScorePercentage ?? null,
          }
        })()
      : null,
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    status: row.status ?? 'DRAFT',
    mode: row.mode ?? 'STANDARD',
    submissionCount: row.submissionCount ?? 0,
    updatedAt: row.updatedAt?.toISOString() ?? new Date().toISOString(),
  }))
}

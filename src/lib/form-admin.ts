import { revalidatePath } from 'next/cache'
import type { JsonValue } from '@prisma/client/runtime/client'
import { prisma } from '@/lib/prisma'
import {
  ATTENDANCE_FORM_ID,
  ATTENDANCE_FORM_SLUG,
  CONDITIONAL_ROUTE_SUBMIT,
  createConditionalRouteKey,
  createDefaultFormPages,
  DEFAULT_QUIZ_PASS_PERCENTAGE,
  normalizePassingPercentage,
  readFormConditionalRoutes,
  readFormCopyRules,
  readFormFileConfigs,
  readFormPages,
  readFormWorkflow,
  readQuizSettings,
  serializeFormSettings,
} from '@/lib/form-settings'
import {
  getFormTemplateById,
  type FormTemplateId,
} from '@/lib/form-templates'
import {
  FormSubmissionError,
  type AdminEditableFieldOption,
  type AdminFormDetail,
  type AdminFormListItem,
  type AdminFormPage,
  type FieldType,
  type FileFieldConfig,
  type FileFieldPreset,
  type FormConditionalRoute,
  type FormFieldCopyRule,
  type FormFieldType,
  type FormMode,
  type FormPageDefinition,
  type QuizSettings,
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

  return normalizedPages
    .map<FormPageDefinition>((page) => ({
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
    if (field.type !== 'radio' && field.type !== 'select') {
      continue
    }

    const currentPageId = pageIdByFieldId.get(field.id)
    const currentPageIndex = currentPageId ? pageIndexById.get(currentPageId) ?? -1 : -1

    if (currentPageIndex < 0) {
      continue
    }

    const allowedPageIds = new Set(
      pages.slice(currentPageIndex + 1).map((page) => page.id),
    )

    for (const option of field.options ?? []) {
      const optionLabel = option.label.trim()
      const nextPageId = option.nextPageId?.trim()

      if (!optionLabel || !nextPageId) {
        continue
      }

      if (nextPageId !== CONDITIONAL_ROUTE_SUBMIT && !allowedPageIds.has(nextPageId)) {
        continue
      }

      const key = createConditionalRouteKey(field.id, optionLabel)
      if (seenKeys.has(key)) {
        continue
      }

      seenKeys.add(key)
      routes.push({
        fieldId: field.id,
        optionLabel,
        nextPageId,
      })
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

export async function getAdminFormDetailRecord(
  id: string,
  deps: Pick<FormAdminDeps, 'getFormRowsById' | 'buildAdminOptionsByField' | 'resolveFormFieldType' | 'mapFieldName'>,
): Promise<AdminFormDetail | null> {
  const rows = await deps.getFormRowsById(id)

  if (!rows) {
    return null
  }

  const optionsByField = deps.buildAdminOptionsByField(rows.options)
  const fieldIds = rows.fields.map((field) => field.id)
  const pages = readFormPages(rows.form.settingsJson ?? null, fieldIds)
  const conditionalRoutes = readFormConditionalRoutes(
    rows.form.settingsJson ?? null,
    fieldIds,
    pages.map((page) => page.id),
  )
  const copyRules = readFormCopyRules(rows.form.settingsJson ?? null, fieldIds)
  const copyRuleByTargetId = new Map(copyRules.map((rule) => [rule.targetFieldId, rule]))
  const fileConfigs = readFormFileConfigs(rows.form.settingsJson ?? null, fieldIds)
  const fileConfigByFieldId = new Map(fileConfigs.map((cfg) => [cfg.fieldId, cfg]))
  const pageIdByFieldId = new Map<string, string>()
  const nextPageIdByOptionKey = new Map<string, string>()

  for (const page of pages) {
    for (const fieldId of page.fieldIds) {
      pageIdByFieldId.set(fieldId, page.id)
    }
  }

  for (const route of conditionalRoutes) {
    nextPageIdByOptionKey.set(
      createConditionalRouteKey(route.fieldId, route.optionLabel),
      route.nextPageId,
    )
  }

  return {
    id: rows.form.id,
    slug: rows.form.slug,
    title: rows.form.title,
    description: rows.form.description,
    successMessage: rows.form.successMessage,
    status: rows.form.status ?? 'DRAFT',
    mode: rows.form.mode ?? 'STANDARD',
    workflow: readFormWorkflow(rows.form.slug, rows.form.settingsJson ?? null),
    quizSettings: readQuizSettings(rows.form.settingsJson ?? null),
    pages: pages.map((page) => ({ id: page.id })),
    fields: rows.fields.flatMap((field) => {
      const type = deps.resolveFormFieldType(field.type, optionsByField[field.id] ?? [])
      if (!type) {
        return []
      }

      const copyRule = copyRuleByTargetId.get(field.id)

      return [{
        id: field.id,
        name: deps.mapFieldName(field),
        label: field.label,
        type,
        required: field.required,
        placeholder: field.placeholder ?? '',
        pageId: pageIdByFieldId.get(field.id) ?? pages[0]?.id ?? 'page-1',
        options: (optionsByField[field.id] ?? []).map((option) => ({
          ...option,
          nextPageId: nextPageIdByOptionKey.get(
            createConditionalRouteKey(field.id, option.label),
          ),
        })),
        copyFromFieldId: copyRule?.sourceFieldId,
        copyFromLabel: copyRule?.checkboxLabel,
        maxSizeMB: type === 'file' ? (fileConfigByFieldId.get(field.id)?.maxSizeMB ?? 5) : undefined,
        allowedPreset: type === 'file' ? (fileConfigByFieldId.get(field.id)?.allowedPreset ?? 'images_and_pdf') : undefined,
        maxFiles: type === 'file' ? (fileConfigByFieldId.get(field.id)?.maxFiles ?? 1) : undefined,
      }]
    }),
  }
}

export async function updateAdminFormRecord(
  id: string,
  payload: UpdateAdminFormPayload,
  deps: Pick<
    FormAdminDeps,
    'getFormRowsById' | 'buildAdminOptionsByField' | 'resolveFormFieldType' | 'mapFieldName' | 'invalidatePublicFormCache' | 'randomId'
  >,
) {
  const current = await getAdminFormDetailRecord(id, deps)

  if (!current) {
    throw new FormSubmissionError('Form tidak ditemukan', 404)
  }

  const title = payload.title.trim()
  if (!title) {
    throw new FormSubmissionError('Judul form wajib diisi', 400)
  }

  const allowedStatuses = new Set(['DRAFT', 'PUBLISHED', 'ARCHIVED'])
  if (!allowedStatuses.has(payload.status)) {
    throw new FormSubmissionError('Status form tidak valid', 400)
  }

  const allowedModes = new Set<FormMode>(['STANDARD', 'QUIZ', 'ATTENDANCE'])
  if (!allowedModes.has(payload.mode)) {
    throw new FormSubmissionError('Mode form tidak valid', 400)
  }

  const workflow = current.slug === ATTENDANCE_FORM_SLUG ? 'WEBINAR' : 'STANDARD'
  const quizSettings = {
    passingPercentage: normalizePassingPercentage(payload.quizSettings?.passingPercentage),
  }
  const normalizedPayloadFields = payload.fields

  const editableFieldIds = new Set(current.fields.map((field) => field.id))
  const allowedTypes = new Set<FormFieldType>([
    'text',
    'textarea',
    'radio',
    'select',
    'likert',
    'signature',
    'yes_no',
    'checkbox',
    'file',
  ])

  if (normalizedPayloadFields.length === 0) {
    throw new FormSubmissionError('Form harus memiliki minimal satu field', 400)
  }

  // Pre-generate IDs for new fields upfront so formPages, conditionalRoutes, and copyRules have concrete IDs
  const idMap = new Map<string, string>()
  for (const field of normalizedPayloadFields) {
    if (!editableFieldIds.has(field.id) && field.id.startsWith('new-')) {
      const generatedId = deps.randomId('field')
      idMap.set(field.id, generatedId)
      field.id = generatedId
    }
  }

  for (const field of normalizedPayloadFields) {
    if (field.copyFromFieldId && idMap.has(field.copyFromFieldId)) {
      field.copyFromFieldId = idMap.get(field.copyFromFieldId)!
    }
  }

  const allFieldIds = new Set(normalizedPayloadFields.map((f) => f.id))
  const copyRules: FormFieldCopyRule[] = normalizedPayloadFields
    .filter((f) => f.copyFromFieldId && f.copyFromFieldId !== f.id && allFieldIds.has(f.copyFromFieldId))
    .map((f) => ({
      targetFieldId: f.id,
      sourceFieldId: f.copyFromFieldId!,
      checkboxLabel: f.copyFromLabel?.trim() || undefined,
    }))

  const formPages = normalizeAdminFormPages(payload.pages, normalizedPayloadFields)
  const conditionalRoutes = normalizeAdminConditionalRoutes(normalizedPayloadFields, formPages)
  const fileConfigs: FileFieldConfig[] = normalizedPayloadFields
    .filter((f) => f.type === 'file')
    .map((f) => {
      const rawSize = typeof f.maxSizeMB === 'number' ? f.maxSizeMB : 5
      const maxSizeMB = Math.max(1, Math.min(50, Math.round(rawSize)))

      let allowedPreset: FileFieldPreset = 'images_and_pdf'
      if (
        f.allowedPreset === 'images' ||
        f.allowedPreset === 'pdf' ||
        f.allowedPreset === 'images_and_pdf' ||
        f.allowedPreset === 'all'
      ) {
        allowedPreset = f.allowedPreset
      }

      const rawCount = typeof f.maxFiles === 'number' ? f.maxFiles : 1
      const maxFiles = Math.max(1, Math.min(5, Math.round(rawCount)))

      return {
        fieldId: f.id,
        maxSizeMB,
        allowedPreset,
        maxFiles,
      }
    })

  if (formPages.some((page) => page.fieldIds.length === 0)) {
    throw new FormSubmissionError('Setiap langkah harus memiliki minimal satu field', 400)
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(4242, hashtext(${id}))
    `

    const fieldCountRows = await tx.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM form_fields
      WHERE form_id = ${id}
    `

    const fieldCount = Number(fieldCountRows[0]?.count ?? BigInt(0))
    const maxOrderRows = await tx.$queryRaw<Array<{ max_order: number | null }>>`
      SELECT MAX("order")::integer AS max_order
      FROM form_fields
      WHERE form_id = ${id}
    `
    const tempOrderBase = Math.max(Number(maxOrderRows[0]?.max_order ?? 0), fieldCount)
      + normalizedPayloadFields.length + 1

    await tx.$executeRaw`
      UPDATE forms
      SET
        title = ${title},
        description = ${payload.description.trim() || null},
        success_message = ${payload.successMessage.trim() || null},
        status = ${payload.status}::"FormStatus",
        mode = ${payload.mode}::"FormMode",
        settings_json = ${serializeFormSettings(
          workflow,
          quizSettings,
          formPages,
          conditionalRoutes,
          copyRules,
          fileConfigs,
        )}::jsonb,
        updated_at = NOW()
      WHERE id = ${id}
    `

    await tx.$executeRaw`
      WITH ordered_fields AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY "order" ASC, id ASC) AS row_num
        FROM form_fields
        WHERE form_id = ${id}
      )
      UPDATE form_fields AS fields
      SET "order" = ${tempOrderBase} + ordered_fields.row_num,
          updated_at = NOW()
      FROM ordered_fields
      WHERE fields.id = ordered_fields.id
    `

    const seenIds = new Set<string>()

    for (let index = 0; index < normalizedPayloadFields.length; index += 1) {
      const field = normalizedPayloadFields[index]
      const label = field.label.trim()
      if (!label) {
        throw new FormSubmissionError('Label pertanyaan wajib diisi', 400)
      }

      if (!allowedTypes.has(field.type)) {
        throw new FormSubmissionError('Tipe field tidak valid', 400)
      }

      const placeholder = field.placeholder?.trim() || null
      const dbType = mapFormFieldTypeToDb(field.type)
      const options = (field.options ?? [])
        .map((option) => ({
          label: option.label.trim(),
          isCorrect: field.type === 'likert' ? false : option.isCorrect,
          points: field.type === 'likert'
            ? 0
            : Number.isFinite(option.points)
              ? Math.max(0, Math.trunc(option.points))
              : 0,
        }))
        .filter((option) => option.label)

      if ((field.type === 'radio' || field.type === 'select' || field.type === 'likert') && options.length === 0) {
        throw new FormSubmissionError('Field pilihan harus punya minimal satu opsi', 400)
      }

      if (field.type === 'radio' || field.type === 'likert') {
        const correctCount = options.filter((option) => option.isCorrect).length
        if (correctCount > 1) {
          throw new FormSubmissionError('Setiap field quiz hanya boleh punya satu jawaban benar', 400)
        }
      }

      if (editableFieldIds.has(field.id)) {
        seenIds.add(field.id)

        await tx.$executeRaw`
          UPDATE form_fields
          SET
            label = ${label},
            type = ${dbType}::"FieldType",
            required = ${field.required},
            placeholder = ${placeholder},
            is_active = ${true},
            updated_at = NOW()
          WHERE id = ${field.id}
        `
      } else {
        const newFieldId = field.id.startsWith('new-') ? deps.randomId('field') : field.id
        seenIds.add(newFieldId)

        await tx.$executeRaw`
          INSERT INTO form_fields (
            id,
            form_id,
            label,
            type,
            "order",
            required,
            placeholder,
            help_text,
            is_active,
            created_at,
            updated_at
          ) VALUES (
              ${newFieldId},
              ${id},
              ${label},
              ${dbType}::"FieldType",
              ${tempOrderBase + fieldCount + index + 1},
              ${field.required},
              ${placeholder},
              ${null},
            ${true},
            NOW(),
            NOW()
          )
        `

        field.id = newFieldId
      }

      if (field.type === 'radio' || field.type === 'select' || field.type === 'likert') {
        await tx.$executeRaw`DELETE FROM field_options WHERE field_id = ${field.id}`

        for (let optionIndex = 0; optionIndex < options.length; optionIndex += 1) {
          const option = options[optionIndex]
          await tx.$executeRaw`
            INSERT INTO field_options (
              id,
              field_id,
              label,
              value,
              "order",
              is_correct,
              points,
              created_at
            ) VALUES (
              ${deps.randomId('option')},
              ${field.id},
              ${option.label},
              ${option.label},
              ${optionIndex + 1},
              ${option.isCorrect},
              ${option.points},
              NOW()
            )
          `
        }
      } else {
        await tx.$executeRaw`DELETE FROM field_options WHERE field_id = ${field.id}`
      }
    }

    if (normalizedPayloadFields.length > 0) {
      for (let index = 0; index < normalizedPayloadFields.length; index += 1) {
        const field = normalizedPayloadFields[index]

        await tx.$executeRaw`
          UPDATE form_fields
          SET "order" = ${index + 1},
              updated_at = NOW()
          WHERE id = ${field.id}
        `
      }
    }

    for (const existingField of current.fields) {
      if (!normalizedPayloadFields.some((field) => field.id === existingField.id)) {
        await tx.$executeRaw`
          UPDATE form_fields
          SET is_active = ${false}, updated_at = NOW()
          WHERE id = ${existingField.id}
        `
        await tx.$executeRaw`DELETE FROM field_options WHERE field_id = ${existingField.id}`
      }
    }
  })

  deps.invalidatePublicFormCache(current.slug)
  revalidatePath(`/f/${current.slug}`)

  return await getAdminFormDetailRecord(id, deps)
}

export async function createAdminFormRecord(
  title: string,
  deps: Pick<
    FormAdminDeps,
    'getFormRowsById' | 'buildAdminOptionsByField' | 'resolveFormFieldType' | 'mapFieldName' | 'invalidatePublicFormCache' | 'slugify' | 'randomId'
  >,
  templateId?: FormTemplateId,
) {
  const normalizedTitle = title.trim()

  if (!normalizedTitle) {
    throw new FormSubmissionError('Judul form wajib diisi', 400)
  }

  const baseSlug = deps.slugify(normalizedTitle) || 'form-baru'
  const candidateSlug = `${baseSlug}-${Date.now().toString().slice(-6)}`
  const formId = deps.randomId('form')

  const template = templateId ? getFormTemplateById(templateId) : null
  const formMode: FormMode = template?.mode ?? 'STANDARD'
  const description = template ? (template.description || null) : 'Deskripsi form baru'
  const successMessage = template?.successMessage ?? 'Terima kasih, data Anda berhasil dikirim.'
  const starterFieldDefs = template
    ? template.fields
    : [
        { label: 'Nama Lengkap', type: 'SHORT_TEXT' as const, required: true, placeholder: 'Masukkan nama lengkap' },
        { label: 'Email', type: 'SHORT_TEXT' as const, required: true, placeholder: 'Masukkan email' },
        { label: 'Catatan', type: 'LONG_TEXT' as const, required: true, placeholder: 'Tambahkan catatan bila perlu' },
      ]
  const starterFields = starterFieldDefs.map((field) => ({
    ...field,
    id: deps.randomId('field'),
  }))
  const starterFieldIds = starterFields.map((field) => field.id)

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      INSERT INTO forms (id, slug, title, description, status, mode, success_message, settings_json, created_at, updated_at)
      VALUES (
        ${formId},
        ${candidateSlug},
        ${normalizedTitle},
        ${description},
        'DRAFT'::"FormStatus",
        ${formMode}::"FormMode",
        ${successMessage},
        ${serializeFormSettings(
          'STANDARD',
          { passingPercentage: DEFAULT_QUIZ_PASS_PERCENTAGE },
          createDefaultFormPages(starterFieldIds),
        )}::jsonb,
        NOW(),
        NOW()
      )
    `

    for (let index = 0; index < starterFields.length; index += 1) {
      const field = starterFields[index]
      await tx.$executeRaw`
        INSERT INTO form_fields (
          id,
          form_id,
          label,
          type,
          "order",
          required,
          placeholder,
          help_text,
          is_active,
          created_at,
          updated_at
        ) VALUES (
          ${field.id},
          ${formId},
          ${field.label},
          ${field.type}::"FieldType",
          ${index + 1},
          ${field.required},
          ${field.placeholder ?? null},
          ${null},
          ${true},
          NOW(),
          NOW()
        )
      `

      const options = field.options ?? []
      for (let optionIndex = 0; optionIndex < options.length; optionIndex += 1) {
        const option = options[optionIndex]
        await tx.$executeRaw`
          INSERT INTO field_options (
            id,
            field_id,
            label,
            value,
            "order",
            is_correct,
            points,
            created_at
          ) VALUES (
            ${deps.randomId('option')},
            ${field.id},
            ${option.label},
            ${option.label},
            ${optionIndex + 1},
            ${option.isCorrect === true},
            ${option.points ?? 0},
            NOW()
          )
        `
      }
    }
  })

  deps.invalidatePublicFormCache(candidateSlug)
  revalidatePath(`/f/${candidateSlug}`)

  return await getAdminFormDetailRecord(formId, deps)
}

export interface DuplicatedFormPlan {
  formId: string
  slug: string
  title: string
  description: string | null
  successMessage: string | null
  status: 'DRAFT'
  mode: FormMode
  workflow: 'STANDARD'
  quizSettings: QuizSettings
  pages: FormPageDefinition[]
  conditionalRoutes: FormConditionalRoute[]
  copyRules: FormFieldCopyRule[]
  fileConfigs: FileFieldConfig[]
  fields: Array<{
    id: string
    label: string
    type: FormFieldType
    dbType: FieldType
    required: boolean
    placeholder: string | null
    options: Array<{
      label: string
      isCorrect: boolean
      points: number
    }>
  }>
}

export function buildDuplicatedFormPlan(
  source: AdminFormDetail,
  deps: Pick<FormAdminDeps, 'slugify' | 'randomId'>,
  suffixTimestamp = Date.now(),
): DuplicatedFormPlan {
  const suffix = ' (Salinan)'
  const rawTitle = source.title.trim() || 'Form'
  const baseTitle = rawTitle.length + suffix.length > 200
    ? rawTitle.slice(0, 200 - suffix.length).trimEnd()
    : rawTitle
  const title = `${baseTitle}${suffix}`
  const baseSlug = deps.slugify(title) || 'form-salinan'
  const slug = `${baseSlug}-${String(suffixTimestamp).slice(-6)}`
  const formId = deps.randomId('form')

  const fieldIdMap = new Map<string, string>()
  for (const field of source.fields) {
    fieldIdMap.set(field.id, deps.randomId('field'))
  }

  const mappedFields = source.fields.map((field) => {
    const newId = fieldIdMap.get(field.id)!
    const options = (field.options ?? [])
      .map((option) => ({
        label: option.label.trim(),
        isCorrect: field.type === 'likert' ? false : option.isCorrect,
        points: field.type === 'likert'
          ? 0
          : Number.isFinite(option.points)
            ? Math.max(0, Math.trunc(option.points))
            : 0,
        nextPageId: option.nextPageId,
      }))
      .filter((option) => option.label)

    return {
      newId,
      oldField: field,
      options,
    }
  })

  const pages = normalizeAdminFormPages(
    source.pages.length > 0 ? source.pages : [{ id: 'page-1' }],
    mappedFields.map((entry) => ({
      id: entry.newId,
      pageId: entry.oldField.pageId,
    })),
  )

  const conditionalRoutes = normalizeAdminConditionalRoutes(
    mappedFields.map((entry) => ({
      id: entry.newId,
      type: entry.oldField.type,
      options: entry.options,
    })),
    pages,
  )

  const newFieldIds = new Set(mappedFields.map((entry) => entry.newId))
  const copyRules: FormFieldCopyRule[] = []
  for (const entry of mappedFields) {
    if (!entry.oldField.copyFromFieldId) continue
    const mappedSourceId = fieldIdMap.get(entry.oldField.copyFromFieldId)
    if (!mappedSourceId || mappedSourceId === entry.newId || !newFieldIds.has(mappedSourceId)) {
      continue
    }
    copyRules.push({
      targetFieldId: entry.newId,
      sourceFieldId: mappedSourceId,
      checkboxLabel: entry.oldField.copyFromLabel?.trim() || undefined,
    })
  }

  const fileConfigs: FileFieldConfig[] = mappedFields
    .filter((entry) => entry.oldField.type === 'file')
    .map((entry) => {
      const rawSize = typeof entry.oldField.maxSizeMB === 'number' ? entry.oldField.maxSizeMB : 5
      const maxSizeMB = Math.max(1, Math.min(50, Math.round(rawSize)))
      const allowedPreset: FileFieldPreset = (
        entry.oldField.allowedPreset === 'images'
        || entry.oldField.allowedPreset === 'pdf'
        || entry.oldField.allowedPreset === 'images_and_pdf'
        || entry.oldField.allowedPreset === 'all'
      )
        ? entry.oldField.allowedPreset
        : 'images_and_pdf'
      const rawCount = typeof entry.oldField.maxFiles === 'number' ? entry.oldField.maxFiles : 1
      const maxFiles = Math.max(1, Math.min(5, Math.round(rawCount)))

      return {
        fieldId: entry.newId,
        maxSizeMB,
        allowedPreset,
        maxFiles,
      }
    })

  return {
    formId,
    slug,
    title,
    description: source.description?.trim() || null,
    successMessage: source.successMessage?.trim() || null,
    status: 'DRAFT',
    mode: source.mode,
    workflow: 'STANDARD',
    quizSettings: {
      passingPercentage: normalizePassingPercentage(source.quizSettings?.passingPercentage),
    },
    pages,
    conditionalRoutes,
    copyRules,
    fileConfigs,
    fields: mappedFields.map((entry) => ({
      id: entry.newId,
      label: entry.oldField.label,
      type: entry.oldField.type,
      dbType: mapFormFieldTypeToDb(entry.oldField.type),
      required: entry.oldField.required,
      placeholder: entry.oldField.placeholder?.trim() || null,
      options: entry.options.map((opt) => ({
        label: opt.label,
        isCorrect: opt.isCorrect,
        points: opt.points,
      })),
    })),
  }
}

export async function duplicateAdminFormRecord(
  id: string,
  deps: Pick<
    FormAdminDeps,
    'getFormRowsById' | 'buildAdminOptionsByField' | 'resolveFormFieldType' | 'mapFieldName' | 'invalidatePublicFormCache' | 'slugify' | 'randomId'
  >,
) {
  const source = await getAdminFormDetailRecord(id, deps)

  if (!source) {
    throw new FormSubmissionError('Form tidak ditemukan', 404)
  }

  const plan = buildDuplicatedFormPlan(source, deps)

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      INSERT INTO forms (id, slug, title, description, status, mode, success_message, settings_json, created_at, updated_at)
      VALUES (
        ${plan.formId},
        ${plan.slug},
        ${plan.title},
        ${plan.description},
        ${plan.status}::"FormStatus",
        ${plan.mode}::"FormMode",
        ${plan.successMessage},
        ${serializeFormSettings(
          plan.workflow,
          plan.quizSettings,
          plan.pages,
          plan.conditionalRoutes,
          plan.copyRules,
          plan.fileConfigs,
        )}::jsonb,
        NOW(),
        NOW()
      )
    `

    for (let index = 0; index < plan.fields.length; index += 1) {
      const field = plan.fields[index]
      await tx.$executeRaw`
        INSERT INTO form_fields (
          id,
          form_id,
          label,
          type,
          "order",
          required,
          placeholder,
          help_text,
          is_active,
          created_at,
          updated_at
        ) VALUES (
          ${field.id},
          ${plan.formId},
          ${field.label},
          ${field.dbType}::"FieldType",
          ${index + 1},
          ${field.required},
          ${field.placeholder},
          ${null},
          ${true},
          NOW(),
          NOW()
        )
      `

      if (field.type === 'radio' || field.type === 'select' || field.type === 'likert') {
        for (let optionIndex = 0; optionIndex < field.options.length; optionIndex += 1) {
          const option = field.options[optionIndex]
          await tx.$executeRaw`
            INSERT INTO field_options (
              id,
              field_id,
              label,
              value,
              "order",
              is_correct,
              points,
              created_at
            ) VALUES (
              ${deps.randomId('option')},
              ${field.id},
              ${option.label},
              ${option.label},
              ${optionIndex + 1},
              ${option.isCorrect},
              ${option.points},
              NOW()
            )
          `
        }
      }
    }
  })

  deps.invalidatePublicFormCache(plan.slug)
  revalidatePath(`/f/${plan.slug}`)

  return await getAdminFormDetailRecord(plan.formId, deps)
}

export async function deleteAdminFormRecord(
  id: string,
  invalidatePublicFormCache: (slug?: string) => void,
) {
  const deleted = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(4242, hashtext(${id}))
    `

    const forms = await tx.$queryRaw<Array<{
      id: string
      slug: string
      status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
    }>>`
      SELECT id, slug, status::text AS status
      FROM forms
      WHERE id = ${id}
      LIMIT 1
    `

    const form = forms[0]

    if (!form) {
      throw new FormSubmissionError('Form tidak ditemukan', 404)
    }

    if (form.id === ATTENDANCE_FORM_ID || form.slug === ATTENDANCE_FORM_SLUG) {
      throw new FormSubmissionError('Form template attendance tidak boleh dihapus', 403)
    }

    if (form.status !== 'ARCHIVED') {
      throw new FormSubmissionError('Arsipkan form terlebih dahulu sebelum menghapus', 409)
    }

    const [submissionCountRows, jobCountRows] = await Promise.all([
      tx.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*)::bigint AS count
        FROM submissions
        WHERE form_id = ${id}
      `,
      tx.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*)::bigint AS count
        FROM submission_jobs
        WHERE form_id = ${id}
      `,
    ])

    const submissionCount = Number(submissionCountRows[0]?.count ?? BigInt(0))
    const jobCount = Number(jobCountRows[0]?.count ?? BigInt(0))

    if (submissionCount > 0 || jobCount > 0) {
      throw new FormSubmissionError('Form yang sudah punya data tidak bisa dihapus', 409)
    }

    await tx.$executeRaw`
      DELETE FROM submission_jobs
      WHERE form_id = ${id}
    `

    await tx.$executeRaw`
      DELETE FROM forms
      WHERE id = ${id}
    `

    return form
  })

  invalidatePublicFormCache(deleted.slug)
  revalidatePath(`/f/${deleted.slug}`)

  return deleted
}

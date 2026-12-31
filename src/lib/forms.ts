import type { JsonValue } from '@prisma/client/runtime/client'
import { prisma } from '@/lib/prisma'
import {
  InvalidFileStatusTransitionError,
  linkFilesToSubmission,
  verifyFilesEligibleForSubmission,
} from '@/lib/file-storage'
import {
  createAdminFormRecord,
  deleteAdminFormRecord,
  duplicateAdminFormRecord,
  getAdminFormDetailRecord,
  listAdminFormsRecord,
  updateAdminFormRecord,
  type UpdateAdminFormPayload,
} from './form-admin'
import {
  deleteAdminFormSubmissionRecord,
  getFormAnalyticsRecord,
  listAdminFormSubmissionsRecord,
} from './form-admin-submissions'
import {
  ensureAttendanceTemplateReady,
  mapFieldName,
  seedAttendanceTemplateIfNeeded,
  type FieldOptionRow,
  type FieldRow,
  type FormRow,
  type PublicFormRowsResult,
} from './form-attendance-seed'
import {
  ADMIN_EXCEL_EXPORT_ROW_LIMIT,
  buildAdminFormSubmissionsWorkbook,
  escapeExcelFormula,
} from './form-excel-export'
import {
  buildAdminOptionsByField,
  mapPublicFormRowsToDefinition,
  randomId,
  resolveFormFieldType,
  slugify,
} from './form-mappers'
import {
  ATTENDANCE_FORM_ID,
  ATTENDANCE_FORM_SLUG,
  fieldToAdminPreviewField,
  readFormFileConfigs,
  sameChoice,
  serializeFormSettings,
  shouldUseLegacyAttendanceSubmission,
} from './form-settings'
import {
  normalizeAdminSubmissionFilters,
  normalizeAdminSubmissionPagination,
} from './form-submission-filters'
import {
  buildAttendanceAndSubmissionJobMutation,
  buildFormSubmissionMutation,
  enqueueSubmissionJob,
  executeRawWithRetry,
  isDuplicateAttendanceError,
  processQueuedSubmissionJobs,
} from './form-submission-jobs'
import {
  buildSubmissionMeta,
  readSubmissionMeta,
  validateFormSubmission,
} from './form-submission-validation'
import type { FormTemplateId } from './form-templates'
import {
  FormSubmissionError,
  type AdminEditableField,
  type AdminEditableFieldOption,
  type AdminFormDetail,
  type AdminFormListItem,
  type AdminFormPage,
  type AdminFormSubmissionItem,
  type AdminFormSubmissionsResult,
  type AdminSubmissionFileItem,
  type AdminSubmissionFilters,
  type AdminSubmissionPagination,
  type CheckboxField,
  type FileField,
  type FileFieldConfig,
  type FileFieldPreset,
  type FormAnalyticsOptions,
  type FormAnalyticsResult,
  type FormBranchingConfig,
  type FormField,
  type FormFieldCopyRule,
  type FormFieldType,
  type FormMode,
  type FormPageDefinition,
  type FormSettings,
  type FormStepDefinition,
  type FormWorkflow,
  type PublicFormDefinition,
  type PublicSubmissionResult,
  type PublicSubmissionSummary,
  type QuizSettings,
  type RadioField,
  type SelectField,
  type SignatureField,
  type TextField,
  type YesNoField,
} from './form-types'

export {
  escapeExcelFormula,
  fieldToAdminPreviewField,
  FormSubmissionError,
  normalizeAdminSubmissionFilters,
  normalizeAdminSubmissionPagination,
  processQueuedSubmissionJobs,
  readFormFileConfigs,
  serializeFormSettings,
  shouldUseLegacyAttendanceSubmission,
  validateFormSubmission,
}
export {
  filterNipInput,
  getFieldFormatHint,
  getFieldInputMode,
  isEmailField,
  isNameField,
  isNipNrpField,
  isPhoneField,
  sanitizeEmail,
  sanitizeName,
  sanitizeNipNrp,
  sanitizePhoneNumber,
  validateEmail,
  validateName,
  validateNipNrp,
  validatePhoneNumber,
  validateSignatureValue,
} from './form-validation'
export {
  getFileConstraintText,
  getFilePresetLabel,
  getFilePresetShortLabel,
} from './admin-form-preview'
export type {
  AdminEditableField,
  AdminEditableFieldOption,
  AdminFormDetail,
  AdminFormListItem,
  AdminFormPage,
  AdminFormSubmissionItem,
  AdminFormSubmissionsResult,
  AdminSubmissionFileItem,
  AdminSubmissionFilters,
  AdminSubmissionPagination,
  CheckboxField,
  FileField,
  FileFieldConfig,
  FileFieldPreset,
  FormAnalyticsOptions,
  FormAnalyticsResult,
  FormBranchingConfig,
  FormField,
  FormFieldCopyRule,
  FormFieldType,
  FormMode,
  FormPageDefinition,
  FormSettings,
  FormStepDefinition,
  FormWorkflow,
  PublicFormDefinition,
  PublicSubmissionResult,
  PublicSubmissionSummary,
  QuizSettings,
  RadioField,
  SelectField,
  SignatureField,
  TextField,
  YesNoField,
}

interface PublicFormCacheEntry {
  expiresAt: number
  value: PublicFormRowsResult | null
}

const PUBLIC_FORM_CACHE_TTL_MS = 30_000
const PUBLIC_FORM_NEGATIVE_CACHE_TTL_MS = 10_000
const MAX_PUBLIC_FORM_CACHE = 500
const publicFormCache = new Map<string, PublicFormCacheEntry>()
const publicFormInflight = new Map<string, Promise<PublicFormRowsResult | null>>()

function invalidatePublicFormCache(slug?: string) {
  if (slug) {
    publicFormCache.delete(slug)
    publicFormInflight.delete(slug)
    return
  }

  publicFormCache.clear()
  publicFormInflight.clear()
}

function getCachedPublicFormRows(slug: string) {
  const entry = publicFormCache.get(slug)
  if (!entry) return undefined
  if (entry.expiresAt <= Date.now()) {
    publicFormCache.delete(slug)
    return undefined
  }
  return entry.value
}

function setCachedPublicFormRows(slug: string, value: PublicFormRowsResult | null) {
  const now = Date.now()
  if (publicFormCache.has(slug)) {
    publicFormCache.delete(slug)
  } else if (publicFormCache.size >= MAX_PUBLIC_FORM_CACHE) {
    for (const [key, entry] of publicFormCache) {
      if (entry.expiresAt <= now) publicFormCache.delete(key)
    }
    while (publicFormCache.size >= MAX_PUBLIC_FORM_CACHE) {
      const oldestKey = publicFormCache.keys().next().value
      if (oldestKey === undefined) break
      publicFormCache.delete(oldestKey)
    }
  }

  const ttl = value === null ? PUBLIC_FORM_NEGATIVE_CACHE_TTL_MS : PUBLIC_FORM_CACHE_TTL_MS
  publicFormCache.set(slug, { value, expiresAt: now + ttl })
}

async function fetchPublicFormRows(slug: string): Promise<PublicFormRowsResult | null> {
  const forms = await prisma.$queryRaw<FormRow[]>`
    SELECT id, slug, title, description, success_message AS "successMessage", settings_json AS "settingsJson"
    FROM forms WHERE slug = ${slug} AND status = 'PUBLISHED'::"FormStatus" LIMIT 1
  `
  const form = forms[0]
  if (!form) return null

  const fields = await prisma.$queryRaw<FieldRow[]>`
    SELECT id, form_id AS "formId", label, type::text AS type, "order", required, placeholder
    FROM form_fields WHERE form_id = ${form.id} AND is_active = true ORDER BY "order" ASC
  `
  const options = await prisma.$queryRaw<FieldOptionRow[]>`
    SELECT field_id AS "fieldId", label, value, "order", is_correct AS "isCorrect", points
    FROM field_options
    WHERE field_id IN (SELECT id FROM form_fields WHERE form_id = ${form.id} AND is_active = true)
    ORDER BY "order" ASC
  `
  return { form, fields, options }
}

async function getPublicFormRows(slug: string): Promise<PublicFormRowsResult | null> {
  const cached = getCachedPublicFormRows(slug)
  if (cached !== undefined) return cached

  const inflight = publicFormInflight.get(slug)
  if (inflight) return inflight

  const loadPromise = (async () => {
    if (slug === ATTENDANCE_FORM_SLUG) {
      await ensureAttendanceTemplateReady()
    }
    const rows = await fetchPublicFormRows(slug)
    setCachedPublicFormRows(slug, rows)
    return rows
  })().finally(() => {
    publicFormInflight.delete(slug)
  })

  publicFormInflight.set(slug, loadPromise)
  return loadPromise
}

async function getFormRowsById(id: string) {
  if (id === ATTENDANCE_FORM_ID) {
    await ensureAttendanceTemplateReady()
  }

  const forms = await prisma.$queryRaw<FormRow[]>`
    SELECT id, slug, title, description, success_message AS "successMessage", status::text AS status,
           mode::text AS mode, settings_json AS "settingsJson", updated_at AS "updatedAt"
    FROM forms WHERE id = ${id} LIMIT 1
  `
  const form = forms[0]
  if (!form) return null

  const fields = await prisma.$queryRaw<FieldRow[]>`
    SELECT id, form_id AS "formId", label, type::text AS type, "order", required, placeholder
    FROM form_fields WHERE form_id = ${form.id} AND is_active = true ORDER BY "order" ASC
  `
  const options = await prisma.$queryRaw<FieldOptionRow[]>`
    SELECT field_id AS "fieldId", label, value, "order", is_correct AS "isCorrect", points
    FROM field_options
    WHERE field_id IN (SELECT id FROM form_fields WHERE form_id = ${form.id} AND is_active = true)
    ORDER BY "order" ASC
  `
  return { form, fields, options }
}

export async function getPublicFormBySlug(slug: string): Promise<PublicFormDefinition | null> {
  const rows = await getPublicFormRows(slug)
  if (!rows) return null
  return mapPublicFormRowsToDefinition(rows)
}

async function verifySubmissionFileFields(
  formId: string,
  fields: FieldRow[],
  values: Record<string, string>,
) {
  for (const field of fields.filter((f) => f.type === 'FILE')) {
    const fileId = values[mapFieldName(field)]?.trim()
    if (!fileId) continue
    const eligible = await verifyFilesEligibleForSubmission({ formId, fieldId: field.id, fileIds: [fileId] })
    if (!eligible) {
      throw new FormSubmissionError('Berkas yang diunggah tidak valid atau bukan milik formulir ini', 400)
    }
  }
}

async function linkSubmissionFileFields(
  formId: string,
  fields: FieldRow[],
  values: Record<string, string>,
  submissionId: string,
) {
  for (const field of fields.filter((f) => f.type === 'FILE')) {
    const fileId = values[mapFieldName(field)]?.trim()
    if (!fileId) continue
    try {
      await linkFilesToSubmission({ formId, submissionId, fieldId: field.id, fileIds: [fileId] })
    } catch (err) {
      if (err instanceof InvalidFileStatusTransitionError) {
        throw new FormSubmissionError('Berkas yang diunggah tidak valid atau sudah kedaluwarsa', 400)
      }
      throw err
    }
  }
}

async function createFormsEngineSubmission(
  rows: PublicFormRowsResult,
  values: Record<string, string>,
  path: Record<string, unknown> | null = null,
): Promise<PublicSubmissionResult> {
  await verifySubmissionFileFields(rows.form.id, rows.fields, values)
  const submissionId = randomId('submission')
  await executeRawWithRetry(buildFormSubmissionMutation(rows, values, submissionId, mapFieldName, path))
  await linkSubmissionFileFields(rows.form.id, rows.fields, values, submissionId)
  return { id: submissionId, message: 'Form berhasil dikirim' }
}

async function createWebinarSubmission(
  form: PublicFormDefinition,
  rows: NonNullable<Awaited<ReturnType<typeof getPublicFormRows>>>,
  values: Record<string, string>,
): Promise<PublicSubmissionResult> {
  const participantType = values.participantType ?? ''
  const isInternalParticipant = !form.settings.branching
    || sameChoice(participantType, form.settings.branching.internalValue)

  try {
    await verifySubmissionFileFields(rows.form.id, rows.fields, values)
    const submissionId = randomId('submission')
    const submissionMeta = buildSubmissionMeta(form, rows, values, mapFieldName)

    if (isInternalParticipant) {
      await executeRawWithRetry(
        buildAttendanceAndSubmissionJobMutation(
          rows, values, submissionId, submissionMeta, mapFieldName, 'nipNrp', values.nipNrp,
        ),
      )
    } else {
      await enqueueSubmissionJob(rows, values, submissionId, submissionMeta, mapFieldName)
    }

    await linkSubmissionFileFields(rows.form.id, rows.fields, values, submissionId)
    return { id: submissionId, message: 'Daftar hadir berhasil disimpan' }
  } catch (error) {
    if (error instanceof FormSubmissionError) throw error
    if (isDuplicateAttendanceError(error)) {
      throw new FormSubmissionError('NIP/NRP sudah terdaftar. Anda sudah mengisi daftar hadir.', 409)
    }
    throw error
  }
}

export async function createAttendanceSubmission(payload: Record<string, unknown>) {
  const rows = await getPublicFormRows(ATTENDANCE_FORM_SLUG)
  if (!rows) throw new FormSubmissionError('Form daftar hadir tidak ditemukan', 404)
  const form = mapPublicFormRowsToDefinition(rows)
  const values = validateFormSubmission(form, payload)
  if (shouldUseLegacyAttendanceSubmission(form)) return createWebinarSubmission(form, rows, values)
  return createFormsEngineSubmission(rows, values, buildSubmissionMeta(form, rows, values, mapFieldName))
}

export async function createPublicFormSubmission(
  slug: string,
  payload: Record<string, unknown>,
): Promise<PublicSubmissionResult> {
  const rows = await getPublicFormRows(slug)
  if (!rows) throw new FormSubmissionError('Form tidak ditemukan', 404)
  const form = mapPublicFormRowsToDefinition(rows)
  const values = validateFormSubmission(form, payload)
  if (shouldUseLegacyAttendanceSubmission(form)) return createWebinarSubmission(form, rows, values)
  return createFormsEngineSubmission(rows, values, buildSubmissionMeta(form, rows, values, mapFieldName))
}

export async function getPublicSubmissionSummary(
  slug: string,
  submissionId: string,
): Promise<PublicSubmissionSummary | null> {
  const rows = await prisma.$queryRaw<Array<{ id: string; title: string; pathJson: JsonValue | null }>>`
    SELECT s.id, f.title, s.path_json AS "pathJson"
    FROM submissions s JOIN forms f ON f.id = s.form_id
    WHERE s.id = ${submissionId} AND f.slug = ${slug}
    LIMIT 1
  `
  const row = rows[0]
  if (!row) return null
  const meta = readSubmissionMeta(row.pathJson)
  return {
    submissionId: row.id,
    formTitle: row.title,
    participantType: meta.participantType,
    quiz: meta.quiz,
  }
}

const formAdminDeps = {
  seedAttendanceTemplate: seedAttendanceTemplateIfNeeded,
  getFormRowsById,
  invalidatePublicFormCache,
  resolveFormFieldType,
  mapFieldName,
  buildAdminOptionsByField,
  slugify,
  randomId,
}

export async function listAdminForms(): Promise<AdminFormListItem[]> {
  return listAdminFormsRecord(seedAttendanceTemplateIfNeeded)
}

export async function getAdminFormDetail(id: string): Promise<AdminFormDetail | null> {
  return getAdminFormDetailRecord(id, formAdminDeps)
}

export async function updateAdminForm(id: string, payload: UpdateAdminFormPayload) {
  return updateAdminFormRecord(id, payload, formAdminDeps)
}

export async function createAdminForm(title: string, templateId?: FormTemplateId) {
  return createAdminFormRecord(title, formAdminDeps, templateId)
}

export async function duplicateAdminForm(id: string) {
  return duplicateAdminFormRecord(id, formAdminDeps)
}

export async function deleteAdminForm(id: string) {
  return deleteAdminFormRecord(id, invalidatePublicFormCache)
}

export async function listAdminFormSubmissions(
  id: string,
  filters?: Partial<AdminSubmissionFilters>,
  pagination?: Partial<AdminSubmissionPagination>,
): Promise<AdminFormSubmissionsResult | null> {
  return listAdminFormSubmissionsRecord(id, getAdminFormDetail, filters, pagination)
}

export async function deleteAdminFormSubmission(formId: string, submissionId: string) {
  return deleteAdminFormSubmissionRecord(formId, submissionId, getAdminFormDetail)
}

export async function exportAdminFormSubmissionsWorkbook(
  id: string,
  filters?: Partial<AdminSubmissionFilters>,
  pagination?: Partial<AdminSubmissionPagination>,
) {
  const exportPagination = normalizeAdminSubmissionPagination(pagination, ADMIN_EXCEL_EXPORT_ROW_LIMIT)
  const data = await listAdminFormSubmissions(id, filters, exportPagination)
  if (!data) throw new FormSubmissionError('Form tidak ditemukan', 404)
  const fileSlug = slugify(data.form.slug || data.form.title) || 'form-submissions'
  return buildAdminFormSubmissionsWorkbook(data, fileSlug)
}

export async function getFormAnalytics(
  id: string,
  options?: FormAnalyticsOptions,
): Promise<FormAnalyticsResult | null> {
  return getFormAnalyticsRecord(id, getAdminFormDetail, options)
}

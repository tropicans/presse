import type { JsonValue } from '@prisma/client/runtime/client'
import { prisma } from '@/lib/prisma'
import {
  linkFilesToSubmission,
  verifyFilesEligibleForSubmission,
  InvalidFileStatusTransitionError,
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
  ADMIN_EXCEL_EXPORT_ROW_LIMIT,
  buildAdminFormSubmissionsWorkbook,
  escapeExcelFormula,
} from './form-excel-export'
import {
  normalizeAdminSubmissionFilters,
  normalizeAdminSubmissionPagination,
} from './form-submission-filters'
import {
  ATTENDANCE_FORM_ID,
  ATTENDANCE_FORM_SLUG,
  ATTENDANCE_PARTICIPANT_TYPE_OPTIONS,
  buildFormSettings,
  fieldToAdminPreviewField,
  normalizeLabel,
  readFormCopyRules,
  readFormFileConfigs,
  readQuizSettings,
  sameChoice,
  serializeFormSettings,
  shouldUseLegacyAttendanceSubmission,
} from './form-settings'
import {
  buildAttendanceAndSubmissionJobMutation,
  buildFormSubmissionMutation,
  enqueueSubmissionJob,
  executeRawWithRetry,
  isDuplicateAttendanceError,
  processQueuedSubmissionJobs,
} from './form-submission-jobs'
import type { FormTemplateId } from './form-templates'
import {
  buildSubmissionMeta,
  MAX_TEXT_LENGTH,
  readSubmissionMeta,
  validateFormSubmission,
} from './form-submission-validation'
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
  type FieldType,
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

const WEBINAR_CORE_FIELD_ID_PREFIX = 'webinar-core-'

interface FormRow {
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

interface FieldRow {
  id: string
  formId: string
  label: string
  type: FieldType
  order: number
  required: boolean
  placeholder: string | null
}

interface FieldOptionRow {
  fieldId: string
  label: string
  value: string
  order: number
  isCorrect: boolean
  points: number
}

interface PublicFormRowsResult {
  form: FormRow
  fields: FieldRow[]
  options: FieldOptionRow[]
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

let attendanceTemplateReady = false
let attendanceTemplatePromise: Promise<void> | null = null

const defaultAttendanceFields = [
  {
    id: 'attendance-field-0',
    name: 'participantType',
    label: 'Tipe Peserta',
    type: 'RADIO' as const,
    order: 1,
    required: true,
    placeholder: null,
    options: [...ATTENDANCE_PARTICIPANT_TYPE_OPTIONS],
  },
  {
    id: 'attendance-field-1',
    name: 'namaLengkap',
    label: 'Nama Lengkap',
    type: 'SHORT_TEXT' as const,
    order: 2,
    required: true,
    placeholder: null,
    options: [] as string[],
  },
  {
    id: 'attendance-field-2',
    name: 'nipNrp',
    label: 'NIP/NRP',
    type: 'SHORT_TEXT' as const,
    order: 3,
    required: true,
    placeholder: null,
    options: [] as string[],
  },
  {
    id: 'attendance-field-3',
    name: 'jabatan',
    label: 'Jabatan',
    type: 'LONG_TEXT' as const,
    order: 4,
    required: true,
    placeholder: null,
    options: [] as string[],
  },
  {
    id: 'attendance-field-4',
    name: 'unitKerja',
    label: 'Unit Kerja',
    type: 'LONG_TEXT' as const,
    order: 5,
    required: true,
    placeholder: null,
    options: [] as string[],
  },
  {
    id: 'attendance-field-5',
    name: 'sebagai',
    label: 'Sebagai',
    type: 'RADIO' as const,
    order: 6,
    required: true,
    placeholder: null,
    options: ['Penguji', 'Coach', 'Mentor'],
  },
  {
    id: 'attendance-field-6',
    name: 'signature',
    label: 'Tanda Tangan',
    type: 'SIGNATURE' as const,
    order: 7,
    required: true,
    placeholder: null,
    options: [] as string[],
  },
]

const fieldNameByLabel: Record<string, string> = {
  'tipe peserta': 'participantType',
  'nama lengkap': 'namaLengkap',
  'nip/nrp': 'nipNrp',
  nip: 'nipNrp',
  nrp: 'nipNrp',
  jabatan: 'jabatan',
  'unit kerja': 'unitKerja',
  sebagai: 'sebagai',
  'tanda tangan': 'signature',
  signature: 'signature',
}

const attendanceFieldNameById: Record<string, string> = defaultAttendanceFields.reduce((acc, field) => {
  acc[field.id] = field.name
  return acc
}, {} as Record<string, string>)

import {
  filterNipInput,
  sanitizeNipNrp,
  isNipNrpField,
  validateNipNrp,
  isEmailField,
  sanitizeEmail,
  validateEmail,
  isPhoneField,
  sanitizePhoneNumber,
  validatePhoneNumber,
  isNameField,
  sanitizeName,
  validateName,
  validateSignatureValue,
  getFieldInputMode,
  getFieldFormatHint,
} from './form-validation'
export {
  filterNipInput,
  sanitizeNipNrp,
  isNipNrpField,
  validateNipNrp,
  isEmailField,
  sanitizeEmail,
  validateEmail,
  isPhoneField,
  sanitizePhoneNumber,
  validatePhoneNumber,
  isNameField,
  sanitizeName,
  validateName,
  validateSignatureValue,
  getFieldInputMode,
  getFieldFormatHint,
}

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
}

function mapFieldType(type: FieldType): FormFieldType | null {
  switch (type) {
    case 'SHORT_TEXT':
      return 'text'
    case 'LONG_TEXT':
      return 'textarea'
    case 'RADIO':
      return 'radio'
    case 'SELECT':
      return 'select'
    case 'SIGNATURE':
      return 'signature'
    case 'YES_NO':
      return 'yes_no'
    case 'CHECKBOX':
      return 'checkbox'
    case 'FILE':
      return 'file'
    default:
      return null
  }
}

function isLikertOptionSet<T extends { isCorrect: boolean }>(options: T[]) {
  return options.length === 5 && options.every((option) => option.isCorrect !== true)
}

function resolveFormFieldType<T extends { isCorrect: boolean }>(
  type: FieldType,
  options: T[]
): FormFieldType | null {
  const mappedType = mapFieldType(type)

  if (mappedType === 'radio' && isLikertOptionSet(options)) {
    return 'likert'
  }

  return mappedType
}

function mapFieldName(field: Pick<FieldRow, 'id' | 'label' | 'order'>) {
  if (field.id.startsWith(WEBINAR_CORE_FIELD_ID_PREFIX)) {
    const encodedName = field.id.slice(WEBINAR_CORE_FIELD_ID_PREFIX.length).split('-')[0]
    if (encodedName) {
      return encodedName
    }
  }

  return attendanceFieldNameById[field.id]
    ?? fieldNameByLabel[normalizeLabel(field.label)]
    ?? `field_${field.order}`
}

function randomId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`
}

export {
  getFilePresetLabel,
  getFilePresetShortLabel,
  getFileConstraintText,
} from './admin-form-preview'

function buildPublicOptionsByField(options: FieldOptionRow[]) {
  return options.reduce<Record<string, string[]>>((acc, option) => {
    const value = option.value || option.label
    acc[option.fieldId] ??= []
    if (!acc[option.fieldId].some((existing) => sameChoice(existing, value))) {
      acc[option.fieldId].push(value)
    }
    return acc
  }, {})
}

function buildAdminOptionsByField(options: FieldOptionRow[]) {
  return options.reduce<Record<string, AdminEditableFieldOption[]>>((acc, option) => {
    acc[option.fieldId] ??= []
    acc[option.fieldId].push({
      label: option.value || option.label,
      isCorrect: option.isCorrect,
      points: option.points,
    })
    return acc
  }, {})
}

async function seedAttendanceTemplateIfNeeded() {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(4243, hashtext(${ATTENDANCE_FORM_SLUG}))
    `

    const existingRows = await tx.$queryRaw<FormRow[]>`
      SELECT
        id,
        slug,
        title,
        description,
        success_message AS "successMessage",
        settings_json AS "settingsJson"
      FROM forms
      WHERE slug = ${ATTENDANCE_FORM_SLUG}
      LIMIT 1
    `

    let formId = existingRows[0]?.id
    const quizSettings = readQuizSettings(existingRows[0]?.settingsJson ?? null)

    if (!formId) {
      await tx.$executeRaw`
        INSERT INTO forms (id, slug, title, description, status, mode, success_message, settings_json, created_at, updated_at)
        VALUES (
          ${ATTENDANCE_FORM_ID},
          ${ATTENDANCE_FORM_SLUG},
          ${'Daftar Hadir'},
          ${'Seminar Evaluasi Rancangan Aktualisasi Pelatihan Dasar CPNS Golongan II Angkatan V dan Golongan III Angkatan X Kemensetneg Tahun 2026'},
          'PUBLISHED'::"FormStatus",
          'STANDARD'::"FormMode",
          ${'Kehadiran Anda telah berhasil dicatat.'},
          ${serializeFormSettings('WEBINAR', quizSettings)}::jsonb,
          NOW(),
          NOW()
        )
        ON CONFLICT (slug) DO UPDATE SET
          title = EXCLUDED.title,
          description = EXCLUDED.description,
          success_message = EXCLUDED.success_message,
          settings_json = COALESCE(forms.settings_json, EXCLUDED.settings_json),
          updated_at = NOW()
      `

      formId = ATTENDANCE_FORM_ID
    } else {
      await tx.$executeRaw`
        UPDATE forms
        SET
          title = ${'Daftar Hadir'},
          description = ${'Seminar Evaluasi Rancangan Aktualisasi Pelatihan Dasar CPNS Golongan II Angkatan V dan Golongan III Angkatan X Kemensetneg Tahun 2026'},
          success_message = ${'Kehadiran Anda telah berhasil dicatat.'},
          settings_json = ${serializeFormSettings('WEBINAR', quizSettings)}::jsonb,
          updated_at = NOW()
        WHERE id = ${formId}
      `
    }

    const existingFields = await tx.$queryRaw<FieldRow[]>`
      SELECT
        id,
        form_id AS "formId",
        label,
        type::text AS type,
        "order",
        required,
        placeholder
      FROM form_fields
      WHERE form_id = ${formId}
      ORDER BY "order" ASC
    `

    const existingFieldsById = new Map(existingFields.map((field) => [field.id, field]))
    const existingFieldsByName = new Map(existingFields.map((field) => [mapFieldName(field), field]))
    const needsBranchingShift = !existingFieldsById.has('attendance-field-0')
    const attendanceFieldIds = new Set(defaultAttendanceFields.map((field) => field.id))

    if (existingFields.length > 0) {
      await tx.$executeRaw`
        UPDATE form_fields
        SET "order" = "order" + 1000, updated_at = NOW()
        WHERE form_id = ${formId}
      `
    }

    for (const field of existingFields) {
      if (attendanceFieldIds.has(field.id)) {
        continue
      }

      await tx.$executeRaw`
        UPDATE form_fields
        SET "order" = ${needsBranchingShift ? field.order + 1 : field.order}, updated_at = NOW()
        WHERE id = ${field.id}
      `
    }

    for (const field of defaultAttendanceFields) {
      const existingField = existingFieldsById.get(field.id) ?? existingFieldsByName.get(field.name)

      if (existingField) {
        await tx.$executeRaw`
          UPDATE form_fields
          SET
            type = ${field.type}::"FieldType",
            "order" = ${field.order},
            required = ${field.required},
            placeholder = ${existingField.placeholder ?? field.placeholder},
            is_active = ${true},
            updated_at = NOW()
          WHERE id = ${field.id}
        `
      } else {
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
            ${field.order},
            ${field.required},
            ${field.placeholder},
            ${null},
            ${true},
            NOW(),
            NOW()
          )
        `
      }

      const shouldRefreshOptions = field.type === 'RADIO' && (field.id === 'attendance-field-0' || !existingField)

      if (shouldRefreshOptions) {
        await tx.$executeRaw`DELETE FROM field_options WHERE field_id = ${field.id}`

        for (let index = 0; index < field.options.length; index += 1) {
          const option = field.options[index]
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
              ${`${field.id}-option-${index + 1}`},
              ${field.id},
              ${option},
              ${option},
              ${index + 1},
              ${false},
              ${0},
              NOW()
            )
            ON CONFLICT (id) DO UPDATE SET
              field_id = EXCLUDED.field_id,
              label = EXCLUDED.label,
              value = EXCLUDED.value,
              "order" = EXCLUDED."order",
              is_correct = EXCLUDED.is_correct,
              points = EXCLUDED.points
          `
        }
      }
    }
  })
}

async function ensureAttendanceTemplateReady() {
  if (attendanceTemplateReady) {
    return
  }

  if (!attendanceTemplatePromise) {
    attendanceTemplatePromise = seedAttendanceTemplateIfNeeded()
      .then(() => {
        attendanceTemplateReady = true
      })
      .catch((error) => {
        attendanceTemplatePromise = null
        throw error
      })
  }

  await attendanceTemplatePromise
}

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

  if (!entry) {
    return undefined
  }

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
      if (entry.expiresAt <= now) {
        publicFormCache.delete(key)
      }
    }
    while (publicFormCache.size >= MAX_PUBLIC_FORM_CACHE) {
      const oldestKey = publicFormCache.keys().next().value
      if (oldestKey === undefined) {
        break
      }
      publicFormCache.delete(oldestKey)
    }
  }

  const ttl = value === null ? PUBLIC_FORM_NEGATIVE_CACHE_TTL_MS : PUBLIC_FORM_CACHE_TTL_MS
  publicFormCache.set(slug, {
    value,
    expiresAt: now + ttl,
  })
}

async function fetchPublicFormRows(slug: string): Promise<PublicFormRowsResult | null> {
  const forms = await prisma.$queryRaw<FormRow[]>`
    SELECT
      id,
      slug,
      title,
      description,
      success_message AS "successMessage",
      settings_json AS "settingsJson"
    FROM forms
    WHERE slug = ${slug} AND status = 'PUBLISHED'::"FormStatus"
    LIMIT 1
  `

  const form = forms[0]

  if (!form) {
    return null
  }

  const fields = await prisma.$queryRaw<FieldRow[]>`
    SELECT
      id,
      form_id AS "formId",
      label,
      type::text AS type,
      "order",
      required,
      placeholder
    FROM form_fields
    WHERE form_id = ${form.id} AND is_active = true
    ORDER BY "order" ASC
  `

  const options = await prisma.$queryRaw<FieldOptionRow[]>`
    SELECT
      field_id AS "fieldId",
      label,
      value,
      "order",
      is_correct AS "isCorrect",
      points
    FROM field_options
    WHERE field_id IN (
      SELECT id FROM form_fields WHERE form_id = ${form.id} AND is_active = true
    )
    ORDER BY "order" ASC
  `

  return { form, fields, options }
}

async function getPublicFormRows(slug: string): Promise<PublicFormRowsResult | null> {
  const cached = getCachedPublicFormRows(slug)
  if (cached !== undefined) {
    return cached
  }

  const inflight = publicFormInflight.get(slug)
  if (inflight) {
    return inflight
  }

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
    SELECT
      id,
      slug,
      title,
      description,
      success_message AS "successMessage",
      status::text AS status,
      mode::text AS mode,
      settings_json AS "settingsJson",
      updated_at AS "updatedAt"
    FROM forms
    WHERE id = ${id}
    LIMIT 1
  `

  const form = forms[0]

  if (!form) {
    return null
  }

  const fields = await prisma.$queryRaw<FieldRow[]>`
    SELECT
      id,
      form_id AS "formId",
      label,
      type::text AS type,
      "order",
      required,
      placeholder
    FROM form_fields
    WHERE form_id = ${form.id} AND is_active = true
    ORDER BY "order" ASC
  `

  const options = await prisma.$queryRaw<FieldOptionRow[]>`
    SELECT
      field_id AS "fieldId",
      label,
      value,
      "order",
      is_correct AS "isCorrect",
      points
    FROM field_options
    WHERE field_id IN (
      SELECT id FROM form_fields WHERE form_id = ${form.id} AND is_active = true
    )
    ORDER BY "order" ASC
  `

  return { form, fields, options }
}

function mapPublicFormRowsToDefinition(rows: PublicFormRowsResult): PublicFormDefinition {
  const optionsByField = buildPublicOptionsByField(rows.options)
  const copyRules = readFormCopyRules(rows.form.settingsJson ?? null, rows.fields.map((f) => f.id))
  const copyRuleByTargetId = new Map(copyRules.map((rule) => [rule.targetFieldId, rule]))
  const fileConfigs = readFormFileConfigs(rows.form.settingsJson ?? null, rows.fields.map((f) => f.id))
  const fileConfigByFieldId = new Map(fileConfigs.map((cfg) => [cfg.fieldId, cfg]))

  const fields = rows.fields.flatMap<FormField>((field) => {
    const fieldOptions = rows.options.filter((option) => option.fieldId === field.id)
    const mappedType = resolveFormFieldType(field.type, fieldOptions)

    if (!mappedType) {
      return []
    }

    const name = mapFieldName(field)
    const copyRule = copyRuleByTargetId.get(field.id)
    const copyProps = copyRule ? {
      copyFromFieldId: copyRule.sourceFieldId,
      copyFromLabel: copyRule.checkboxLabel,
    } : {}

    if (mappedType === 'radio' || mappedType === 'likert') {
      return [{
        id: field.id,
        name,
        label: field.label,
        type: mappedType,
        required: field.required,
        options: optionsByField[field.id] ?? [],
        isQuizQuestion: fieldOptions.some((option) => option.isCorrect),
        ...copyProps,
      }]
    }

    if (mappedType === 'select') {
      return [{
        id: field.id,
        name,
        label: field.label,
        type: mappedType,
        required: field.required,
        options: optionsByField[field.id] ?? [],
        isQuizQuestion: fieldOptions.some((option) => option.isCorrect),
        ...copyProps,
      }]
    }

    if (mappedType === 'yes_no' || mappedType === 'checkbox') {
      return [{
        id: field.id,
        name,
        label: field.label,
        type: mappedType,
        required: field.required,
        ...copyProps,
      }]
    }

    if (mappedType === 'signature') {
      return [{
        id: field.id,
        name,
        label: field.label,
        type: mappedType,
        required: field.required,
        ...copyProps,
      }]
    }

    if (mappedType === 'file') {
      const config = fileConfigByFieldId.get(field.id)
      return [{
        id: field.id,
        name,
        label: field.label,
        type: mappedType,
        required: field.required,
        maxSizeMB: config?.maxSizeMB ?? 5,
        allowedPreset: config?.allowedPreset ?? 'images_and_pdf',
        maxFiles: config?.maxFiles ?? 1,
        ...copyProps,
      }]
    }

    return [{
      id: field.id,
      name,
      label: field.label,
      type: mappedType,
      required: field.required,
      placeholder: field.placeholder,
      maxLength: name === 'nipNrp' ? 50 : MAX_TEXT_LENGTH,
      rows: mappedType === 'textarea' ? 3 : undefined,
      ...copyProps,
    }]
  })

  return {
    id: rows.form.id,
    slug: rows.form.slug,
    title: rows.form.title,
    description: rows.form.description,
    successMessage: rows.form.successMessage,
    submitLabel: 'Submit',
    fields,
    settings: buildFormSettings(rows.form, fields),
  }
}

export async function getPublicFormBySlug(slug: string): Promise<PublicFormDefinition | null> {
  const rows = await getPublicFormRows(slug)

  if (!rows) {
    return null
  }

  return mapPublicFormRowsToDefinition(rows)
}

async function verifySubmissionFileFields(
  formId: string,
  fields: FieldRow[],
  values: Record<string, string>
) {
  const fileFields = fields.filter((f) => f.type === 'FILE')
  for (const field of fileFields) {
    const fieldName = mapFieldName(field)
    const fileId = values[fieldName]?.trim()
    if (fileId) {
      const eligible = await verifyFilesEligibleForSubmission({
        formId,
        fieldId: field.id,
        fileIds: [fileId],
      })
      if (!eligible) {
        throw new FormSubmissionError(
          'Berkas yang diunggah tidak valid atau bukan milik formulir ini',
          400
        )
      }
    }
  }
}

async function linkSubmissionFileFields(
  formId: string,
  fields: FieldRow[],
  values: Record<string, string>,
  submissionId: string
) {
  const fileFields = fields.filter((f) => f.type === 'FILE')
  for (const field of fileFields) {
    const fieldName = mapFieldName(field)
    const fileId = values[fieldName]?.trim()
    if (fileId) {
      try {
        await linkFilesToSubmission({
          formId,
          submissionId,
          fieldId: field.id,
          fileIds: [fileId],
        })
      } catch (err) {
        if (err instanceof InvalidFileStatusTransitionError) {
          throw new FormSubmissionError('Berkas yang diunggah tidak valid atau sudah kedaluwarsa', 400)
        }
        throw err
      }
    }
  }
}

async function createFormsEngineSubmission(
  rows: PublicFormRowsResult,
  values: Record<string, string>,
  path: Record<string, unknown> | null = null
): Promise<PublicSubmissionResult> {
  await verifySubmissionFileFields(rows.form.id, rows.fields, values)
  const submissionId = randomId('submission')

  await executeRawWithRetry(buildFormSubmissionMutation(rows, values, submissionId, mapFieldName, path))
  await linkSubmissionFileFields(rows.form.id, rows.fields, values, submissionId)

  return {
    id: submissionId,
    message: 'Form berhasil dikirim',
  }
}

async function createWebinarSubmission(
  form: PublicFormDefinition,
  rows: NonNullable<Awaited<ReturnType<typeof getPublicFormRows>>>,
  values: Record<string, string>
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
          rows,
          values,
          submissionId,
          submissionMeta,
          mapFieldName,
          'nipNrp',
          values.nipNrp
        )
      )
    } else {
      await enqueueSubmissionJob(rows, values, submissionId, submissionMeta, mapFieldName)
    }

    await linkSubmissionFileFields(rows.form.id, rows.fields, values, submissionId)

    return {
      id: submissionId,
      message: 'Daftar hadir berhasil disimpan',
    }
  } catch (error) {
    if (error instanceof FormSubmissionError) {
      throw error
    }

    if (isDuplicateAttendanceError(error)) {
      throw new FormSubmissionError(
        'NIP/NRP sudah terdaftar. Anda sudah mengisi daftar hadir.',
        409
      )
    }

    throw error
  }
}

export async function createAttendanceSubmission(payload: Record<string, unknown>) {
  const rows = await getPublicFormRows(ATTENDANCE_FORM_SLUG)

  if (!rows) {
    throw new FormSubmissionError('Form daftar hadir tidak ditemukan', 404)
  }

  const form = mapPublicFormRowsToDefinition(rows)
  const values = validateFormSubmission(form, payload)

  if (shouldUseLegacyAttendanceSubmission(form)) {
    return createWebinarSubmission(form, rows, values)
  }

  return createFormsEngineSubmission(rows, values, buildSubmissionMeta(form, rows, values, mapFieldName))
}

export async function createPublicFormSubmission(
  slug: string,
  payload: Record<string, unknown>
): Promise<PublicSubmissionResult> {
  const rows = await getPublicFormRows(slug)

  if (!rows) {
    throw new FormSubmissionError('Form tidak ditemukan', 404)
  }

  const form = mapPublicFormRowsToDefinition(rows)
  const values = validateFormSubmission(form, payload)

  if (shouldUseLegacyAttendanceSubmission(form)) {
    return createWebinarSubmission(form, rows, values)
  }

  return createFormsEngineSubmission(rows, values, buildSubmissionMeta(form, rows, values, mapFieldName))
}

export async function getPublicSubmissionSummary(
  slug: string,
  submissionId: string
): Promise<PublicSubmissionSummary | null> {
  const rows = await prisma.$queryRaw<Array<{
    id: string
    title: string
    pathJson: JsonValue | null
  }>>`
    SELECT
      s.id,
      f.title,
      s.path_json AS "pathJson"
    FROM submissions s
    JOIN forms f ON f.id = s.form_id
    WHERE s.id = ${submissionId} AND f.slug = ${slug}
    LIMIT 1
  `

  const row = rows[0]

  if (!row) {
    return null
  }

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
  const exportPagination = normalizeAdminSubmissionPagination(
    pagination,
    ADMIN_EXCEL_EXPORT_ROW_LIMIT,
  )
  const data = await listAdminFormSubmissions(
    id,
    filters,
    exportPagination,
  )

  if (!data) {
    throw new FormSubmissionError('Form tidak ditemukan', 404)
  }

  const fileSlug = slugify(data.form.slug || data.form.title) || 'form-submissions'
  return buildAdminFormSubmissionsWorkbook(data, fileSlug)
}

export async function getFormAnalytics(
  id: string,
  options?: FormAnalyticsOptions,
): Promise<FormAnalyticsResult | null> {
  return getFormAnalyticsRecord(id, getAdminFormDetail, options)
}


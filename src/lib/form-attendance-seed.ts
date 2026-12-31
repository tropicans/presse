import type { JsonValue } from '@prisma/client/runtime/client'
import { prisma } from '@/lib/prisma'
import {
  ATTENDANCE_FORM_ID,
  ATTENDANCE_FORM_SLUG,
  ATTENDANCE_PARTICIPANT_TYPE_OPTIONS,
  normalizeLabel,
  readQuizSettings,
  serializeFormSettings,
} from './form-settings'
import type { FieldType, FormMode } from './form-types'

const WEBINAR_CORE_FIELD_ID_PREFIX = 'webinar-core-'

export interface FormRow {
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

export interface FieldRow {
  id: string
  formId: string
  label: string
  type: FieldType
  order: number
  required: boolean
  placeholder: string | null
}

export interface FieldOptionRow {
  fieldId: string
  label: string
  value: string
  order: number
  isCorrect: boolean
  points: number
}

export interface PublicFormRowsResult {
  form: FormRow
  fields: FieldRow[]
  options: FieldOptionRow[]
}

const defaultAttendanceFields = [
  { id: 'attendance-field-0', name: 'participantType', label: 'Tipe Peserta', type: 'RADIO' as const, order: 1, required: true, placeholder: null, options: [...ATTENDANCE_PARTICIPANT_TYPE_OPTIONS] },
  { id: 'attendance-field-1', name: 'namaLengkap', label: 'Nama Lengkap', type: 'SHORT_TEXT' as const, order: 2, required: true, placeholder: null, options: [] as string[] },
  { id: 'attendance-field-2', name: 'nipNrp', label: 'NIP/NRP', type: 'SHORT_TEXT' as const, order: 3, required: true, placeholder: null, options: [] as string[] },
  { id: 'attendance-field-3', name: 'jabatan', label: 'Jabatan', type: 'LONG_TEXT' as const, order: 4, required: true, placeholder: null, options: [] as string[] },
  { id: 'attendance-field-4', name: 'unitKerja', label: 'Unit Kerja', type: 'LONG_TEXT' as const, order: 5, required: true, placeholder: null, options: [] as string[] },
  { id: 'attendance-field-5', name: 'sebagai', label: 'Sebagai', type: 'RADIO' as const, order: 6, required: true, placeholder: null, options: ['Penguji', 'Coach', 'Mentor'] },
  { id: 'attendance-field-6', name: 'signature', label: 'Tanda Tangan', type: 'SIGNATURE' as const, order: 7, required: true, placeholder: null, options: [] as string[] },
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

export function mapFieldName(field: Pick<FieldRow, 'id' | 'label' | 'order'>) {
  if (field.id.startsWith(WEBINAR_CORE_FIELD_ID_PREFIX)) {
    const encodedName = field.id.slice(WEBINAR_CORE_FIELD_ID_PREFIX.length).split('-')[0]
    if (encodedName) return encodedName
  }

  return attendanceFieldNameById[field.id]
    ?? fieldNameByLabel[normalizeLabel(field.label)]
    ?? `field_${field.order}`
}

let attendanceTemplateReady = false
let attendanceTemplatePromise: Promise<void> | null = null

export async function seedAttendanceTemplateIfNeeded() {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(4243, hashtext(${ATTENDANCE_FORM_SLUG}))`

    const existingRows = await tx.$queryRaw<FormRow[]>`
      SELECT id, slug, title, description, success_message AS "successMessage", settings_json AS "settingsJson"
      FROM forms WHERE slug = ${ATTENDANCE_FORM_SLUG} LIMIT 1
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
      SELECT id, form_id AS "formId", label, type::text AS type, "order", required, placeholder
      FROM form_fields WHERE form_id = ${formId} ORDER BY "order" ASC
    `

    const existingFieldsById = new Map(existingFields.map((field) => [field.id, field]))
    const existingFieldsByName = new Map(existingFields.map((field) => [mapFieldName(field), field]))
    const needsBranchingShift = !existingFieldsById.has('attendance-field-0')
    const attendanceFieldIds = new Set(defaultAttendanceFields.map((field) => field.id))

    if (existingFields.length > 0) {
      await tx.$executeRaw`UPDATE form_fields SET "order" = "order" + 1000, updated_at = NOW() WHERE form_id = ${formId}`
    }

    for (const field of existingFields) {
      if (attendanceFieldIds.has(field.id)) continue
      await tx.$executeRaw`
        UPDATE form_fields SET "order" = ${needsBranchingShift ? field.order + 1 : field.order}, updated_at = NOW() WHERE id = ${field.id}
      `
    }

    for (const field of defaultAttendanceFields) {
      const existingField = existingFieldsById.get(field.id) ?? existingFieldsByName.get(field.name)

      if (existingField) {
        await tx.$executeRaw`
          UPDATE form_fields
          SET type = ${field.type}::"FieldType", "order" = ${field.order}, required = ${field.required},
              placeholder = ${existingField.placeholder ?? field.placeholder}, is_active = ${true}, updated_at = NOW()
          WHERE id = ${field.id}
        `
      } else {
        await tx.$executeRaw`
          INSERT INTO form_fields (id, form_id, label, type, "order", required, placeholder, help_text, is_active, created_at, updated_at)
          VALUES (${field.id}, ${formId}, ${field.label}, ${field.type}::"FieldType", ${field.order},
                  ${field.required}, ${field.placeholder}, ${null}, ${true}, NOW(), NOW())
        `
      }

      if (field.type === 'RADIO' && (field.id === 'attendance-field-0' || !existingField)) {
        await tx.$executeRaw`DELETE FROM field_options WHERE field_id = ${field.id}`
        for (let index = 0; index < field.options.length; index += 1) {
          const option = field.options[index]
          await tx.$executeRaw`
            INSERT INTO field_options (id, field_id, label, value, "order", is_correct, points, created_at)
            VALUES (${`${field.id}-option-${index + 1}`}, ${field.id}, ${option}, ${option}, ${index + 1}, ${false}, ${0}, NOW())
            ON CONFLICT (id) DO UPDATE SET
              field_id = EXCLUDED.field_id, label = EXCLUDED.label, value = EXCLUDED.value,
              "order" = EXCLUDED."order", is_correct = EXCLUDED.is_correct, points = EXCLUDED.points
          `
        }
      }
    }
  })
}

export async function ensureAttendanceTemplateReady() {
  if (attendanceTemplateReady) return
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

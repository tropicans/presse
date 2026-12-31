import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import {
  ATTENDANCE_FORM_ID,
  ATTENDANCE_FORM_SLUG,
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
import { getFormTemplateById, type FormTemplateId } from '@/lib/form-templates'
import {
  FormSubmissionError,
  type AdminFormDetail,
  type FileFieldConfig,
  type FileFieldPreset,
  type FormFieldCopyRule,
  type FormFieldType,
  type FormMode,
} from '@/lib/form-types'
import {
  buildDuplicatedFormPlan,
  duplicateAdminFormRecord as duplicateAdminFormRecordImpl,
  type DuplicatedFormPlan,
} from './form-admin-duplicate'
import {
  listAdminFormsRecord,
  mapFormFieldTypeToDb,
  normalizeAdminConditionalRoutes,
  normalizeAdminFormPages,
  type AdminFieldOptionRow,
  type AdminFieldRow,
  type AdminFormRow,
  type FormAdminDeps,
  type UpdateAdminFormPayload,
} from './form-admin-helpers'

export {
  buildDuplicatedFormPlan,
  listAdminFormsRecord,
  mapFormFieldTypeToDb,
  normalizeAdminConditionalRoutes,
  normalizeAdminFormPages,
}
export type {
  AdminFieldOptionRow,
  AdminFieldRow,
  AdminFormRow,
  DuplicatedFormPlan,
  FormAdminDeps,
  UpdateAdminFormPayload,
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
      if (!type) return []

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
          nextPageId: nextPageIdByOptionKey.get(createConditionalRouteKey(field.id, option.label)),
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
    'text', 'textarea', 'radio', 'select', 'likert', 'signature', 'yes_no', 'checkbox', 'file',
  ])

  if (normalizedPayloadFields.length === 0) {
    throw new FormSubmissionError('Form harus memiliki minimal satu field', 400)
  }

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
      const allowedPreset: FileFieldPreset = (
        f.allowedPreset === 'images'
        || f.allowedPreset === 'pdf'
        || f.allowedPreset === 'images_and_pdf'
        || f.allowedPreset === 'all'
      )
        ? f.allowedPreset
        : 'images_and_pdf'
      const rawCount = typeof f.maxFiles === 'number' ? f.maxFiles : 1
      const maxFiles = Math.max(1, Math.min(5, Math.round(rawCount)))
      return { fieldId: f.id, maxSizeMB, allowedPreset, maxFiles }
    })

  if (formPages.some((page) => page.fieldIds.length === 0)) {
    throw new FormSubmissionError('Setiap langkah harus memiliki minimal satu field', 400)
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(4242, hashtext(${id}))`

    const fieldCountRows = await tx.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count FROM form_fields WHERE form_id = ${id}
    `
    const fieldCount = Number(fieldCountRows[0]?.count ?? BigInt(0))
    const maxOrderRows = await tx.$queryRaw<Array<{ max_order: number | null }>>`
      SELECT MAX("order")::integer AS max_order FROM form_fields WHERE form_id = ${id}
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
        settings_json = ${serializeFormSettings(workflow, quizSettings, formPages, conditionalRoutes, copyRules, fileConfigs)}::jsonb,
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
      SET "order" = ${tempOrderBase} + ordered_fields.row_num, updated_at = NOW()
      FROM ordered_fields
      WHERE fields.id = ordered_fields.id
    `

    for (let index = 0; index < normalizedPayloadFields.length; index += 1) {
      const field = normalizedPayloadFields[index]
      const label = field.label.trim()
      if (!label) throw new FormSubmissionError('Label pertanyaan wajib diisi', 400)
      if (!allowedTypes.has(field.type)) throw new FormSubmissionError('Tipe field tidak valid', 400)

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
        await tx.$executeRaw`
          UPDATE form_fields
          SET label = ${label}, type = ${dbType}::"FieldType", required = ${field.required},
              placeholder = ${placeholder}, is_active = ${true}, updated_at = NOW()
          WHERE id = ${field.id}
        `
      } else {
        const newFieldId = field.id.startsWith('new-') ? deps.randomId('field') : field.id
        await tx.$executeRaw`
          INSERT INTO form_fields (id, form_id, label, type, "order", required, placeholder, help_text, is_active, created_at, updated_at)
          VALUES (${newFieldId}, ${id}, ${label}, ${dbType}::"FieldType", ${tempOrderBase + fieldCount + index + 1},
                  ${field.required}, ${placeholder}, ${null}, ${true}, NOW(), NOW())
        `
        field.id = newFieldId
      }

      await tx.$executeRaw`DELETE FROM field_options WHERE field_id = ${field.id}`
      if (field.type === 'radio' || field.type === 'select' || field.type === 'likert') {
        for (let optionIndex = 0; optionIndex < options.length; optionIndex += 1) {
          const option = options[optionIndex]
          await tx.$executeRaw`
            INSERT INTO field_options (id, field_id, label, value, "order", is_correct, points, created_at)
            VALUES (${deps.randomId('option')}, ${field.id}, ${option.label}, ${option.label}, ${optionIndex + 1},
                    ${option.isCorrect}, ${option.points}, NOW())
          `
        }
      }
    }

    for (let index = 0; index < normalizedPayloadFields.length; index += 1) {
      await tx.$executeRaw`
        UPDATE form_fields SET "order" = ${index + 1}, updated_at = NOW() WHERE id = ${normalizedPayloadFields[index].id}
      `
    }

    for (const existingField of current.fields) {
      if (!normalizedPayloadFields.some((field) => field.id === existingField.id)) {
        await tx.$executeRaw`UPDATE form_fields SET is_active = ${false}, updated_at = NOW() WHERE id = ${existingField.id}`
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
  const starterFields = starterFieldDefs.map((field) => ({ ...field, id: deps.randomId('field') }))

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      INSERT INTO forms (id, slug, title, description, status, mode, success_message, settings_json, created_at, updated_at)
      VALUES (${formId}, ${candidateSlug}, ${normalizedTitle}, ${description}, 'DRAFT'::"FormStatus",
              ${formMode}::"FormMode", ${successMessage},
              ${serializeFormSettings('STANDARD', { passingPercentage: DEFAULT_QUIZ_PASS_PERCENTAGE }, createDefaultFormPages(starterFields.map((f) => f.id)))}::jsonb,
              NOW(), NOW())
    `

    for (let index = 0; index < starterFields.length; index += 1) {
      const field = starterFields[index]
      await tx.$executeRaw`
        INSERT INTO form_fields (id, form_id, label, type, "order", required, placeholder, help_text, is_active, created_at, updated_at)
        VALUES (${field.id}, ${formId}, ${field.label}, ${field.type}::"FieldType", ${index + 1},
                ${field.required}, ${field.placeholder ?? null}, ${null}, ${true}, NOW(), NOW())
      `

      const options = field.options ?? []
      for (let optionIndex = 0; optionIndex < options.length; optionIndex += 1) {
        const option = options[optionIndex]
        await tx.$executeRaw`
          INSERT INTO field_options (id, field_id, label, value, "order", is_correct, points, created_at)
          VALUES (${deps.randomId('option')}, ${field.id}, ${option.label}, ${option.label}, ${optionIndex + 1},
                  ${option.isCorrect === true}, ${option.points ?? 0}, NOW())
        `
      }
    }
  })

  deps.invalidatePublicFormCache(candidateSlug)
  revalidatePath(`/f/${candidateSlug}`)

  return await getAdminFormDetailRecord(formId, deps)
}

export async function duplicateAdminFormRecord(
  id: string,
  deps: Pick<
    FormAdminDeps,
    'getFormRowsById' | 'buildAdminOptionsByField' | 'resolveFormFieldType' | 'mapFieldName' | 'invalidatePublicFormCache' | 'slugify' | 'randomId'
  >,
) {
  return duplicateAdminFormRecordImpl(id, deps, getAdminFormDetailRecord)
}

export async function deleteAdminFormRecord(
  id: string,
  invalidatePublicFormCache: (slug?: string) => void,
) {
  const deleted = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(4242, hashtext(${id}))`

    const forms = await tx.$queryRaw<Array<{ id: string; slug: string; status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' }>>`
      SELECT id, slug, status::text AS status FROM forms WHERE id = ${id} LIMIT 1
    `
    const form = forms[0]
    if (!form) throw new FormSubmissionError('Form tidak ditemukan', 404)
    if (form.id === ATTENDANCE_FORM_ID || form.slug === ATTENDANCE_FORM_SLUG) {
      throw new FormSubmissionError('Form template attendance tidak boleh dihapus', 403)
    }
    if (form.status !== 'ARCHIVED') {
      throw new FormSubmissionError('Arsipkan form terlebih dahulu sebelum menghapus', 409)
    }

    const [submissionCountRows, jobCountRows] = await Promise.all([
      tx.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*)::bigint AS count FROM submissions WHERE form_id = ${id}`,
      tx.$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*)::bigint AS count FROM submission_jobs WHERE form_id = ${id}`,
    ])
    if (Number(submissionCountRows[0]?.count ?? BigInt(0)) > 0 || Number(jobCountRows[0]?.count ?? BigInt(0)) > 0) {
      throw new FormSubmissionError('Form yang sudah punya data tidak bisa dihapus', 409)
    }

    await tx.$executeRaw`DELETE FROM submission_jobs WHERE form_id = ${id}`
    await tx.$executeRaw`DELETE FROM forms WHERE id = ${id}`
    return form
  })

  invalidatePublicFormCache(deleted.slug)
  revalidatePath(`/f/${deleted.slug}`)
  return deleted
}

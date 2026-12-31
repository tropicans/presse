import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import {
  normalizePassingPercentage,
  serializeFormSettings,
} from '@/lib/form-settings'
import {
  FormSubmissionError,
  type AdminFormDetail,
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
import {
  mapFormFieldTypeToDb,
  normalizeAdminConditionalRoutes,
  normalizeAdminFormPages,
  type FormAdminDeps,
} from './form-admin-helpers'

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

    return { newId, oldField: field, options }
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

      return { fieldId: entry.newId, maxSizeMB, allowedPreset, maxFiles }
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
  getAdminFormDetail: (
    targetId: string,
    targetDeps: Pick<FormAdminDeps, 'getFormRowsById' | 'buildAdminOptionsByField' | 'resolveFormFieldType' | 'mapFieldName'>,
  ) => Promise<AdminFormDetail | null>,
) {
  const source = await getAdminFormDetail(id, deps)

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

  return await getAdminFormDetail(plan.formId, deps)
}

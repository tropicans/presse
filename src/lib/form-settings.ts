import type { JsonValue } from '@prisma/client/runtime/client'
import type { AdminPreviewField } from '@/lib/admin-form-preview'
import type {
  AdminEditableField,
  FileField,
  FileFieldConfig,
  FileFieldPreset,
  FormBranchingConfig,
  FormConditionalRoute,
  FormField,
  FormFieldCopyRule,
  FormPageDefinition,
  FormSettings,
  FormStepDefinition,
  FormWorkflow,
  PublicFormDefinition,
  QuizSettings,
} from '@/lib/form-types'

export const DEFAULT_QUIZ_PASS_PERCENTAGE = 70
export const ATTENDANCE_FORM_SLUG = 'attendance-template'
export const ATTENDANCE_FORM_ID = 'attendance-template-form'
export const ATTENDANCE_PARTICIPANT_TYPE_OPTIONS = ['Internal', 'Eksternal'] as const
export const CONDITIONAL_ROUTE_SUBMIT = '__SUBMIT__'

export function normalizeLabel(label: string) {
  return label.trim().toLowerCase()
}

export function sameChoice(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase()
}

export function createConditionalRouteKey(fieldId: string, optionLabel: string) {
  return `${fieldId}::${normalizeLabel(optionLabel)}`
}

export function fieldToAdminPreviewField(field: FormField | AdminEditableField): AdminPreviewField {
  const isEditable = 'pageId' in field
    && Array.isArray((field as AdminEditableField).options)
    && typeof (field as AdminEditableField).options[0] === 'object'

  let options: AdminPreviewField['options'] = []
  if (isEditable) {
    options = ((field as AdminEditableField).options || []).map((opt) => ({
      label: opt.label,
      isCorrect: opt.isCorrect,
      points: opt.points,
      nextPageId: opt.nextPageId,
    }))
  } else if ('options' in field && Array.isArray((field as { options: string[] }).options)) {
    options = (field as { options: string[] }).options.map((opt) => ({
      label: opt,
      isCorrect: false,
      points: 0,
    }))
  }

  const fileProps = field.type === 'file' ? {
    maxSizeMB: (field as FileField | AdminEditableField).maxSizeMB ?? 5,
    allowedPreset: (field as FileField | AdminEditableField).allowedPreset ?? 'images_and_pdf',
    maxFiles: (field as FileField | AdminEditableField).maxFiles ?? 1,
  } : {}

  return {
    id: field.id,
    name: field.name,
    label: field.label,
    type: field.type,
    required: field.required ?? false,
    placeholder: ('placeholder' in field && typeof field.placeholder === 'string') ? field.placeholder : '',
    pageId: ('pageId' in field && typeof field.pageId === 'string') ? field.pageId : 'page-1',
    options,
    copyFromFieldId: field.copyFromFieldId,
    copyFromLabel: field.copyFromLabel,
    ...fileProps,
  }
}

export function normalizePassingPercentage(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_QUIZ_PASS_PERCENTAGE
  }

  return Math.min(100, Math.max(1, Math.round(value)))
}

export function readFormWorkflow(
  slug: string,
  settingsJson: JsonValue | null,
): FormWorkflow {
  if (slug === ATTENDANCE_FORM_SLUG) {
    return 'WEBINAR'
  }

  if (!settingsJson || typeof settingsJson !== 'object' || Array.isArray(settingsJson)) {
    return 'STANDARD'
  }

  const workflow = (settingsJson as Record<string, unknown>).workflow
  return workflow === 'WEBINAR' ? 'WEBINAR' : 'STANDARD'
}

export function readQuizSettings(settingsJson: JsonValue | null): QuizSettings {
  if (!settingsJson || typeof settingsJson !== 'object' || Array.isArray(settingsJson)) {
    return {
      passingPercentage: DEFAULT_QUIZ_PASS_PERCENTAGE,
    }
  }

  const settings = settingsJson as Record<string, unknown>
  const quiz = settings.quiz

  if (!quiz || typeof quiz !== 'object' || Array.isArray(quiz)) {
    return {
      passingPercentage: DEFAULT_QUIZ_PASS_PERCENTAGE,
    }
  }

  return {
    passingPercentage: normalizePassingPercentage((quiz as Record<string, unknown>).passingPercentage),
  }
}

export function createDefaultFormPages(fieldIds: string[]): FormPageDefinition[] {
  return [{
    id: 'page-1',
    fieldIds,
  }]
}

export function readFormPages(
  settingsJson: JsonValue | null,
  fieldIds: string[],
): FormPageDefinition[] {
  if (!settingsJson || typeof settingsJson !== 'object' || Array.isArray(settingsJson)) {
    return createDefaultFormPages(fieldIds)
  }

  const settings = settingsJson as Record<string, unknown>
  const rawPages = settings.pages

  if (!Array.isArray(rawPages) || rawPages.length === 0) {
    return createDefaultFormPages(fieldIds)
  }

  const availableIds = new Set(fieldIds)
  const seenFieldIds = new Set<string>()
  const pages = rawPages.flatMap<FormPageDefinition>((rawPage, index) => {
    if (!rawPage || typeof rawPage !== 'object' || Array.isArray(rawPage)) {
      return []
    }

    const page = rawPage as Record<string, unknown>
    const id = typeof page.id === 'string' && page.id.trim()
      ? page.id.trim()
      : `page-${index + 1}`
    const fieldIdsForPage = Array.isArray(page.fieldIds)
      ? page.fieldIds
        .filter((fieldId): fieldId is string => typeof fieldId === 'string' && availableIds.has(fieldId))
        .filter((fieldId) => {
          if (seenFieldIds.has(fieldId)) {
            return false
          }

          seenFieldIds.add(fieldId)
          return true
        })
      : []

    return [{
      id,
      fieldIds: fieldIdsForPage,
    }]
  })

  const unassignedFieldIds = fieldIds.filter((fieldId) => !seenFieldIds.has(fieldId))
  const nonEmptyPages = pages.filter((page) => page.fieldIds.length > 0)

  if (nonEmptyPages.length === 0) {
    return createDefaultFormPages(fieldIds)
  }

  if (unassignedFieldIds.length > 0) {
    nonEmptyPages[0] = {
      ...nonEmptyPages[0],
      fieldIds: [...nonEmptyPages[0].fieldIds, ...unassignedFieldIds],
    }
  }

  return nonEmptyPages
}

export function readFormConditionalRoutes(
  settingsJson: JsonValue | null,
  fieldIds: string[],
  pageIds: string[],
): FormConditionalRoute[] {
  if (!settingsJson || typeof settingsJson !== 'object' || Array.isArray(settingsJson)) {
    return []
  }

  const settings = settingsJson as Record<string, unknown>
  const rawRoutes = settings.conditionalRoutes

  if (!Array.isArray(rawRoutes) || rawRoutes.length === 0) {
    return []
  }

  const availableFieldIds = new Set(fieldIds)
  const availableTargets = new Set([...pageIds, CONDITIONAL_ROUTE_SUBMIT])
  const seenKeys = new Set<string>()

  return rawRoutes.flatMap<FormConditionalRoute>((rawRoute) => {
    if (!rawRoute || typeof rawRoute !== 'object' || Array.isArray(rawRoute)) {
      return []
    }

    const route = rawRoute as Record<string, unknown>
    const fieldId = typeof route.fieldId === 'string' ? route.fieldId.trim() : ''
    const optionLabel = typeof route.optionLabel === 'string' ? route.optionLabel.trim() : ''
    const nextPageId = typeof route.nextPageId === 'string' ? route.nextPageId.trim() : ''

    if (!fieldId || !optionLabel || !nextPageId) {
      return []
    }

    if (!availableFieldIds.has(fieldId) || !availableTargets.has(nextPageId)) {
      return []
    }

    const key = createConditionalRouteKey(fieldId, optionLabel)
    if (seenKeys.has(key)) {
      return []
    }

    seenKeys.add(key)
    return [{
      fieldId,
      optionLabel,
      nextPageId,
    }]
  })
}

export function readFormCopyRules(
  settingsJson: JsonValue | null,
  fieldIds: string[],
): FormFieldCopyRule[] {
  if (!settingsJson || typeof settingsJson !== 'object' || Array.isArray(settingsJson)) {
    return []
  }

  const settings = settingsJson as Record<string, unknown>
  const rawCopyRules = settings.copyRules

  if (!Array.isArray(rawCopyRules) || rawCopyRules.length === 0) {
    return []
  }

  const availableFieldIds = new Set(fieldIds)
  const seenTargets = new Set<string>()

  return rawCopyRules.flatMap<FormFieldCopyRule>((rawRule) => {
    if (!rawRule || typeof rawRule !== 'object' || Array.isArray(rawRule)) {
      return []
    }

    const rule = rawRule as Record<string, unknown>
    const targetFieldId = typeof rule.targetFieldId === 'string' ? rule.targetFieldId.trim() : ''
    const sourceFieldId = typeof rule.sourceFieldId === 'string' ? rule.sourceFieldId.trim() : ''
    const checkboxLabel = typeof rule.checkboxLabel === 'string' && rule.checkboxLabel.trim()
      ? rule.checkboxLabel.trim()
      : undefined

    if (!targetFieldId || !sourceFieldId || targetFieldId === sourceFieldId) {
      return []
    }

    if (!availableFieldIds.has(targetFieldId) || !availableFieldIds.has(sourceFieldId)) {
      return []
    }

    if (seenTargets.has(targetFieldId)) {
      return []
    }

    seenTargets.add(targetFieldId)
    return [{
      targetFieldId,
      sourceFieldId,
      checkboxLabel,
    }]
  })
}

export function readFormFileConfigs(
  settingsJson: JsonValue | null,
  availableFieldIds?: string[],
): FileFieldConfig[] {
  let settings = settingsJson
  if (typeof settingsJson === 'string') {
    try {
      settings = JSON.parse(settingsJson)
    } catch {
      return []
    }
  }

  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    return []
  }

  const rawConfigs = (settings as Record<string, unknown>).fileConfigs

  if (!Array.isArray(rawConfigs) || rawConfigs.length === 0) {
    return []
  }

  const validFieldIds = availableFieldIds ? new Set(availableFieldIds) : null
  const seenFieldIds = new Set<string>()

  return rawConfigs.flatMap<FileFieldConfig>((rawConfig) => {
    if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
      return []
    }

    const item = rawConfig as Record<string, unknown>
    const fieldId = typeof item.fieldId === 'string' ? item.fieldId.trim() : ''
    if (!fieldId) {
      return []
    }

    if (validFieldIds && !validFieldIds.has(fieldId)) {
      return []
    }

    if (seenFieldIds.has(fieldId)) {
      return []
    }
    seenFieldIds.add(fieldId)

    const rawSize = typeof item.maxSizeMB === 'number' ? item.maxSizeMB : 5
    const maxSizeMB = Math.max(1, Math.min(50, Math.round(rawSize)))

    let allowedPreset: FileFieldPreset = 'images_and_pdf'
    if (
      item.allowedPreset === 'images' ||
      item.allowedPreset === 'pdf' ||
      item.allowedPreset === 'images_and_pdf' ||
      item.allowedPreset === 'all'
    ) {
      allowedPreset = item.allowedPreset
    }

    const rawCount = typeof item.maxFiles === 'number' ? item.maxFiles : 1
    const maxFiles = Math.max(1, Math.min(5, Math.round(rawCount)))

    return [{
      fieldId,
      maxSizeMB,
      allowedPreset,
      maxFiles,
    }]
  })
}

export function serializeFormSettings(
  workflow: FormWorkflow,
  quizSettings: QuizSettings,
  pages?: FormPageDefinition[],
  conditionalRoutes?: FormConditionalRoute[],
  copyRules?: FormFieldCopyRule[],
  fileConfigs?: FileFieldConfig[],
) {
  return JSON.stringify({
    workflow,
    quiz: {
      passingPercentage: normalizePassingPercentage(quizSettings.passingPercentage),
    },
    pages: pages?.map((page) => ({
      id: page.id,
      fieldIds: page.fieldIds,
    })),
    conditionalRoutes: conditionalRoutes?.map((route) => ({
      fieldId: route.fieldId,
      optionLabel: route.optionLabel,
      nextPageId: route.nextPageId,
    })),
    copyRules: copyRules && copyRules.length > 0
      ? copyRules.map((rule) => ({
          targetFieldId: rule.targetFieldId,
          sourceFieldId: rule.sourceFieldId,
          checkboxLabel: rule.checkboxLabel || undefined,
        }))
      : undefined,
    fileConfigs: fileConfigs && fileConfigs.length > 0
      ? fileConfigs.map((cfg) => ({
          fieldId: cfg.fieldId,
          maxSizeMB: cfg.maxSizeMB ?? 5,
          allowedPreset: cfg.allowedPreset ?? 'images_and_pdf',
          maxFiles: cfg.maxFiles ?? 1,
        }))
      : undefined,
  })
}

export function buildAttendanceBranching(fields: FormField[]): FormBranchingConfig | undefined {
  const fieldNames = new Set(fields.map((field) => field.name))

  if (!fieldNames.has('participantType')) {
    return undefined
  }

  const sharedFieldNames = fields
    .map((field) => field.name)
    .filter((name) => name !== 'participantType' && name !== 'nipNrp')

  const steps: FormStepDefinition[] = [
    {
      id: 'participant-type',
      fieldNames: ['participantType'],
    },
  ]

  if (fieldNames.has('nipNrp')) {
    steps.push({
      id: 'internal-identity',
      fieldNames: ['nipNrp'],
    })
  }

  if (sharedFieldNames.length > 0) {
    steps.push({
      id: 'shared-attendance',
      fieldNames: sharedFieldNames,
    })
  }

  return {
    participantTypeFieldName: 'participantType',
    internalValue: ATTENDANCE_PARTICIPANT_TYPE_OPTIONS[0],
    externalValue: ATTENDANCE_PARTICIPANT_TYPE_OPTIONS[1],
    internalOnlyFieldNames: ['nipNrp'],
    steps,
  }
}

export function shouldUseLegacyAttendanceSubmission(form: PublicFormDefinition) {
  if (form.slug !== ATTENDANCE_FORM_SLUG || form.settings.legacyTarget !== 'attendance') {
    return false
  }

  const fieldNames = new Set(form.fields.map((field) => field.name))

  return [
    'participantType',
    'namaLengkap',
    'nipNrp',
    'jabatan',
    'unitKerja',
    'sebagai',
    'signature',
  ].every((fieldName) => fieldNames.has(fieldName))
}

export function buildFormSettings(
  form: { slug: string; settingsJson?: JsonValue | null },
  fields: FormField[],
): FormSettings {
  const workflow = readFormWorkflow(form.slug, form.settingsJson ?? null)
  const pages = workflow === 'STANDARD'
    ? readFormPages(form.settingsJson ?? null, fields.map((field) => field.id))
    : undefined

  const copyRules = readFormCopyRules(form.settingsJson ?? null, fields.map((field) => field.id))
  const fileConfigs = readFormFileConfigs(form.settingsJson ?? null, fields.map((field) => field.id))

  const hasQuizFields = fields.some((field) => field.isQuizQuestion)
  const settings: FormSettings = {
    workflow,
    uniqueFields: workflow === 'WEBINAR' ? ['nipNrp'] : undefined,
    legacyTarget: form.slug === ATTENDANCE_FORM_SLUG ? 'attendance' : undefined,
    branching: workflow === 'WEBINAR' ? buildAttendanceBranching(fields) : undefined,
    pages,
    conditionalRoutes: workflow === 'STANDARD' && pages
      ? readFormConditionalRoutes(
          form.settingsJson ?? null,
          fields.map((field) => field.id),
          pages.map((page) => page.id),
        )
      : undefined,
    copyRules: copyRules.length > 0 ? copyRules : undefined,
    fileConfigs: fileConfigs.length > 0 ? fileConfigs : undefined,
  }

  if (hasQuizFields) {
    settings.quiz = readQuizSettings(form.settingsJson ?? null)
  }

  return settings
}

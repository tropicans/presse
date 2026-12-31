import {
  buildFormSettings,
  readFormCopyRules,
  readFormFileConfigs,
  sameChoice,
} from './form-settings'
import { MAX_TEXT_LENGTH } from './form-submission-validation'
import type {
  AdminEditableFieldOption,
  FieldType,
  FormField,
  FormFieldType,
  PublicFormDefinition,
} from './form-types'
import {
  mapFieldName,
  type FieldOptionRow,
  type PublicFormRowsResult,
} from './form-attendance-seed'

export function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
}

export function randomId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`
}

export function mapFieldType(type: FieldType): FormFieldType | null {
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

export function resolveFormFieldType<T extends { isCorrect: boolean }>(
  type: FieldType,
  options: T[],
): FormFieldType | null {
  const mappedType = mapFieldType(type)
  if (mappedType === 'radio' && isLikertOptionSet(options)) return 'likert'
  return mappedType
}

export function buildPublicOptionsByField(options: FieldOptionRow[]) {
  return options.reduce<Record<string, string[]>>((acc, option) => {
    const value = option.value || option.label
    acc[option.fieldId] ??= []
    if (!acc[option.fieldId].some((existing) => sameChoice(existing, value))) {
      acc[option.fieldId].push(value)
    }
    return acc
  }, {})
}

export function buildAdminOptionsByField(options: FieldOptionRow[]) {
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

export function mapPublicFormRowsToDefinition(rows: PublicFormRowsResult): PublicFormDefinition {
  const optionsByField = buildPublicOptionsByField(rows.options)
  const copyRules = readFormCopyRules(rows.form.settingsJson ?? null, rows.fields.map((f) => f.id))
  const copyRuleByTargetId = new Map(copyRules.map((rule) => [rule.targetFieldId, rule]))
  const fileConfigs = readFormFileConfigs(rows.form.settingsJson ?? null, rows.fields.map((f) => f.id))
  const fileConfigByFieldId = new Map(fileConfigs.map((cfg) => [cfg.fieldId, cfg]))

  const fields = rows.fields.flatMap<FormField>((field) => {
    const fieldOptions = rows.options.filter((option) => option.fieldId === field.id)
    const mappedType = resolveFormFieldType(field.type, fieldOptions)
    if (!mappedType) return []

    const name = mapFieldName(field)
    const copyRule = copyRuleByTargetId.get(field.id)
    const copyProps = copyRule ? {
      copyFromFieldId: copyRule.sourceFieldId,
      copyFromLabel: copyRule.checkboxLabel,
    } : {}

    if (mappedType === 'radio' || mappedType === 'likert' || mappedType === 'select') {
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

    if (mappedType === 'yes_no' || mappedType === 'checkbox' || mappedType === 'signature') {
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

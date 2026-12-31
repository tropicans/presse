import type { FormField, FormStepDefinition, PublicFormDefinition } from '@/lib/forms'
import {
  isEmailField,
  isNameField,
  isNipNrpField,
  isPhoneField,
  validateEmail,
  validateName,
  validateNipNrp,
  validatePhoneNumber,
  validateSignatureValue,
} from '@/lib/form-validation'

export interface RenderStep extends FormStepDefinition {
  fields: FormField[]
}

export interface UploadedFileInfo {
  fileId: string
  filename: string
  size: number
  mime: string
}

const CONDITIONAL_ROUTE_SUBMIT = '__SUBMIT__'

export function createInitialValues(fields: FormField[]) {
  return fields.reduce<Record<string, string>>((acc, field) => {
    acc[field.name] = ''
    return acc
  }, {})
}

export function sameChoice(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase()
}

function createConditionalRouteKey(fieldId: string, optionLabel: string) {
  return `${fieldId}::${optionLabel.trim().toLowerCase()}`
}

export function isQuizField(field: FormField) {
  return 'isQuizQuestion' in field && field.isQuizQuestion === true
}

export function parseLikertOption(option: string) {
  const match = option.match(/^(\d+)\s*-\s*(.+)$/)
  if (!match) return { score: null, label: option }
  return { score: match[1], label: match[2] }
}

export function getDisplayLabel(
  field: FormField,
  formData: Record<string, string>,
  form: PublicFormDefinition,
) {
  const branching = form.settings.branching
  if (
    branching
    && sameChoice(formData[branching.participantTypeFieldName] ?? '', branching.externalValue)
    && field.name === 'unitKerja'
  ) {
    return 'Instansi'
  }
  return field.label
}

export function getParticipantTypeHint(field: FormField, option: string): string | null {
  const normalizedName = field.name.trim().toLowerCase()
  const normalizedLabel = field.label.trim().toLowerCase()
  const isParticipantTypeField = normalizedName === 'participanttype'
    || normalizedLabel.includes('tipe peserta')

  if (!isParticipantTypeField) return null
  if (sameChoice(option, 'Internal')) return 'Pegawai / peserta internal instansi'
  if (sameChoice(option, 'Eksternal')) return 'Tamu, penguji, atau instansi lain'
  return null
}

export function buildSteps(form: PublicFormDefinition, formData: Record<string, string>): RenderStep[] {
  const branching = form.settings.branching

  if (!branching) {
    const pages = form.settings.pages
    const conditionalRoutes = form.settings.conditionalRoutes ?? []

    if (!pages || pages.length === 0) {
      return [{
        id: 'single-step',
        fieldNames: form.fields.map((field) => field.name),
        fields: form.fields,
      }]
    }

    const fieldsById = new Map(form.fields.map((field) => [field.id, field]))
    const pageIndexById = new Map(pages.map((page, index) => [page.id, index]))
    const nextPageIdByRouteKey = new Map(
      conditionalRoutes.map((route) => [
        createConditionalRouteKey(route.fieldId, route.optionLabel),
        route.nextPageId,
      ]),
    )

    const activeSteps: RenderStep[] = []
    const visitedPageIds = new Set<string>()
    let currentPageId: string | null = pages[0]?.id ?? null

    while (currentPageId !== null) {
      if (visitedPageIds.has(currentPageId)) break
      visitedPageIds.add(currentPageId)

      const currentPageIndex = pageIndexById.get(currentPageId)
      if (currentPageIndex === undefined) break

      const page = pages[currentPageIndex]
      const fields = page.fieldIds
        .map((fieldId) => fieldsById.get(fieldId))
        .filter((field): field is FormField => Boolean(field))

      if (fields.length > 0) {
        activeSteps.push({
          id: page.id,
          fieldNames: fields.map((field) => field.name),
          fields,
        })
      }

      let nextPageId: string | null = pages[currentPageIndex + 1]?.id ?? null
      for (const field of fields) {
        if (field.type !== 'radio' && field.type !== 'select') continue
        const selectedValue = formData[field.name] ?? ''
        if (!selectedValue) continue

        const conditionalNextPageId = nextPageIdByRouteKey.get(
          createConditionalRouteKey(field.id, selectedValue),
        )
        if (!conditionalNextPageId) continue
        if (conditionalNextPageId === CONDITIONAL_ROUTE_SUBMIT) {
          nextPageId = null
          break
        }
        const conditionalNextPageIndex = pageIndexById.get(conditionalNextPageId) ?? -1
        if (conditionalNextPageIndex > currentPageIndex) {
          nextPageId = conditionalNextPageId
          break
        }
      }

      currentPageId = nextPageId
    }

    return activeSteps
  }

  const stepsById = new Map(branching.steps.map((step) => [step.id, step]))
  const fieldsByName = new Map(form.fields.map((field) => [field.name, field]))
  const participantType = formData[branching.participantTypeFieldName] ?? ''

  const activeStepIds = ['participant-type']
  if (sameChoice(participantType, branching.internalValue) && stepsById.has('internal-identity')) {
    activeStepIds.push('internal-identity')
  }
  if (stepsById.has('shared-attendance')) {
    activeStepIds.push('shared-attendance')
  }

  return activeStepIds.flatMap((stepId) => {
    const step = stepsById.get(stepId)
    if (!step) return []
    const fields = step.fieldNames
      .map((fieldName) => fieldsByName.get(fieldName))
      .filter((field): field is FormField => Boolean(field))
    if (fields.length === 0) return []
    return [{ ...step, fields }]
  })
}

export function validateAttendanceFields(
  fieldsToValidate: FormField[],
  formData: Record<string, string>,
  form: PublicFormDefinition,
): Record<string, string> {
  const nextErrors: Record<string, string> = {}

  for (const field of fieldsToValidate) {
    if (field.type === 'file') {
      const fileVal = (formData[field.name] ?? '').trim()
      if (field.required && !fileVal) {
        nextErrors[field.name] = `${getDisplayLabel(field, formData, form)} wajib diunggah`
      }
      continue
    }

    if (field.type === 'checkbox') {
      const isChecked = formData[field.name] === 'true' || formData[field.name] === '1' || formData[field.name] === 'Setuju'
      if (field.required && !isChecked) {
        nextErrors[field.name] = 'Pernyataan ini wajib disetujui untuk melanjutkan'
      }
      continue
    }

    const rawValue = (formData[field.name] ?? '').trim()
    if (field.required && !rawValue) {
      nextErrors[field.name] = `${getDisplayLabel(field, formData, form)} wajib diisi`
      continue
    }

    if (!rawValue) continue

    if (field.type === 'text') {
      if (isNipNrpField(field)) {
        const nipError = validateNipNrp(rawValue)
        if (nipError) { nextErrors[field.name] = nipError; continue }
      }
      if (isEmailField(field)) {
        const emailError = validateEmail(rawValue)
        if (emailError) { nextErrors[field.name] = emailError; continue }
      }
      if (isPhoneField(field)) {
        const phoneError = validatePhoneNumber(rawValue)
        if (phoneError) { nextErrors[field.name] = phoneError; continue }
      }
      if (isNameField(field)) {
        const nameError = validateName(rawValue)
        if (nameError) { nextErrors[field.name] = nameError; continue }
      }
    }

    if (field.type === 'signature') {
      const sigError = validateSignatureValue(rawValue)
      if (sigError) {
        nextErrors[field.name] = sigError
      }
    }
  }

  return nextErrors
}

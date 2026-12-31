import type { JsonValue } from '@prisma/client/runtime/client'
import {
  CONDITIONAL_ROUTE_SUBMIT,
  createConditionalRouteKey,
  normalizePassingPercentage,
  sameChoice,
} from '@/lib/form-settings'
import {
  FormSubmissionError,
  type AdminFormSubmissionItem,
  type FormField,
  type PublicFormDefinition,
} from '@/lib/form-types'
import {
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
} from '@/lib/form-validation'

export const MAX_TEXT_LENGTH = 500
export const MAX_SIGNATURE_LENGTH = 500000
export const FILE_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface QuizFieldLike {
  id: string
  label: string
  order: number
}

interface QuizOptionLike {
  fieldId: string
  label: string
  value: string
  isCorrect: boolean
  points: number
}

export interface QuizRowsLike {
  fields: QuizFieldLike[]
  options: QuizOptionLike[]
}

function getStringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function getVisibleFieldNames(form: PublicFormDefinition, payload: Record<string, unknown>) {
  const pages = form.settings.pages
  const conditionalRoutes = form.settings.conditionalRoutes ?? []

  let visible: Set<string>

  if (pages && pages.length > 0) {
    const fieldsById = new Map(form.fields.map((field) => [field.id, field]))
    const pageIndexById = new Map(pages.map((page, index) => [page.id, index]))
    const nextPageIdByRouteKey = new Map(
      conditionalRoutes.map((route) => [
        createConditionalRouteKey(route.fieldId, route.optionLabel),
        route.nextPageId,
      ]),
    )

    visible = new Set<string>()
    const visitedPageIds = new Set<string>()
    let currentPageId: string | null = pages[0]?.id ?? null

    while (currentPageId !== null) {
      if (visitedPageIds.has(currentPageId)) {
        break
      }

      visitedPageIds.add(currentPageId)

      const currentPageIndex = pageIndexById.get(currentPageId)
      if (currentPageIndex === undefined) {
        break
      }

      const page = pages[currentPageIndex]
      const fields = page.fieldIds
        .map((fieldId) => fieldsById.get(fieldId))
        .filter((field): field is FormField => Boolean(field))

      for (const field of fields) {
        visible.add(field.name)
      }

      let nextPageId: string | null = pages[currentPageIndex + 1]?.id ?? null

      for (const field of fields) {
        if (field.type !== 'radio' && field.type !== 'select') {
          continue
        }

        const selectedValue = getStringValue(payload[field.name])
        if (!selectedValue) {
          continue
        }

        const conditionalNextPageId = nextPageIdByRouteKey.get(
          createConditionalRouteKey(field.id, selectedValue),
        )

        if (!conditionalNextPageId) {
          continue
        }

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
  } else {
    visible = new Set(form.fields.map((field) => field.name))
  }

  const branching = form.settings.branching
  if (branching) {
    const participantType = getStringValue(payload[branching.participantTypeFieldName])
    if (sameChoice(participantType, branching.externalValue)) {
      for (const fieldName of branching.internalOnlyFieldNames) {
        visible.delete(fieldName)
      }
    }
  }

  return visible
}

export function buildSubmissionPath(form: PublicFormDefinition, values: Record<string, string>) {
  const pages = form.settings.pages
  const conditionalRoutes = form.settings.conditionalRoutes ?? []

  if (pages && pages.length > 0) {
    const fieldsById = new Map(form.fields.map((field) => [field.id, field]))
    const pageIndexById = new Map(pages.map((page, index) => [page.id, index]))
    const nextPageIdByRouteKey = new Map(
      conditionalRoutes.map((route) => [
        createConditionalRouteKey(route.fieldId, route.optionLabel),
        route.nextPageId,
      ]),
    )

    const completedStepIds: string[] = []
    const visitedPageIds = new Set<string>()
    let currentPageId: string | null = pages[0]?.id ?? null

    while (currentPageId !== null) {
      if (visitedPageIds.has(currentPageId)) {
        break
      }

      visitedPageIds.add(currentPageId)
      completedStepIds.push(currentPageId)

      const currentPageIndex = pageIndexById.get(currentPageId)
      if (currentPageIndex === undefined) {
        break
      }

      const page = pages[currentPageIndex]
      const fields = page.fieldIds
        .map((fieldId) => fieldsById.get(fieldId))
        .filter((field): field is FormField => Boolean(field))

      let nextPageId: string | null = pages[currentPageIndex + 1]?.id ?? null

      for (const field of fields) {
        if (field.type !== 'radio' && field.type !== 'select') {
          continue
        }

        const selectedValue = values[field.name] ?? ''
        if (!selectedValue) {
          continue
        }

        const conditionalNextPageId = nextPageIdByRouteKey.get(
          createConditionalRouteKey(field.id, selectedValue),
        )

        if (!conditionalNextPageId) {
          continue
        }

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

    return {
      workflow: 'standard-multistep',
      completedStepIds,
    }
  }

  const branching = form.settings.branching

  if (!branching) {
    return null
  }

  const participantType = values[branching.participantTypeFieldName] ?? ''
  if (!participantType) {
    return null
  }

  const completedStepIds = ['participant-type']

  if (sameChoice(participantType, branching.internalValue)) {
    completedStepIds.push('internal-identity')
  }

  if (branching.steps.some((step) => step.id === 'shared-attendance')) {
    completedStepIds.push('shared-attendance')
  }

  return {
    workflow: 'attendance-webinar',
    participantType: sameChoice(participantType, branching.internalValue) ? 'internal' : 'external',
    completedStepIds,
  }
}

export function evaluateQuizSubmission(
  form: PublicFormDefinition,
  rows: QuizRowsLike,
  values: Record<string, string>,
  resolveFieldName: (field: QuizFieldLike) => string,
) {
  const optionsByField = rows.options.reduce<Record<string, QuizOptionLike[]>>((acc, option) => {
    acc[option.fieldId] ??= []
    acc[option.fieldId].push(option)
    return acc
  }, {})

  let totalQuestions = 0
  let correctAnswers = 0
  let score = 0
  let maxScore = 0

  for (const field of rows.fields) {
    const options = optionsByField[field.id] ?? []
    const correctOptions = options.filter((option) => option.isCorrect)

    if (correctOptions.length === 0) {
      continue
    }

    totalQuestions += 1

    const bestPoints = Math.max(
      ...correctOptions.map((option) => (option.points > 0 ? option.points : 1)),
      1,
    )
    maxScore += bestPoints

    const selectedValue = values[resolveFieldName(field)] ?? ''
    const matchedOption = correctOptions.find((option) => sameChoice(option.value || option.label, selectedValue))

    if (matchedOption) {
      correctAnswers += 1
      score += matchedOption.points > 0 ? matchedOption.points : 1
    }
  }

  if (totalQuestions === 0) {
    return null
  }

  const passingPercentage = normalizePassingPercentage(form.settings.quiz?.passingPercentage)
  const passingScore = Math.max(1, Math.ceil((maxScore * passingPercentage) / 100))

  return {
    score,
    maxScore,
    correctAnswers,
    totalQuestions,
    passingPercentage,
    passingScore,
    passed: score >= passingScore,
  }
}

export function buildSubmissionMeta(
  form: PublicFormDefinition,
  rows: QuizRowsLike,
  values: Record<string, string>,
  resolveFieldName: (field: QuizFieldLike) => string,
) {
  const path = buildSubmissionPath(form, values) ?? {}
  const quiz = evaluateQuizSubmission(form, rows, values, resolveFieldName)

  return {
    ...path,
    quiz,
  }
}

export function readSubmissionMeta(pathJson: JsonValue | null): AdminFormSubmissionItem['meta'] {
  if (!pathJson || typeof pathJson !== 'object' || Array.isArray(pathJson)) {
    return {
      participantType: null,
      quiz: null,
    }
  }

  const record = pathJson as Record<string, unknown>
  const participantType = record.participantType
  const rawQuiz = record.quiz

  const normalizedParticipantType =
    participantType === 'internal' || participantType === 'external' ? participantType : null

  if (!rawQuiz || typeof rawQuiz !== 'object' || Array.isArray(rawQuiz)) {
    return {
      participantType: normalizedParticipantType,
      quiz: null,
    }
  }

  const quiz = rawQuiz as Record<string, unknown>

  return {
    participantType: normalizedParticipantType,
    quiz: {
      score: typeof quiz.score === 'number' ? quiz.score : 0,
      maxScore: typeof quiz.maxScore === 'number' ? quiz.maxScore : 0,
      correctAnswers: typeof quiz.correctAnswers === 'number' ? quiz.correctAnswers : 0,
      totalQuestions: typeof quiz.totalQuestions === 'number' ? quiz.totalQuestions : 0,
      passingScore: typeof quiz.passingScore === 'number' ? quiz.passingScore : 0,
      passed: quiz.passed === true,
    },
  }
}

export function validateFormSubmission(form: PublicFormDefinition, payload: Record<string, unknown>) {
  const values: Record<string, string> = {}
  const visibleFieldNames = getVisibleFieldNames(form, payload)

  for (const field of form.fields) {
    const value = getStringValue(payload[field.name])
    const isVisible = visibleFieldNames.has(field.name)

    if (!isVisible) {
      values[field.name] = ''
      continue
    }

    if (field.type === 'checkbox') {
      const rawVal = payload[field.name]
      const isConsent = rawVal === true || rawVal === 'true' || rawVal === '1' || rawVal === 'Setuju' || rawVal === 'Ya'
      if (field.required && !isConsent) {
        throw new FormSubmissionError(`"${field.label}" wajib disetujui`, 400)
      }
      values[field.name] = isConsent ? 'true' : ''
      continue
    }

    if (field.type === 'file') {
      if (field.required && !value) {
        throw new FormSubmissionError(`Field "${field.label}" wajib diunggah`, 400)
      }
      if (value && !FILE_UUID_PATTERN.test(value)) {
        throw new FormSubmissionError(`ID berkas pada "${field.label}" tidak valid`, 400)
      }
      values[field.name] = value
      continue
    }

    if (field.required && !value) {
      throw new FormSubmissionError(`Field "${field.label}" wajib diisi`, 400)
    }

    if (!value) {
      values[field.name] = ''
      continue
    }

    if (field.type === 'radio' || field.type === 'select' || field.type === 'likert') {
      if (!field.options.includes(value)) {
        throw new FormSubmissionError(`Pilihan untuk "${field.label}" tidak valid`, 400)
      }
      values[field.name] = value
      continue
    }

    if (field.type === 'yes_no') {
      if (value !== 'Ya' && value !== 'Tidak') {
        throw new FormSubmissionError(`Pilihan untuk "${field.label}" harus Ya atau Tidak`, 400)
      }
      values[field.name] = value
      continue
    }

    if (field.type === 'signature') {
      if (value.startsWith('data:image/png;base64,') && value.length > MAX_SIGNATURE_LENGTH) {
        throw new FormSubmissionError('Ukuran tanda tangan terlalu besar', 400)
      }
      const sigError = validateSignatureValue(value)
      if (sigError) {
        throw new FormSubmissionError(sigError, 400)
      }
      values[field.name] = value.trim()
      continue
    }

    if (field.type === 'text' || field.type === 'textarea') {
      const maxLength = field.maxLength ?? MAX_TEXT_LENGTH
      if (value.length > maxLength) {
        throw new FormSubmissionError(`Field "${field.label}" melebihi batas panjang`, 400)
      }

      if (field.type === 'text') {
        if (isNipNrpField(field)) {
          const nipError = validateNipNrp(value)
          if (nipError) {
            throw new FormSubmissionError(nipError, 400)
          }
          values[field.name] = sanitizeNipNrp(value)
          continue
        }

        if (isEmailField(field)) {
          const emailError = validateEmail(value)
          if (emailError) {
            throw new FormSubmissionError(emailError, 400)
          }
          values[field.name] = sanitizeEmail(value)
          continue
        }

        if (isPhoneField(field)) {
          const phoneError = validatePhoneNumber(value)
          if (phoneError) {
            throw new FormSubmissionError(phoneError, 400)
          }
          values[field.name] = sanitizePhoneNumber(value)
          continue
        }

        if (isNameField(field)) {
          const nameError = validateName(value)
          if (nameError) {
            throw new FormSubmissionError(nameError, 400)
          }
          values[field.name] = sanitizeName(value)
          continue
        }
      }

      values[field.name] = value
      continue
    }
  }

  return values
}

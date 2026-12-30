'use client'

import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import SignaturePad from './SignaturePad'
import SearchableSelect from './SearchableSelect'
import type { PublicFormDefinition, FormField, FormStepDefinition } from '@/lib/forms'
import {
  getFilePresetLabel,
  getFileConstraintText,
} from '@/lib/admin-form-preview'
import {
  filterNipInput,
  validateNipNrp,
  isNipNrpField,
  isEmailField,
  validateEmail,
  isPhoneField,
  validatePhoneNumber,
  isNameField,
  validateName,
  validateSignatureValue,
} from '@/lib/form-validation'

interface AttendanceFormProps {
  form: PublicFormDefinition
}

function createInitialValues(fields: FormField[]) {
  return fields.reduce<Record<string, string>>((acc, field) => {
    acc[field.name] = ''
    return acc
  }, {})
}

interface RenderStep extends FormStepDefinition {
  fields: FormField[]
}

function sameChoice(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase()
}

function createConditionalRouteKey(fieldId: string, optionLabel: string) {
  return `${fieldId}::${optionLabel.trim().toLowerCase()}`
}

const CONDITIONAL_ROUTE_SUBMIT = '__SUBMIT__'

function isQuizField(field: FormField) {
  return 'isQuizQuestion' in field && field.isQuizQuestion === true
}

function parseLikertOption(option: string) {
  const match = option.match(/^(\d+)\s*-\s*(.+)$/)

  if (!match) {
    return {
      score: null,
      label: option,
    }
  }

  return {
    score: match[1],
    label: match[2],
  }
}

function getDisplayLabel(
  field: FormField,
  formData: Record<string, string>,
  form: PublicFormDefinition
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

function getParticipantTypeHint(field: FormField, option: string): string | null {
  const normalizedName = field.name.trim().toLowerCase()
  const normalizedLabel = field.label.trim().toLowerCase()
  const isParticipantTypeField = normalizedName === 'participanttype'
    || normalizedLabel.includes('tipe peserta')

  if (!isParticipantTypeField) {
    return null
  }

  if (sameChoice(option, 'Internal')) {
    return 'Pegawai / peserta internal instansi'
  }

  if (sameChoice(option, 'Eksternal')) {
    return 'Tamu, penguji, atau instansi lain'
  }

  return null
}

function buildSteps(form: PublicFormDefinition, formData: Record<string, string>): RenderStep[] {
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
      ])
    )

    const activeSteps: RenderStep[] = []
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

      if (fields.length > 0) {
        activeSteps.push({
          id: page.id,
          fieldNames: fields.map((field) => field.name),
          fields,
        })
      }

      let nextPageId: string | null = pages[currentPageIndex + 1]?.id ?? null

      for (const field of fields) {
        if (field.type !== 'radio' && field.type !== 'select') {
          continue
        }

        const selectedValue = formData[field.name] ?? ''
        if (!selectedValue) {
          continue
        }

        const conditionalNextPageId = nextPageIdByRouteKey.get(
          createConditionalRouteKey(field.id, selectedValue)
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

    if (!step) {
      return []
    }

    const fields = step.fieldNames
      .map((fieldName) => fieldsByName.get(fieldName))
      .filter((field): field is FormField => Boolean(field))

    if (fields.length === 0) {
      return []
    }

    return [{ ...step, fields }]
  })
}

export default function AttendanceForm({ form }: AttendanceFormProps) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement | null>(null)
  const initialValues = useMemo(() => createInitialValues(form.fields), [form.fields])
  const [formData, setFormData] = useState<Record<string, string>>(initialValues)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [currentStepIndex, setCurrentStepIndex] = useState(0)
  const [showScrollTop, setShowScrollTop] = useState(false)
  const [copiedFields, setCopiedFields] = useState<Record<string, boolean>>({})
  const [uploadedFiles, setUploadedFiles] = useState<Record<string, { fileId: string; filename: string; size: number; mime: string }>>({})
  const [uploadingFieldId, setUploadingFieldId] = useState<string | null>(null)
  const [isDraggingFieldId, setIsDraggingFieldId] = useState<string | null>(null)
  const steps = useMemo(() => buildSteps(form, formData), [form, formData])
  const currentStep = steps[currentStepIndex] ?? steps[0]
  const isMultiStep = steps.length > 1
  const isLastStep = currentStepIndex >= steps.length - 1
  const hasUnresolvedBranch = useMemo(() => {
    if (!isMultiStep || !currentStep) {
      return false
    }

    const branching = form.settings.branching
    if (branching) {
      const hasOptionalInternalStep = branching.steps.some((step) => step.id === 'internal-identity')
      if (!hasOptionalInternalStep) {
        return false
      }

      const branchFieldName = branching.participantTypeFieldName
      const isBranchFieldOnCurrentStep = currentStep.fields.some(
        (field) => field.name === branchFieldName
      )
      const isBranchFieldAnswered = Boolean((formData[branchFieldName] ?? '').trim())
      return isBranchFieldOnCurrentStep && !isBranchFieldAnswered
    }

    const conditionalRoutes = form.settings.conditionalRoutes ?? []
    if (conditionalRoutes.length === 0) {
      return false
    }

    const routedFieldIds = new Set(conditionalRoutes.map((route) => route.fieldId))
    return currentStep.fields.some(
      (field) => routedFieldIds.has(field.id) && !(formData[field.name] ?? '').trim()
    )
  }, [currentStep, form.settings.branching, form.settings.conditionalRoutes, formData, isMultiStep])
  const progressPercentage = hasUnresolvedBranch
    ? 33
    : isMultiStep
      ? ((currentStepIndex + 1) / steps.length) * 100
      : 100
  const firstCurrentStepFieldName = currentStep?.fields[0]?.name
  const visibleQuizQuestionNumbers = useMemo(() => {
    const entries = steps
      .flatMap((step) => step.fields)
      .filter(isQuizField)
      .map((field, index) => [field.id, index + 1] as const)

    return new Map(entries)
  }, [steps])

  const scrollToFormTop = () => {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const getFocusableFieldElement = useCallback((fieldName: string) => {
    const escapedName = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(fieldName)
      : fieldName

    return document.getElementById(`${fieldName}-group`)
      ?? document.getElementById(fieldName)
      ?? document.getElementById(`${fieldName}-typed-signature`)
      ?? document.querySelector(`[name="${escapedName}"]`)
  }, [])

  const scrollToField = (fieldName: string) => {
    const target = getFocusableFieldElement(fieldName)

    if (!(target instanceof HTMLElement)) {
      return
    }

    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    target.focus({ preventScroll: true })
  }

  const focusStepField = useCallback((fieldName: string | undefined, shouldScroll: boolean) => {
    if (!fieldName) {
      return
    }

    const target = getFocusableFieldElement(fieldName)

    if (!(target instanceof HTMLElement)) {
      return
    }

    if (shouldScroll) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }

    target.focus({ preventScroll: true })
  }, [getFocusableFieldElement])

  useEffect(() => {
    setFormData(initialValues)
    setFieldErrors({})
    setCurrentStepIndex(0)
  }, [initialValues])

  useEffect(() => {
    setCurrentStepIndex((current) => Math.min(current, Math.max(steps.length - 1, 0)))
  }, [steps.length])

  useEffect(() => {
    if (currentStepIndex === 0) {
      return
    }

    const timeout = window.setTimeout(() => {
      focusStepField(firstCurrentStepFieldName, true)
    }, 0)

    return () => window.clearTimeout(timeout)
  }, [firstCurrentStepFieldName, currentStepIndex, focusStepField])

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 640)
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })

    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const clearFieldError = (name: string) => {
    if (!fieldErrors[name]) {
      return
    }

    const nextErrors = { ...fieldErrors }
    delete nextErrors[name]
    setFieldErrors(nextErrors)

    const activeFields = currentStep?.fields ?? form.fields
    const hasRemainingStepError = activeFields.some((field) => Boolean(nextErrors[field.name]))
    if (!hasRemainingStepError) {
      setError(null)
    }
  }

  const handleFileUpload = async (field: FormField, file: File) => {
    setUploadingFieldId(field.id)
    clearFieldError(field.name)

    try {
      const fd = new FormData()
      fd.append('slug', form.slug)
      fd.append('fieldId', field.id)
      fd.append('file', file)

      const res = await fetch('/api/public/files/upload', {
        method: 'POST',
        body: fd,
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengunggah berkas')
      }

      setUploadedFiles((prev) => ({
        ...prev,
        [field.name]: {
          fileId: data.fileId,
          filename: data.originalFilename,
          size: data.size,
          mime: data.mime,
        },
      }))
      setFormData((prev) => ({
        ...prev,
        [field.name]: data.fileId,
      }))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah berkas'
      setFieldErrors((prev) => ({ ...prev, [field.name]: msg }))
      setUploadedFiles((prev) => {
        const next = { ...prev }
        delete next[field.name]
        return next
      })
      setFormData((prev) => ({
        ...prev,
        [field.name]: '',
      }))
    } finally {
      setUploadingFieldId(null)
    }
  }

  const handleFileRemove = (fieldName: string) => {
    setUploadedFiles((prev) => {
      const next = { ...prev }
      delete next[fieldName]
      return next
    })
    setFormData((prev) => ({
      ...prev,
      [fieldName]: '',
    }))
  }

  const validateFields = (fieldsToValidate: FormField[]) => {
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

      if (rawValue) {
        if (field.type === 'text') {
          if (isNipNrpField(field)) {
            const nipError = validateNipNrp(rawValue)
            if (nipError) {
              nextErrors[field.name] = nipError
              continue
            }
          }

          if (isEmailField(field)) {
            const emailError = validateEmail(rawValue)
            if (emailError) {
              nextErrors[field.name] = emailError
              continue
            }
          }

          if (isPhoneField(field)) {
            const phoneError = validatePhoneNumber(rawValue)
            if (phoneError) {
              nextErrors[field.name] = phoneError
              continue
            }
          }

          if (isNameField(field)) {
            const nameError = validateName(rawValue)
            if (nameError) {
              nextErrors[field.name] = nameError
              continue
            }
          }
        }

        if (field.type === 'signature') {
          const sigError = validateSignatureValue(rawValue)
          if (sigError) {
            nextErrors[field.name] = sigError
            continue
          }
        }
      }
    }

    return nextErrors
  }

  const handleCopyToggle = (targetField: FormField, sourceField: FormField, checked: boolean) => {
    setCopiedFields((prev) => ({
      ...prev,
      [targetField.name]: checked,
    }))

    if (checked) {
      const sourceVal = formData[sourceField.name] ?? ''
      setFormData((prev) => {
        const next = { ...prev, [targetField.name]: sourceVal }
        for (const f of form.fields) {
          if (copiedFields[f.name] && f.copyFromFieldId === targetField.id) {
            next[f.name] = sourceVal
          }
        }
        return next
      })
      clearFieldError(targetField.name)
    }
  }

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target
    let nextValue = value
    const targetField = form.fields.find((f) => f.name === name)
    if (name === 'nipNrp' || (targetField?.type === 'text' && isNipNrpField(targetField))) {
      nextValue = filterNipInput(value)
    } else if (targetField?.type === 'text' && isPhoneField(targetField)) {
      nextValue = value.replace(/[^\d+]/g, '')
    }

    setFormData((prev) => {
      const next = { ...prev, [name]: nextValue }
      if (targetField) {
        for (const field of form.fields) {
          if (copiedFields[field.name] && field.copyFromFieldId === targetField.id) {
            next[field.name] = nextValue
          }
        }
      }
      return next
    })
    clearFieldError(name)
  }

  const handleSignatureChange = (name: string, value: string | null) => {
    setFormData((prev) => ({ ...prev, [name]: value ?? '' }))
    clearFieldError(name)
  }

  const handleCheckboxChange = (name: string, checked: boolean) => {
    setFormData((prev) => ({ ...prev, [name]: checked ? 'true' : '' }))
    clearFieldError(name)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const allVisibleFields = steps.flatMap((step) => step.fields)
    const nextErrors = validateFields(allVisibleFields)

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      setError('Periksa kembali data yang belum sesuai.')
      const firstInvalidField = allVisibleFields.find((field) => nextErrors[field.name])
      if (firstInvalidField) {
        scrollToField(firstInvalidField.name)
      }
      return
    }

    setIsSubmitting(true)

    try {
      const res = await fetch(`/api/public/forms/${form.slug}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Terjadi kesalahan')
        return
      }

      router.push(
        `/success?slug=${encodeURIComponent(form.slug)}&submissionId=${encodeURIComponent(data.id)}`
      )
    } catch {
      setError('Gagal mengirim data. Periksa koneksi internet Anda.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleNextStep = () => {
    if (!currentStep) {
      return
    }

    setError(null)
    const nextErrors = validateFields(currentStep.fields)

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors((current) => ({ ...current, ...nextErrors }))
      setError('Periksa kembali data pada langkah ini.')
      const firstInvalidField = currentStep.fields.find((field) => nextErrors[field.name])
      if (firstInvalidField) {
        scrollToField(firstInvalidField.name)
      }
      return
    }

    setCurrentStepIndex((current) => Math.min(current + 1, steps.length - 1))
  }

  const handlePreviousStep = () => {
    setError(null)
    setCurrentStepIndex((current) => Math.max(current - 1, 0))
    scrollToFormTop()
  }

  const handleFormKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    const nativeEvent = event.nativeEvent as { isComposing?: boolean }

    if (isSubmitting || event.defaultPrevented || nativeEvent.isComposing) {
      return
    }

    const target = event.target as HTMLElement | null
    const tagName = target?.tagName.toLowerCase() ?? ''
    const targetRole = target?.getAttribute('role') ?? ''
    const isTextarea = tagName === 'textarea'
    const isButtonLike = tagName === 'button' || tagName === 'summary'
    const isAnchor = tagName === 'a'
    const isNativeSelect = tagName === 'select'
    const isMenuLike = targetRole === 'button' || targetRole === 'menuitem'

    if (event.key === 'Escape' && error) {
      event.preventDefault()
      setError(null)
      return
    }

    if (event.key !== 'Enter' || isTextarea || isButtonLike || isAnchor || isMenuLike || isNativeSelect) {
      return
    }

    if (event.shiftKey) {
      if (!isMultiStep || currentStepIndex === 0) {
        return
      }

      event.preventDefault()
      handlePreviousStep()
      return
    }

    event.preventDefault()

    if (isMultiStep && !isLastStep) {
      handleNextStep()
      return
    }

    formRef.current?.requestSubmit()
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      onKeyDown={handleFormKeyDown}
      className="attendance-form"
      noValidate
    >
      {isMultiStep && currentStep && (
        <div className="form-step-shell">
          <div
            className="form-step-progress"
            aria-label={hasUnresolvedBranch
              ? `Langkah ${currentStepIndex + 1} (jumlah langkah menyesuaikan pilihan)`
              : `Langkah ${currentStepIndex + 1} dari ${steps.length}`}
          >
            <span className="form-step-badge">
              {hasUnresolvedBranch
                ? `Langkah ${String(currentStepIndex + 1).padStart(2, '0')}`
                : `Langkah ${String(currentStepIndex + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}`}
            </span>
            <div className="form-step-bar" aria-hidden="true">
              <span
                className="form-step-bar-fill"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
          </div>
          {hasUnresolvedBranch && (
            <span className="form-step-branch-note">
              Langkah berikutnya menyesuaikan pilihan Anda
            </span>
          )}
        </div>
      )}

      {error && (
        <div className="form-error" role="alert" aria-live="assertive">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
          {error}
        </div>
      )}

      <div key={currentStep?.id ?? currentStepIndex} className="ui-animate-slide-up">
        {(currentStep?.fields ?? form.fields).map((field, fieldIndex) => {
        const errorId = `${field.name}-error`
        const hintId = `${field.name}-hint`
        const describedBy = fieldErrors[field.name] ? errorId : undefined
        const label = getDisplayLabel(field, formData, form)
        const isQuizQuestion = isQuizField(field)
        const questionNumber = visibleQuizQuestionNumbers.get(field.id) ?? fieldIndex + 1
        const questionLabel = `Soal ${questionNumber}`

        if (field.type === 'radio' || field.type === 'likert') {
          return (
            <fieldset
              key={field.id}
              id={`${field.name}-group`}
              tabIndex={-1}
              className={`form-group form-fieldset ${field.type === 'likert' ? 'likert-fieldset' : ''} ${isQuizQuestion ? 'quiz-question-card' : ''}`}
            >
              <legend className={`form-label ${isQuizQuestion ? 'quiz-question-legend' : ''}`}>
                {isQuizQuestion && <span className="quiz-question-badge">{questionLabel}</span>}
                <span>
                  {label}
                  {field.required ? ' *' : ''}
                </span>
              </legend>
              {field.type === 'likert' && (
                <>
                  <p className="field-help">Pilih satu jawaban pada skala Likert 1-{field.options.length}.</p>
                  <div
                    className="likert-scale-meta"
                    aria-hidden="true"
                    style={{
                      gridTemplateColumns: `repeat(${field.options.length}, minmax(0, 1fr))`,
                      gap: '10px',
                    }}
                  >
                    <span style={{ textAlign: 'left' }}>Tidak setuju</span>
                    {Array.from({ length: field.options.length - 2 }).map((_, i) => {
                      const isMiddle = field.options.length % 2 !== 0 && i === Math.floor((field.options.length - 2) / 2)
                      return (
                        <span key={i} style={{ textAlign: 'center' }}>
                          {isMiddle ? 'Netral' : ''}
                        </span>
                      )
                    })}
                    <span style={{ textAlign: 'right' }}>Sangat setuju</span>
                  </div>
                </>
              )}
              {isQuizQuestion && field.type !== 'likert' && (
                <p className="field-help">Pilih satu jawaban yang menurut Anda paling tepat.</p>
              )}
              {!isQuizQuestion && field.type !== 'likert' && (
                <p className="field-help">Pilih salah satu opsi yang sesuai.</p>
              )}
              <div
                className={field.type === 'likert'
                  ? 'radio-group likert-group'
                  : isQuizQuestion
                    ? 'radio-group quiz-choice-group'
                    : 'radio-group'}
                style={
                  field.type === 'likert'
                    ? ({ '--likert-cols': field.options.length } as React.CSSProperties)
                    : (!isQuizQuestion && field.options.length <= 4)
                      ? ({
                          '--radio-cols': field.options.length,
                          '--radio-min-width': '0px',
                        } as React.CSSProperties)
                      : undefined
                }
                aria-describedby={describedBy}
                aria-invalid={fieldErrors[field.name] ? 'true' : 'false'}
              >
                {field.options.map((option: string) => {
                  const parsedOption = field.type === 'likert' ? parseLikertOption(option) : null
                  const optionHint = field.type === 'radio' ? getParticipantTypeHint(field, option) : null

                  return (
                  <label
                    key={option}
                    className={field.type === 'likert'
                      ? 'radio-label likert-option'
                      : isQuizQuestion
                        ? 'radio-label quiz-choice-label'
                        : 'radio-label'}
                  >
                    <input
                      type="radio"
                      name={field.name}
                      value={option}
                      checked={formData[field.name] === option}
                      onChange={handleChange}
                      required={field.required}
                      className="radio-input"
                      aria-describedby={describedBy}
                    />
                    {field.type === 'likert' ? (
                      <span className="likert-option-body">
                        <span className="likert-score">{parsedOption?.score ?? ''}</span>
                        <span className="likert-text">{parsedOption?.label ?? option}</span>
                      </span>
                    ) : (
                      <>
                        <span className="radio-custom" />
                        <span className="radio-text">
                          {option}
                          {optionHint && (
                            <>
                              {' '}
                              <span className="radio-option-hint">{optionHint}</span>
                            </>
                          )}
                        </span>
                      </>
                    )}
                  </label>
                )})}
              </div>
              {fieldErrors[field.name] && (
                <p id={errorId} className="field-error">
                  {fieldErrors[field.name]}
                </p>
              )}
            </fieldset>
          )
        }

        if (field.type === 'signature') {
          return (
            <div key={field.id} className="form-group">
              <label className="form-label" htmlFor={`${field.name}-typed-signature`}>
                {label}
                {field.required ? ' *' : ''}
              </label>
              <SignaturePad
                inputId={`${field.name}-typed-signature`}
                onSignatureChange={(value) => handleSignatureChange(field.name, value)}
                ariaDescribedBy={describedBy ? `${hintId} ${describedBy}` : hintId}
              />
              {fieldErrors[field.name] ? (
                <p id={errorId} className="field-error">
                  {fieldErrors[field.name]}
                </p>
              ) : (
                <p id={hintId} className="field-help">
                  Gambar tanda tangan langsung, atau ketik nama lalu gunakan tanda tangan teks.
                </p>
              )}
            </div>
          )
        }

        if (field.type === 'select') {
          return (
            <div key={field.id} className={`form-group ${isQuizQuestion ? 'quiz-question-card' : ''}`}>
              {isQuizQuestion && <span className="quiz-question-badge">{questionLabel}</span>}
              <label className="form-label" htmlFor={field.name}>
                {label}
                {field.required ? ' *' : ''}
              </label>
              {isQuizQuestion ? (
                <p className="field-help">Pilih satu jawaban yang menurut Anda paling tepat.</p>
              ) : (
                <p className="field-help">Pilih salah satu opsi yang sesuai.</p>
              )}
              <SearchableSelect
                id={field.name}
                name={field.name}
                value={formData[field.name] ?? ''}
                onChange={(val) => {
                  setFormData((prev) => ({ ...prev, [field.name]: val }))
                  clearFieldError(field.name)
                }}
                options={field.options}
                required={field.required}
                className="form-select"
                ariaInvalid={fieldErrors[field.name] ? 'true' : 'false'}
                ariaDescribedby={describedBy}
              />
              {fieldErrors[field.name] && (
                <p id={errorId} className="field-error">
                  {fieldErrors[field.name]}
                </p>
              )}
            </div>
          )
        }

        if (field.type === 'textarea') {
          const sourceField = field.copyFromFieldId
            ? form.fields.find((f) => f.id === field.copyFromFieldId)
            : null
          const isCopied = Boolean(sourceField && copiedFields[field.name])

          return (
            <div key={field.id} className="form-group">
              <div className="form-label-with-action">
                <label className="form-label" htmlFor={field.name}>
                  {label}
                  {field.required ? ' *' : ''}
                </label>
                {sourceField && (
                  <label className="form-copy-checkbox-label">
                    <input
                      type="checkbox"
                      checked={isCopied}
                      onChange={(e) => handleCopyToggle(field, sourceField, e.target.checked)}
                      className="form-copy-checkbox"
                    />
                    <span>
                      {field.copyFromLabel?.trim()
                        ? field.copyFromLabel
                        : `Sama dengan ${getDisplayLabel(sourceField, formData, form)}`}
                    </span>
                  </label>
                )}
              </div>
              <textarea
                id={field.name}
                name={field.name}
                value={formData[field.name] ?? ''}
                onChange={handleChange}
                required={field.required}
                readOnly={isCopied}
                rows={field.rows ?? 3}
                maxLength={field.maxLength}
                placeholder={field.placeholder ?? undefined}
                className={`form-textarea ${isCopied ? 'is-copied' : ''}`}
                aria-invalid={fieldErrors[field.name] ? 'true' : 'false'}
                aria-describedby={describedBy}
              />
              {fieldErrors[field.name] && (
                <p id={errorId} className="field-error">
                  {fieldErrors[field.name]}
                </p>
              )}
            </div>
          )
        }

        if (field.type === 'text') {
          const sourceField = field.copyFromFieldId
            ? form.fields.find((f) => f.id === field.copyFromFieldId)
            : null
          const isCopied = Boolean(sourceField && copiedFields[field.name])

          const isNip = isNipNrpField(field)
          const isEmail = isEmailField(field)
          const isPhone = isPhoneField(field)
          const isName = isNameField(field)

          let fieldHint: string | null = null
          let fieldInputMode: 'numeric' | 'email' | 'tel' | undefined = undefined
          let fieldPlaceholder = field.placeholder ?? undefined

          if (isNip) {
            fieldHint = '18 digit angka untuk NIP ASN atau 5–8 digit untuk NRP TNI/Polri (tanpa spasi).'
            fieldInputMode = 'numeric'
            fieldPlaceholder = field.placeholder ?? 'Contoh: 198501012010011001'
          } else if (isEmail) {
            fieldHint = 'Masukkan alamat email aktif (contoh: nama@domain.com).'
            fieldInputMode = 'email'
            fieldPlaceholder = field.placeholder ?? 'nama@instansi.go.id'
          } else if (isPhone) {
            fieldHint = 'Nomor WhatsApp/telepon aktif (10-15 digit angka).'
            fieldInputMode = 'tel'
            fieldPlaceholder = field.placeholder ?? 'Contoh: 081234567890'
          } else if (isName) {
            fieldPlaceholder = field.placeholder ?? 'Nama lengkap sesuai identitas'
          }

          const hasHint = Boolean(fieldHint)
          const textDescribedBy = [
            hasHint ? hintId : null,
            fieldErrors[field.name] ? errorId : null,
          ].filter(Boolean).join(' ') || undefined

          return (
            <div key={field.id} className="form-group">
              <div className="form-label-with-action">
                <label className="form-label" htmlFor={field.name}>
                  {label}
                  {field.required ? ' *' : ''}
                </label>
                {sourceField && (
                  <label className="form-copy-checkbox-label">
                    <input
                      type="checkbox"
                      checked={isCopied}
                      onChange={(e) => handleCopyToggle(field, sourceField, e.target.checked)}
                      className="form-copy-checkbox"
                    />
                    <span>
                      {field.copyFromLabel?.trim()
                        ? field.copyFromLabel
                        : `Sama dengan ${getDisplayLabel(sourceField, formData, form)}`}
                    </span>
                  </label>
                )}
              </div>
              {fieldHint && (
                <p id={hintId} className="field-help">
                  {fieldHint}
                </p>
              )}
              <input
                type={isEmail ? 'email' : 'text'}
                inputMode={fieldInputMode}
                pattern={isNip ? '[0-9]*' : undefined}
                id={field.name}
                name={field.name}
                value={formData[field.name] ?? ''}
                onChange={handleChange}
                required={field.required}
                readOnly={isCopied}
                maxLength={field.maxLength}
                placeholder={fieldPlaceholder}
                className={`form-input ${isCopied ? 'is-copied' : ''}`}
                aria-invalid={fieldErrors[field.name] ? 'true' : 'false'}
                aria-describedby={textDescribedBy}
              />
              {fieldErrors[field.name] && (
                <p id={errorId} className="field-error">
                  {fieldErrors[field.name]}
                </p>
              )}
            </div>
          )
        }

        if (field.type === 'checkbox') {
          const isChecked = formData[field.name] === 'true' || formData[field.name] === '1' || formData[field.name] === 'Setuju'
          const hasError = Boolean(fieldErrors[field.name])

          return (
            <div
              key={field.id}
              className={`form-group checkbox-agreement-group ${hasError ? 'has-error' : ''}`}
            >
              <label
                className={`checkbox-agreement-card ${isChecked ? 'is-checked' : ''} ${hasError ? 'is-invalid' : ''}`}
                htmlFor={field.name}
              >
                <div className="checkbox-agreement-control">
                  <input
                    type="checkbox"
                    id={field.name}
                    name={field.name}
                    checked={isChecked}
                    onChange={(e) => handleCheckboxChange(field.name, e.target.checked)}
                    className="checkbox-agreement-native"
                    aria-describedby={describedBy}
                    aria-invalid={hasError ? 'true' : 'false'}
                  />
                  <div className="checkbox-agreement-box" aria-hidden="true">
                    <svg
                      className="checkbox-agreement-check"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="3.5 8.5 6.5 11.5 12.5 5" />
                    </svg>
                  </div>
                </div>
                <div className="checkbox-agreement-content">
                  <span className="checkbox-agreement-text">
                    {label}
                    {field.required ? ' *' : ''}
                  </span>
                  {field.placeholder && (
                    <span className="checkbox-agreement-subtext">{field.placeholder}</span>
                  )}
                </div>
              </label>
              {fieldErrors[field.name] && (
                <p id={errorId} className="field-error">
                  {fieldErrors[field.name]}
                </p>
              )}
            </div>
          )
        }

        if (field.type === 'file') {
          const presetLabel = getFilePresetLabel(field.allowedPreset)
          const constraintText = getFileConstraintText(field.maxSizeMB, field.maxFiles)
          const uploaded = uploadedFiles[field.name]
          const isUploading = uploadingFieldId === field.id
          const isDragging = isDraggingFieldId === field.id

          return (
            <div key={field.id} className="form-group public-file-dropzone">
              <label className="form-label">
                {label}
                {field.required ? ' *' : ''}
              </label>

              {uploaded ? (
                <div
                  className="public-file-dropzone-box"
                  style={{
                    borderStyle: 'solid',
                    borderColor: 'var(--text-primary, #000)',
                    padding: '16px 20px',
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '14px',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <div className="public-file-dropzone-icon" style={{ margin: 0, flexShrink: 0 }} aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ width: 24, height: 24 }}>
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <line x1="16" y1="13" x2="8" y2="13" />
                        <line x1="16" y1="17" x2="8" y2="17" />
                      </svg>
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {uploaded.filename}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>
                        {(uploaded.size / 1024).toFixed(0)} KB • {uploaded.mime}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleFileRemove(field.name)}
                    className="submit-btn submit-btn-secondary"
                    style={{ padding: '6px 14px', fontSize: '12px', flexShrink: 0, width: 'auto' }}
                  >
                    Hapus
                  </button>
                </div>
              ) : (
                <div
                  className={`public-file-dropzone-box ${isDragging ? 'is-dragging' : ''}`}
                  role="region"
                  aria-label={label}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setIsDraggingFieldId(field.id)
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault()
                    setIsDraggingFieldId(null)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    setIsDraggingFieldId(null)
                    const f = e.dataTransfer.files?.[0]
                    if (f) {
                      handleFileUpload(field, f)
                    }
                  }}
                >
                  <input
                    type="file"
                    id={`file-input-${field.id}`}
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) {
                        handleFileUpload(field, f)
                      }
                      e.target.value = ''
                    }}
                  />
                  <div className="public-file-dropzone-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                  </div>
                  <div className="public-file-dropzone-label">
                    {presetLabel}
                  </div>
                  <div className="public-file-dropzone-constraints">
                    {constraintText}
                  </div>
                  <button
                    type="button"
                    className="public-file-dropzone-btn"
                    disabled={isUploading}
                    onClick={() => {
                      const el = document.getElementById(`file-input-${field.id}`) as HTMLInputElement | null
                      el?.click()
                    }}
                    style={{ pointerEvents: 'auto', cursor: isUploading ? 'not-allowed' : 'pointer' }}
                  >
                    {isUploading ? 'Mengunggah...' : 'Pilih Berkas'}
                  </button>
                  <div className="public-file-dropzone-notice">
                    {isUploading ? 'Sedang mengunggah berkas...' : 'Pengunggahan berkas aktif pada pengisian formulir'}
                  </div>
                </div>
              )}

              {fieldErrors[field.name] && (
                <div className="field-error" style={{ marginTop: '6px' }}>{fieldErrors[field.name]}</div>
              )}
            </div>
          )
        }

        return null
      })}
      </div>

      <div className="form-navigation-shell">
        <div className="form-navigation">
          {isMultiStep && currentStepIndex === 0 && !isLastStep && (
            <span className="form-navigation-hint">Perkiraan ±1 menit</span>
          )}
          {isMultiStep && currentStepIndex > 0 && (
            <span className="form-navigation-hint">
              {isLastStep
                ? 'Langkah terakhir sebelum kirim'
                : hasUnresolvedBranch
                  ? `Langkah ${String(currentStepIndex + 1).padStart(2, '0')}`
                  : `Langkah ${String(currentStepIndex + 1).padStart(2, '0')} dari ${String(steps.length).padStart(2, '0')}`}
            </span>
          )}
          {isMultiStep && currentStepIndex > 0 && (
            <button
              type="button"
              className="submit-btn submit-btn-secondary"
              onClick={handlePreviousStep}
              disabled={isSubmitting}
            >
              Kembali
            </button>
          )}

          {isMultiStep && !isLastStep ? (
            <button
              type="button"
              disabled={isSubmitting}
              className="submit-btn"
              onClick={handleNextStep}
            >
              Lanjut
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting}
              className="submit-btn"
              aria-busy={isSubmitting}
              onClick={() => formRef.current?.requestSubmit()}
            >
              {isSubmitting ? (
                <>
                  <span className="spinner" />
                  Mengirim...
                </>
              ) : (
                form.submitLabel
              )}
            </button>
          )}
        </div>
      </div>

      {showScrollTop && (
        <button
          type="button"
          className="scroll-top-btn"
          onClick={scrollToFormTop}
        >
          Ke Atas
        </button>
      )}
    </form>
  )
}

'use client'

import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import ChoiceField from '@/components/attendance-form/ChoiceField'
import FileDropzoneField from '@/components/attendance-form/FileDropzoneField'
import {
  buildSteps,
  createInitialValues,
  getDisplayLabel,
  isQuizField,
  validateAttendanceFields,
  type UploadedFileInfo,
} from '@/components/attendance-form/form-helpers'
import TextOrTextareaField from '@/components/attendance-form/TextOrTextareaField'
import SearchableSelect from './SearchableSelect'
import SignaturePad from './SignaturePad'
import type { FormField, PublicFormDefinition } from '@/lib/forms'
import { filterNipInput, isNipNrpField, isPhoneField } from '@/lib/form-validation'

interface AttendanceFormProps {
  form: PublicFormDefinition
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
  const [uploadedFiles, setUploadedFiles] = useState<Record<string, UploadedFileInfo>>({})
  const [uploadingFieldId, setUploadingFieldId] = useState<string | null>(null)
  const [isDraggingFieldId, setIsDraggingFieldId] = useState<string | null>(null)

  const steps = useMemo(() => buildSteps(form, formData), [form, formData])
  const currentStep = steps[currentStepIndex] ?? steps[0]
  const isMultiStep = steps.length > 1
  const isLastStep = currentStepIndex >= steps.length - 1

  const hasUnresolvedBranch = useMemo(() => {
    if (!isMultiStep || !currentStep) return false

    const branching = form.settings.branching
    if (branching) {
      if (!branching.steps.some((step) => step.id === 'internal-identity')) return false
      const branchFieldName = branching.participantTypeFieldName
      const isBranchFieldOnCurrentStep = currentStep.fields.some((field) => field.name === branchFieldName)
      return isBranchFieldOnCurrentStep && !(formData[branchFieldName] ?? '').trim()
    }

    const conditionalRoutes = form.settings.conditionalRoutes ?? []
    if (conditionalRoutes.length === 0) return false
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
    if (!(target instanceof HTMLElement)) return
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    target.focus({ preventScroll: true })
  }

  const focusStepField = useCallback((fieldName: string | undefined, shouldScroll: boolean) => {
    if (!fieldName) return
    const target = getFocusableFieldElement(fieldName)
    if (!(target instanceof HTMLElement)) return
    if (shouldScroll) target.scrollIntoView({ behavior: 'smooth', block: 'center' })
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
    if (currentStepIndex === 0) return
    const timeout = window.setTimeout(() => {
      focusStepField(firstCurrentStepFieldName, true)
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [firstCurrentStepFieldName, currentStepIndex, focusStepField])

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 640)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const clearFieldError = (name: string) => {
    if (!fieldErrors[name]) return
    const nextErrors = { ...fieldErrors }
    delete nextErrors[name]
    setFieldErrors(nextErrors)

    const activeFields = currentStep?.fields ?? form.fields
    if (!activeFields.some((field) => Boolean(nextErrors[field.name]))) {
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

      const res = await fetch('/api/public/files/upload', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Gagal mengunggah berkas')

      setUploadedFiles((prev) => ({
        ...prev,
        [field.name]: { fileId: data.fileId, filename: data.originalFilename, size: data.size, mime: data.mime },
      }))
      setFormData((prev) => ({ ...prev, [field.name]: data.fileId }))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah berkas'
      setFieldErrors((prev) => ({ ...prev, [field.name]: msg }))
      setUploadedFiles((prev) => {
        const next = { ...prev }
        delete next[field.name]
        return next
      })
      setFormData((prev) => ({ ...prev, [field.name]: '' }))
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
    setFormData((prev) => ({ ...prev, [fieldName]: '' }))
  }

  const handleCopyToggle = (targetField: FormField, sourceField: FormField, checked: boolean) => {
    setCopiedFields((prev) => ({ ...prev, [targetField.name]: checked }))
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

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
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
    const nextErrors = validateAttendanceFields(allVisibleFields, formData, form)

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      setError('Periksa kembali data yang belum sesuai.')
      const firstInvalidField = allVisibleFields.find((field) => nextErrors[field.name])
      if (firstInvalidField) scrollToField(firstInvalidField.name)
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
      router.push(`/success?slug=${encodeURIComponent(form.slug)}&submissionId=${encodeURIComponent(data.id)}`)
    } catch {
      setError('Gagal mengirim data. Periksa koneksi internet Anda.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleNextStep = () => {
    if (!currentStep) return
    setError(null)
    const nextErrors = validateAttendanceFields(currentStep.fields, formData, form)

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors((current) => ({ ...current, ...nextErrors }))
      setError('Periksa kembali data pada langkah ini.')
      const firstInvalidField = currentStep.fields.find((field) => nextErrors[field.name])
      if (firstInvalidField) scrollToField(firstInvalidField.name)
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
    if (isSubmitting || event.defaultPrevented || nativeEvent.isComposing) return

    const target = event.target as HTMLElement | null
    const tagName = target?.tagName.toLowerCase() ?? ''
    const targetRole = target?.getAttribute('role') ?? ''
    const isIgnored = tagName === 'textarea' || tagName === 'button' || tagName === 'summary'
      || tagName === 'a' || tagName === 'select' || targetRole === 'button' || targetRole === 'menuitem'

    if (event.key === 'Escape' && error) {
      event.preventDefault()
      setError(null)
      return
    }

    if (event.key !== 'Enter' || isIgnored) return

    if (event.shiftKey) {
      if (!isMultiStep || currentStepIndex === 0) return
      event.preventDefault()
      handlePreviousStep()
      return
    }

    event.preventDefault()
    if (isMultiStep && !isLastStep) handleNextStep()
    else formRef.current?.requestSubmit()
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} onKeyDown={handleFormKeyDown} className="attendance-form" noValidate>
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
              <span className="form-step-bar-fill" style={{ width: `${progressPercentage}%` }} />
            </div>
          </div>
          {hasUnresolvedBranch && (
            <span className="form-step-branch-note">Langkah berikutnya menyesuaikan pilihan Anda</span>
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
          const questionLabel = `Soal ${visibleQuizQuestionNumbers.get(field.id) ?? fieldIndex + 1}`

          if (field.type === 'radio' || field.type === 'likert') {
            return (
              <ChoiceField
                key={field.id}
                field={field}
                label={label}
                value={formData[field.name] ?? ''}
                errorMessage={fieldErrors[field.name]}
                isQuizQuestion={isQuizQuestion}
                questionLabel={questionLabel}
                onChange={handleChange}
              />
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
                  <p id={errorId} className="field-error">{fieldErrors[field.name]}</p>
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
                <p className="field-help">
                  {isQuizQuestion ? 'Pilih satu jawaban yang menurut Anda paling tepat.' : 'Pilih salah satu opsi yang sesuai.'}
                </p>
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
                {fieldErrors[field.name] && <p id={errorId} className="field-error">{fieldErrors[field.name]}</p>}
              </div>
            )
          }

          if (field.type === 'text' || field.type === 'textarea') {
            return (
              <TextOrTextareaField
                key={field.id}
                field={field}
                form={form}
                formData={formData}
                label={label}
                value={formData[field.name] ?? ''}
                copiedFields={copiedFields}
                errorMessage={fieldErrors[field.name]}
                onChange={handleChange}
                onCopyToggle={handleCopyToggle}
              />
            )
          }

          if (field.type === 'checkbox') {
            const isChecked = formData[field.name] === 'true' || formData[field.name] === '1' || formData[field.name] === 'Setuju'
            const hasError = Boolean(fieldErrors[field.name])
            return (
              <div key={field.id} className={`form-group checkbox-agreement-group ${hasError ? 'has-error' : ''}`}>
                <label className={`checkbox-agreement-card ${isChecked ? 'is-checked' : ''} ${hasError ? 'is-invalid' : ''}`} htmlFor={field.name}>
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
                      <svg className="checkbox-agreement-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3.5 8.5 6.5 11.5 12.5 5" />
                      </svg>
                    </div>
                  </div>
                  <div className="checkbox-agreement-content">
                    <span className="checkbox-agreement-text">
                      {label}
                      {field.required ? ' *' : ''}
                    </span>
                    {field.placeholder && <span className="checkbox-agreement-subtext">{field.placeholder}</span>}
                  </div>
                </label>
                {fieldErrors[field.name] && <p id={errorId} className="field-error">{fieldErrors[field.name]}</p>}
              </div>
            )
          }

          if (field.type === 'file') {
            return (
              <FileDropzoneField
                key={field.id}
                field={field}
                label={label}
                uploaded={uploadedFiles[field.name]}
                isUploading={uploadingFieldId === field.id}
                isDragging={isDraggingFieldId === field.id}
                errorMessage={fieldErrors[field.name]}
                onDragStateChange={setIsDraggingFieldId}
                onUploadFile={(f, file) => void handleFileUpload(f, file)}
                onRemoveFile={handleFileRemove}
              />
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
            <button type="button" className="submit-btn submit-btn-secondary" onClick={handlePreviousStep} disabled={isSubmitting}>
              Kembali
            </button>
          )}
          {isMultiStep && !isLastStep ? (
            <button type="button" disabled={isSubmitting} className="submit-btn" onClick={handleNextStep}>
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
        <button type="button" className="scroll-top-btn" onClick={scrollToFormTop}>
          Ke Atas
        </button>
      )}
    </form>
  )
}

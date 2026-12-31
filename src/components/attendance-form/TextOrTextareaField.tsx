'use client'

import type React from 'react'
import { getDisplayLabel } from '@/components/attendance-form/form-helpers'
import {
  isEmailField,
  isNameField,
  isNipNrpField,
  isPhoneField,
} from '@/lib/form-validation'
import type { FormField, PublicFormDefinition } from '@/lib/forms'

interface TextOrTextareaFieldProps {
  field: Extract<FormField, { type: 'text' | 'textarea' }>
  form: PublicFormDefinition
  formData: Record<string, string>
  label: string
  value: string
  copiedFields: Record<string, boolean>
  errorMessage?: string
  onChange: React.ChangeEventHandler<HTMLInputElement | HTMLTextAreaElement>
  onCopyToggle: (targetField: FormField, sourceField: FormField, checked: boolean) => void
}

export default function TextOrTextareaField({
  field,
  form,
  formData,
  label,
  value,
  copiedFields,
  errorMessage,
  onChange,
  onCopyToggle,
}: TextOrTextareaFieldProps) {
  const errorId = `${field.name}-error`
  const hintId = `${field.name}-hint`
  const describedBy = errorMessage ? errorId : undefined
  const sourceField = field.copyFromFieldId
    ? form.fields.find((f) => f.id === field.copyFromFieldId)
    : null
  const isCopied = Boolean(sourceField && copiedFields[field.name])

  if (field.type === 'textarea') {
    return (
      <div className="form-group">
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
                onChange={(e) => onCopyToggle(field, sourceField, e.target.checked)}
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
          value={value}
          onChange={onChange}
          required={field.required}
          readOnly={isCopied}
          rows={field.rows ?? 3}
          maxLength={field.maxLength}
          placeholder={field.placeholder ?? undefined}
          className={`form-textarea ${isCopied ? 'is-copied' : ''}`}
          aria-invalid={errorMessage ? 'true' : 'false'}
          aria-describedby={describedBy}
        />
        {errorMessage && (
          <p id={errorId} className="field-error">{errorMessage}</p>
        )}
      </div>
    )
  }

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

  const textDescribedBy = [fieldHint ? hintId : null, errorMessage ? errorId : null]
    .filter(Boolean)
    .join(' ') || undefined

  return (
    <div className="form-group">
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
              onChange={(e) => onCopyToggle(field, sourceField, e.target.checked)}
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
      {fieldHint && <p id={hintId} className="field-help">{fieldHint}</p>}
      <input
        type={isEmail ? 'email' : 'text'}
        inputMode={fieldInputMode}
        pattern={isNip ? '[0-9]*' : undefined}
        id={field.name}
        name={field.name}
        value={value}
        onChange={onChange}
        required={field.required}
        readOnly={isCopied}
        maxLength={field.maxLength}
        placeholder={fieldPlaceholder}
        className={`form-input ${isCopied ? 'is-copied' : ''}`}
        aria-invalid={errorMessage ? 'true' : 'false'}
        aria-describedby={textDescribedBy}
      />
      {errorMessage && (
        <p id={errorId} className="field-error">{errorMessage}</p>
      )}
    </div>
  )
}

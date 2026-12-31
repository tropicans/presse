'use client'

import type React from 'react'
import { getParticipantTypeHint, parseLikertOption } from '@/components/attendance-form/form-helpers'
import type { FormField } from '@/lib/forms'

interface ChoiceFieldProps {
  field: Extract<FormField, { type: 'radio' | 'likert' }>
  label: string
  value: string
  errorMessage?: string
  isQuizQuestion: boolean
  questionLabel: string
  onChange: React.ChangeEventHandler<HTMLInputElement>
}

export default function ChoiceField({
  field,
  label,
  value,
  errorMessage,
  isQuizQuestion,
  questionLabel,
  onChange,
}: ChoiceFieldProps) {
  const errorId = `${field.name}-error`
  const describedBy = errorMessage ? errorId : undefined

  return (
    <fieldset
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
        aria-invalid={errorMessage ? 'true' : 'false'}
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
                checked={value === option}
                onChange={onChange}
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
          )
        })}
      </div>
      {errorMessage && (
        <p id={errorId} className="field-error">
          {errorMessage}
        </p>
      )}
    </fieldset>
  )
}

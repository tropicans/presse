import { describe, expect, it } from 'vitest'
import {
  FORM_TEMPLATES,
  getFormTemplateById,
  isValidFormTemplateId,
} from './form-templates'

describe('form-templates', () => {
  it('validates allowed template IDs strictly', () => {
    expect(isValidFormTemplateId('blank')).toBe(true)
    expect(isValidFormTemplateId('event_registration')).toBe(true)
    expect(isValidFormTemplateId('attendance_signature')).toBe(true)
    expect(isValidFormTemplateId('evaluation_survey')).toBe(true)
    expect(isValidFormTemplateId('quiz')).toBe(true)
    expect(isValidFormTemplateId('unknown')).toBe(false)
    expect(isValidFormTemplateId(123)).toBe(false)
    expect(isValidFormTemplateId(null)).toBe(false)
  })

  it('defines non-empty fields for every template and includes a scored question in quiz template', () => {
    expect(FORM_TEMPLATES.length).toBe(5)
    for (const template of FORM_TEMPLATES) {
      expect(template.fields.length).toBeGreaterThanOrEqual(1)
      expect(getFormTemplateById(template.id).id).toBe(template.id)
    }

    const quiz = getFormTemplateById('quiz')
    expect(quiz.mode).toBe('QUIZ')
    expect(
      quiz.fields.some((field) => field.options?.some((opt) => opt.isCorrect === true)),
    ).toBe(true)
  })
})

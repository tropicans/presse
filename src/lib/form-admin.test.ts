import { describe, expect, it } from 'vitest'
import {
  mapFormFieldTypeToDb,
  normalizeAdminConditionalRoutes,
  normalizeAdminFormPages,
} from './form-admin'

describe('form-admin helpers', () => {
  it('maps UI field types to DB enum values', () => {
    expect(mapFormFieldTypeToDb('text')).toBe('SHORT_TEXT')
    expect(mapFormFieldTypeToDb('textarea')).toBe('LONG_TEXT')
    expect(mapFormFieldTypeToDb('radio')).toBe('RADIO')
    expect(mapFormFieldTypeToDb('likert')).toBe('RADIO')
    expect(mapFormFieldTypeToDb('select')).toBe('SELECT')
    expect(mapFormFieldTypeToDb('signature')).toBe('SIGNATURE')
    expect(mapFormFieldTypeToDb('yes_no')).toBe('YES_NO')
    expect(mapFormFieldTypeToDb('checkbox')).toBe('CHECKBOX')
    expect(mapFormFieldTypeToDb('file')).toBe('FILE')
  })

  it('normalizes pages by assigning unknown pageIds to the first page', () => {
    const pages = normalizeAdminFormPages(
      [{ id: ' p1 ' }, { id: '' }],
      [
        { id: 'f1', pageId: 'p1' },
        { id: 'f2', pageId: 'page-2' },
        { id: 'f3', pageId: 'missing' },
      ],
    )

    expect(pages).toEqual([
      { id: 'p1', fieldIds: ['f1', 'f3'] },
      { id: 'page-2', fieldIds: ['f2'] },
    ])
  })

  it('keeps only forward-only or __SUBMIT__ conditional routes and skips duplicate keys', () => {
    const pages = [
      { id: 'p1', fieldIds: ['f1'] },
      { id: 'p2', fieldIds: ['f2'] },
      { id: 'p3', fieldIds: ['f3'] },
    ]
    const routes = normalizeAdminConditionalRoutes(
      [
        {
          id: 'f1',
          type: 'radio',
          options: [
            { label: 'Go P3', isCorrect: false, points: 0, nextPageId: 'p3' },
            { label: ' go p3 ', isCorrect: false, points: 0, nextPageId: '__SUBMIT__' },
            { label: 'Stay P1', isCorrect: false, points: 0, nextPageId: 'p1' },
          ],
        },
        {
          id: 'f2',
          type: 'select',
          options: [
            { label: 'Back P1', isCorrect: false, points: 0, nextPageId: 'p1' },
            { label: 'Done', isCorrect: false, points: 0, nextPageId: '__SUBMIT__' },
          ],
        },
      ],
      pages,
    )

    expect(routes).toEqual([
      { fieldId: 'f1', optionLabel: 'Go P3', nextPageId: 'p3' },
      { fieldId: 'f2', optionLabel: 'Done', nextPageId: '__SUBMIT__' },
    ])
  })
})

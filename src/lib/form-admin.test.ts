import { describe, expect, it } from 'vitest'
import {
  buildDuplicatedFormPlan,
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

  it('builds a duplicated DRAFT form plan with remapped field IDs, routes, copy rules, and file configs', () => {
    let seq = 0
    const randomId = (prefix: string) => `${prefix}_${++seq}`
    const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

    const plan = buildDuplicatedFormPlan(
      {
        id: 'form-orig',
        slug: 'attendance-template',
        title: 'Evaluasi Pelatihan',
        description: 'Deskripsi asli',
        successMessage: 'Terima kasih',
        status: 'PUBLISHED',
        mode: 'ATTENDANCE',
        workflow: 'WEBINAR',
        quizSettings: { passingPercentage: 80 },
        pages: [{ id: 'p1' }, { id: 'p2' }],
        fields: [
          {
            id: 'f1',
            name: 'nama',
            label: 'Nama',
            type: 'text',
            required: true,
            placeholder: 'Nama',
            pageId: 'p1',
            options: [],
          },
          {
            id: 'f2',
            name: 'nama_sertifikat',
            label: 'Nama Sertifikat',
            type: 'text',
            required: true,
            placeholder: '',
            pageId: 'p1',
            options: [],
            copyFromFieldId: 'f1',
            copyFromLabel: 'Sama dengan nama',
          },
          {
            id: 'f3',
            name: 'soal',
            label: 'Soal 1',
            type: 'radio',
            required: true,
            placeholder: '',
            pageId: 'p1',
            options: [
              { label: 'Benar', isCorrect: true, points: 10, nextPageId: 'p2' },
              { label: 'Salah', isCorrect: false, points: 0, nextPageId: '__SUBMIT__' },
            ],
          },
          {
            id: 'f4',
            name: 'lampiran',
            label: 'Upload Bukti',
            type: 'file',
            required: false,
            placeholder: '',
            pageId: 'p2',
            options: [],
            maxSizeMB: 100,
            allowedPreset: 'pdf',
            maxFiles: 9,
          },
        ],
      },
      { randomId, slugify },
      1700000123456,
    )

    expect(plan.status).toBe('DRAFT')
    expect(plan.workflow).toBe('STANDARD')
    expect(plan.title).toBe('Evaluasi Pelatihan (Salinan)')
    expect(plan.slug).toBe('evaluasi-pelatihan-salinan-123456')
    expect(plan.mode).toBe('ATTENDANCE')
    expect(plan.quizSettings).toEqual({ passingPercentage: 80 })
    expect(plan.fields.map((f) => f.id)).toEqual(['field_2', 'field_3', 'field_4', 'field_5'])
    expect(plan.pages).toEqual([
      { id: 'p1', fieldIds: ['field_2', 'field_3', 'field_4'] },
      { id: 'p2', fieldIds: ['field_5'] },
    ])
    expect(plan.copyRules).toEqual([
      { targetFieldId: 'field_3', sourceFieldId: 'field_2', checkboxLabel: 'Sama dengan nama' },
    ])
    expect(plan.conditionalRoutes).toEqual([
      { fieldId: 'field_4', optionLabel: 'Benar', nextPageId: 'p2' },
      { fieldId: 'field_4', optionLabel: 'Salah', nextPageId: '__SUBMIT__' },
    ])
    expect(plan.fileConfigs).toEqual([
      { fieldId: 'field_5', maxSizeMB: 50, allowedPreset: 'pdf', maxFiles: 5 },
    ])
  })
})

import { describe, expect, it } from 'vitest'
import type { AdminPreviewField } from './admin-form-preview'
import {
  buildSyncedFieldKeyMap,
  canAutoSaveForm,
  countActiveConditionalRoutes,
  getFormValidationErrors,
  restoreDeletedField,
} from './admin-form-editor-utils'

function makeField(overrides: Partial<AdminPreviewField> = {}): AdminPreviewField {
  return {
    id: 'f1',
    name: 'q1',
    label: 'Nama Lengkap',
    type: 'text',
    required: true,
    placeholder: '',
    pageId: 'p1',
    options: [],
    ...overrides,
  }
}

describe('admin-form-editor-utils', () => {
  it('allows auto-save only when title, pages, field labels, and choice options are valid', () => {
    const pages = [{ id: 'p1' }]
    expect(canAutoSaveForm({ title: 'Survei', pages, fields: [makeField()] })).toBe(true)
    expect(canAutoSaveForm({ title: '   ', pages, fields: [makeField()] })).toBe(false)
    expect(canAutoSaveForm({ title: 'Survei', pages: [{ id: 'p1' }, { id: 'p2' }], fields: [makeField()] })).toBe(false)
    expect(canAutoSaveForm({ title: 'Survei', pages, fields: [makeField({ label: '   ' })] })).toBe(false)
    expect(
      canAutoSaveForm({
        title: 'Survei',
        pages,
        fields: [
          makeField({
            type: 'radio',
            options: [{ label: '  ', isCorrect: false, points: 0, nextPageId: '' }],
          }),
        ],
      }),
    ).toBe(false)
    expect(
      canAutoSaveForm({
        title: 'Survei',
        pages,
        fields: [
          makeField({
            type: 'radio',
            options: [{ label: 'Ya', isCorrect: false, points: 0, nextPageId: '' }],
          }),
        ],
      }),
    ).toBe(true)
  })

  it('counts active conditional routes across radio and select fields', () => {
    const fields = [
      makeField({
        id: 'f1',
        type: 'radio',
        options: [
          { label: 'Ya', isCorrect: false, points: 0, nextPageId: 'p2' },
          { label: 'Tidak', isCorrect: false, points: 0, nextPageId: '' },
        ],
      }),
      makeField({
        id: 'f2',
        type: 'select',
        options: [
          { label: 'Selesai', isCorrect: false, points: 0, nextPageId: '__SUBMIT__' },
        ],
      }),
      makeField({
        id: 'f3',
        type: 'likert',
        options: [
          { label: '1', isCorrect: false, points: 0, nextPageId: 'p2' },
        ],
      }),
    ]

    expect(countActiveConditionalRoutes(fields)).toBe(2)
  })

  it('restores a deleted field at its original index and falls back to first page if removed', () => {
    const current = [makeField({ id: 'f1' }), makeField({ id: 'f3' })]
    const deleted = makeField({ id: 'f2', label: 'Email', pageId: 'deleted-page' })

    const restored = restoreDeletedField(current, [{ id: 'p1' }], {
      field: deleted,
      index: 1,
      wasCollapsed: false,
    })

    expect(restored.map((f) => f.id)).toEqual(['f1', 'f2', 'f3'])
    expect(restored[1].pageId).toBe('p1')
    // Duplicate restore is a no-op
    expect(restoreDeletedField(restored, [{ id: 'p1' }], { field: deleted, index: 1, wasCollapsed: false })).toBe(restored)
  })

  it('preserves client React keys when new field IDs are swapped for persisted server IDs', () => {
    const currentKeys = new Map<string, string>([
      ['f1', 'f1'],
      ['new-uuid-1', 'new-uuid-1'],
    ])
    const synced = buildSyncedFieldKeyMap(
      currentKeys,
      [{ id: 'f1' }, { id: 'new-uuid-1' }],
      [{ id: 'f1' }, { id: 'field_persisted_2' }],
    )

    expect(synced.get('f1')).toBe('f1')
    expect(synced.get('field_persisted_2')).toBe('new-uuid-1')
  })

  it('collects inline per-field validation errors and identifies the first invalid field', () => {
    const summary = getFormValidationErrors({
      title: '  ',
      pages: [{ id: 'p1' }, { id: 'p2' }],
      fields: [
        makeField({ id: 'f1', label: '  ' }),
        makeField({
          id: 'f2',
          label: 'Pilih satu',
          type: 'radio',
          options: [
            { label: 'A', isCorrect: true, points: 1, nextPageId: '' },
            { label: 'B', isCorrect: true, points: 1, nextPageId: '' },
          ],
        }),
        makeField({
          id: 'f3',
          label: 'Dropdown',
          type: 'select',
          options: [{ label: '   ', isCorrect: false, points: 0, nextPageId: '' }],
        }),
      ],
    })

    expect(summary.titleError).toBeTruthy()
    expect(summary.emptyStepIds).toEqual(['p2'])
    expect(summary.fieldErrors.f1).toContain('Label')
    expect(summary.fieldErrors.f2).toContain('satu jawaban benar')
    expect(summary.fieldErrors.f3).toContain('minimal satu opsi')
    expect(summary.firstInvalidFieldId).toBe('f1')
  })
})

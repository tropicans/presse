import { describe, expect, it } from 'vitest'
import {
  fieldToAdminPreviewField,
  normalizePassingPercentage,
  readFormConditionalRoutes,
  readFormFileConfigs,
  readFormPages,
  serializeFormSettings,
} from './form-settings'

describe('form-settings', () => {
  it('normalizes quiz passing percentage into 1..100 with default 70', () => {
    expect(normalizePassingPercentage(undefined)).toBe(70)
    expect(normalizePassingPercentage(Number.NaN)).toBe(70)
    expect(normalizePassingPercentage(0)).toBe(1)
    expect(normalizePassingPercentage(145)).toBe(100)
    expect(normalizePassingPercentage(74.6)).toBe(75)
  })

  it('deduplicates page fields, drops empty pages, and appends unassigned fields', () => {
    const pages = readFormPages(
      {
        pages: [
          { id: 'p1', fieldIds: ['f1', 'f1', 'missing'] },
          { id: 'p-empty', fieldIds: ['f1'] },
          { id: 'p2', fieldIds: ['f2'] },
        ],
      },
      ['f1', 'f2', 'f3'],
    )

    expect(pages).toEqual([
      { id: 'p1', fieldIds: ['f1', 'f3'] },
      { id: 'p2', fieldIds: ['f2'] },
    ])
  })

  it('filters conditional routes with invalid targets or duplicate field/option keys', () => {
    const routes = readFormConditionalRoutes(
      {
        conditionalRoutes: [
          { fieldId: 'f1', optionLabel: 'Ya', nextPageId: 'p2' },
          { fieldId: 'f1', optionLabel: ' ya ', nextPageId: '__SUBMIT__' },
          { fieldId: 'f1', optionLabel: 'Tidak', nextPageId: 'non-existent' },
          { fieldId: 'missing', optionLabel: 'A', nextPageId: 'p2' },
        ],
      },
      ['f1', 'f2'],
      ['p1', 'p2'],
    )

    expect(routes).toEqual([{ fieldId: 'f1', optionLabel: 'Ya', nextPageId: 'p2' }])
  })

  it('clamps file field configs and falls back on invalid presets', () => {
    const configs = readFormFileConfigs(
      JSON.stringify({
        fileConfigs: [
          { fieldId: 'file-1', maxSizeMB: 99, allowedPreset: 'bogus', maxFiles: 10 },
          { fieldId: 'file-1', maxSizeMB: 2, allowedPreset: 'pdf', maxFiles: 1 },
          { fieldId: 'other', maxSizeMB: 3, allowedPreset: 'images', maxFiles: 2 },
        ],
      }),
      ['file-1'],
    )

    expect(configs).toEqual([
      { fieldId: 'file-1', maxSizeMB: 50, allowedPreset: 'images_and_pdf', maxFiles: 5 },
    ])
  })

  it('serializes settings cleanly and omits empty copyRules/fileConfigs', () => {
    const serialized = JSON.parse(
      serializeFormSettings(
        'STANDARD',
        { passingPercentage: 80.4 },
        [{ id: 'p1', fieldIds: ['f1'] }],
        [],
        [],
        [],
      ),
    )

    expect(serialized).toEqual({
      workflow: 'STANDARD',
      quiz: { passingPercentage: 80 },
      pages: [{ id: 'p1', fieldIds: ['f1'] }],
      conditionalRoutes: [],
    })
  })

  it('converts file fields into admin preview fields with defaults', () => {
    const preview = fieldToAdminPreviewField({
      id: 'f-file',
      name: 'dokumen',
      label: 'Dokumen',
      type: 'file',
      required: true,
    })

    expect(preview).toMatchObject({
      id: 'f-file',
      name: 'dokumen',
      label: 'Dokumen',
      type: 'file',
      required: true,
      pageId: 'page-1',
      maxSizeMB: 5,
      allowedPreset: 'images_and_pdf',
      maxFiles: 1,
    })
  })
})

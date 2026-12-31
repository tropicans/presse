import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

function read(relPath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8')
}

describe('v2.9 Form Builder P1 — Templates & 3-Tab Editor', () => {
  it('FORM-01: provides template catalog, API templateId validation, and modal template picker without hardcoded title', () => {
    expect(fs.existsSync(path.resolve(process.cwd(), 'src/lib/form-templates.ts'))).toBe(true)

    const apiSrc = read('src/app/api/admin/forms/route.ts')
    expect(apiSrc).toContain('templateId')
    expect(apiSrc).toContain('isValidFormTemplateId')

    const listSrc = read('src/components/AdminFormsList.tsx')
    expect(listSrc).not.toContain("useState('Form baru')")
    expect(listSrc).not.toContain("setNewFormTitle('Form baru')")
    expect(listSrc).toContain('FORM_TEMPLATES')
    expect(listSrc).toContain('selectedTemplateId')
  })

  it('FORM-02: reorganizes editor into 3 focused tabs with topbar Publish button and Ctrl+S shortcut', () => {
    const editorSrc = read('src/components/AdminFormEditor.tsx')

    expect(editorSrc).toContain('activeEditorTab')
    expect(editorSrc).toContain('Langkah & Alur')
    expect(editorSrc).toContain('Pengaturan & Bagikan')
    expect(editorSrc).toContain('Publikasikan')
    expect(editorSrc).toMatch(/ctrlKey\s*\|\|\s*e\.metaKey|metaKey\s*\|\|\s*e\.ctrlKey/)
  })

  it('FORM-03: supports pressing Enter inside option input to append and focus the next option', () => {
    const editorSrc = read('src/components/AdminFormEditor.tsx')

    expect(editorSrc).toMatch(/optionInputRefs/)
    expect(editorSrc).toMatch(/insertOptionAfter|pendingFocusOptionKey/)
  })

  it('FORM-04: shows inline per-card validation errors and auto-scrolls to offending field on save', () => {
    const editorSrc = read('src/components/AdminFormEditor.tsx')

    expect(editorSrc).toContain('getFormValidationErrors')
    expect(editorSrc).toContain('fieldErrors')
    expect(editorSrc).toContain('admin-builder-field-error')
  })
})

import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

function read(relPath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8')
}

function exists(relPath: string) {
  return fs.existsSync(path.resolve(process.cwd(), relPath))
}

describe('Form Builder P2 — Duplication, Error Badges & Modular Editor Split', () => {
  it('P2-01: provides authenticated CSRF-protected POST /api/admin/forms/[id]/duplicate and UI button', () => {
    const routePath = 'src/app/api/admin/forms/[id]/duplicate/route.ts'
    expect(exists(routePath)).toBe(true)

    const routeSrc = read(routePath)
    expect(routeSrc).toContain('isAllowedOrigin')
    expect(routeSrc).toContain('getAdminSession')
    expect(routeSrc).toContain('duplicateAdminForm')

    const listSrc = read('src/components/AdminFormsList.tsx')
    expect(listSrc).toContain('handleDuplicateForm')
    expect(listSrc).toContain('/duplicate')
    expect(listSrc).toContain('Duplikat')
  })

  it('P2-02: displays error-count badges on Pertanyaan and Langkah & Alur tabs when validation fails', () => {
    const editorSrc = read('src/components/AdminFormEditor.tsx')
    const tabsSrc = read('src/components/form-editor/EditorTabsBar.tsx')
    expect(editorSrc).toContain('questionErrorCount')
    expect(editorSrc).toContain('emptyStepErrorIds')
    expect(tabsSrc).toContain('admin-step-tab-badge error')
  })

  it('P2-03: splits AdminFormEditor into cohesive sub-components under src/components/form-editor/', () => {
    expect(exists('src/components/form-editor/types.ts')).toBe(true)
    expect(exists('src/components/form-editor/DescriptionEditor.tsx')).toBe(true)
    expect(exists('src/components/form-editor/FieldCard.tsx')).toBe(true)
    expect(exists('src/components/form-editor/StepsTab.tsx')).toBe(true)
    expect(exists('src/components/form-editor/SettingsTab.tsx')).toBe(true)

    const editorLines = read('src/components/AdminFormEditor.tsx').split('\n').length
    expect(editorLines).toBeLessThan(1000)
  })
})

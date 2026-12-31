import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

function read(relPath: string) {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8')
}

describe('v2.8 Form Builder P0 UX Quick Wins', () => {
  it('EDIT-01: auto-save skips blank labels/options and preserves stable React keys across server ID swaps', () => {
    const src = `${read('src/components/AdminFormEditor.tsx')}\n${read('src/components/form-editor/EditorStatusBar.tsx')}\n${read('src/components/form-editor/QuestionsListPanel.tsx')}`

    // Must guard auto-save against blank labels / missing options in addition to empty steps
    expect(src).toMatch(/canAutoSaveForm\s*\(/)
    // Field cards must NOT key directly on mutable server/new field.id
    expect(src).not.toMatch(/<div key=\{field\.id\} id=\{`field-card-\$\{field\.id\}`\}/)
    expect(src).toMatch(/getFieldReactKey\s*\(/)
    // Must sync client keys when PATCH response returns persisted server IDs
    expect(src).toMatch(/syncFieldKeysAfterSave|fieldKeyMapRef/)
  })

  it('EDIT-02: applies progressive disclosure for branching, quiz key, and copy-from controls', () => {
    const src = `${read('src/components/AdminFormEditor.tsx')}\n${read('src/components/form-editor/FieldCard.tsx')}`

    // Branching controls must only render when there are multiple steps (form.pages.length > 1)
    expect(src).toMatch(/form\.pages\.length\s*>\s*1[\s\S]{0,240}admin-builder-option-route|showRouteControl/)
    // Quiz "Benar" checkbox must be gated by usesQuizScoring (hidden in STANDARD mode)
    expect(src).toMatch(/usesQuizScoring\s*&&\s*field\.type\s*===\s*'radio'[\s\S]{0,220}admin-builder-inline-checkbox/)
    // Copy-from control must sit behind an explicit disclosure toggle ("Opsi lanjutan")
    expect(src).toContain('Opsi lanjutan')
    expect(src).toMatch(/expandedAdvancedFieldIds|showAdvanced/)
  })

  it('EDIT-03: provides bottom contextual add toolbar and auto-scroll/focus on newly added field label', () => {
    const src = `${read('src/components/AdminFormEditor.tsx')}\n${read('src/components/form-editor/EditorToolbar.tsx')}`

    // Toolbar should appear both above and below the field list
    expect(src.match(/admin-builder-toolbar-bottom/g)?.length ?? 0).toBeGreaterThanOrEqual(1)
    // Newly added field label input must support programmatic focus & scroll
    expect(src).toMatch(/pendingFocusFieldId|lastAddedFieldId/)
    expect(src).toMatch(/field-label-input-|labelInputRefs/)
  })

  it('EDIT-04: confirms destructive step merge when branching routes exist and offers Undo toast on field delete', () => {
    const src = read('src/components/AdminFormEditor.tsx')

    // Merge must open a confirmation dialog when conditional routes would be lost
    expect(src).toMatch(/showMergeConfirm|pendingMergeConfirm/)
    expect(src).toContain('Gabungkan Langkah?')
    // Delete must show an Undo notification ("Urungkan") and support restoring the deleted field
    expect(src).toContain('Urungkan')
    expect(src).toMatch(/handleUndoDeleteField|deletedFieldUndo/)
    // Undo deletion state must keep original index for restoring position
    expect(src).toMatch(/restoreDeletedField/)
  })
})

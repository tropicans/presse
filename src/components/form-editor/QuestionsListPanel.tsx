'use client'

import FieldCard from '@/components/form-editor/FieldCard'
import type { AdminFormDetail, EditableField } from '@/components/form-editor/types'

interface QuestionsListPanelProps {
  form: AdminFormDetail
  visibleFields: EditableField[]
  activeStepTab: string
  collapsedFieldIds: ReadonlySet<string>
  highlightedFieldId: string | null
  expandedAdvancedFieldIds: ReadonlySet<string>
  expandedRouteKeys: ReadonlySet<string>
  fieldErrors: Record<string, string>
  usesQuizScoring: boolean
  bulkFieldId: string | null
  bulkText: string
  getFieldReactKey: (fieldId: string) => string
  onExpandAll: () => void
  onCollapseAll: () => void
  onToggleCollapse: (fieldId: string) => void
  onMoveField: (fieldId: string, direction: 'up' | 'down') => void
  onDuplicateField: (fieldId: string) => void
  onRemoveField: (fieldId: string) => void
  onUpdateField: (fieldId: string, patch: Partial<EditableField>) => void
  onToggleAdvanced: (reactKey: string) => void
  onToggleRouteControl: (routeKey: string) => void
  onUpdateOption: (
    fieldId: string,
    optionIndex: number,
    patch: Partial<EditableField['options'][number]>,
  ) => void
  onAddOption: (fieldId: string) => void
  onInsertOptionAfter: (fieldId: string, optionIndex: number, fieldReactKey: string) => void
  onRemoveOption: (fieldId: string, optionIndex: number) => void
  onSetBulkField: (fieldId: string | null, text?: string) => void
  onSaveBulk: (fieldId: string, replaceAll: boolean) => void
  onLabelInputRef: (fieldId: string, el: HTMLInputElement | HTMLTextAreaElement | null) => void
  onOptionInputRef: (optionKey: string, el: HTMLInputElement | null) => void
  getBranchTargetPages: (pageId: string) => AdminFormDetail['pages']
  getStepLabel: (pageId: string) => string
}

export default function QuestionsListPanel({
  form,
  visibleFields,
  activeStepTab,
  collapsedFieldIds,
  highlightedFieldId,
  expandedAdvancedFieldIds,
  expandedRouteKeys,
  fieldErrors,
  usesQuizScoring,
  bulkFieldId,
  bulkText,
  getFieldReactKey,
  onExpandAll,
  onCollapseAll,
  onToggleCollapse,
  onMoveField,
  onDuplicateField,
  onRemoveField,
  onUpdateField,
  onToggleAdvanced,
  onToggleRouteControl,
  onUpdateOption,
  onAddOption,
  onInsertOptionAfter,
  onRemoveOption,
  onSetBulkField,
  onSaveBulk,
  onLabelInputRef,
  onOptionInputRef,
  getBranchTargetPages,
  getStepLabel,
}: QuestionsListPanelProps) {
  return (
    <div id="editor-fields-panel" role="region" aria-label="Daftar Pertanyaan" className="admin-builder-fields">
      <div className="admin-builder-mass-controls" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px', marginBottom: '8px' }}>
        <span style={{ fontSize: '0.82rem', color: 'var(--ledger-muted)', fontWeight: 600 }}>
          {visibleFields.length} pertanyaan {form.pages.length > 1 && activeStepTab !== 'all' ? 'di langkah ini' : 'total'}
        </span>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button type="button" onClick={onExpandAll} className="admin-builder-mass-btn">
            Buka Semua
          </button>
          <span style={{ color: 'var(--ledger-muted)', fontSize: '0.8rem' }}>•</span>
          <button type="button" onClick={onCollapseAll} className="admin-builder-mass-btn">
            Tutup Semua
          </button>
        </div>
      </div>

      {visibleFields.length === 0 && activeStepTab !== 'all' ? (
        <div className="admin-step-empty-card">
          <p>Langkah ini belum memiliki field.</p>
          <small>Gunakan tombol tipe field di toolbar atas untuk menambahkan pertanyaan langsung ke langkah ini.</small>
        </div>
      ) : (
        visibleFields.map((field) => {
          const globalIndex = form.fields.findIndex((f) => f.id === field.id)
          const fieldReactKey = getFieldReactKey(field.id)
          return (
            <FieldCard
              key={fieldReactKey}
              form={form}
              field={field}
              globalIndex={globalIndex}
              fieldReactKey={fieldReactKey}
              isCollapsed={collapsedFieldIds.has(field.id)}
              isHighlighted={highlightedFieldId === field.id}
              isAdvancedExpanded={Boolean(field.copyFromFieldId) || expandedAdvancedFieldIds.has(fieldReactKey)}
              fieldError={fieldErrors[field.id]}
              usesQuizScoring={usesQuizScoring}
              expandedRouteKeys={expandedRouteKeys}
              bulkFieldId={bulkFieldId}
              bulkText={bulkText}
              onToggleCollapse={onToggleCollapse}
              onMoveField={onMoveField}
              onDuplicateField={onDuplicateField}
              onRemoveField={onRemoveField}
              onUpdateField={onUpdateField}
              onToggleAdvanced={onToggleAdvanced}
              onToggleRouteControl={onToggleRouteControl}
              onUpdateOption={onUpdateOption}
              onAddOption={onAddOption}
              onInsertOptionAfter={onInsertOptionAfter}
              onRemoveOption={onRemoveOption}
              onSetBulkField={onSetBulkField}
              onSaveBulk={onSaveBulk}
              onLabelInputRef={onLabelInputRef}
              onOptionInputRef={onOptionInputRef}
              getBranchTargetPages={getBranchTargetPages}
              getStepLabel={getStepLabel}
            />
          )
        })
      )}
    </div>
  )
}

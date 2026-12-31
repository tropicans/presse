'use client'

import {
  fieldTypeLabels,
  fieldTypeOptions,
  type EditableField,
} from '@/components/form-editor/types'

interface EditorToolbarProps {
  variant: 'top' | 'bottom'
  targetLabel: string
  autoNewStepOnAdd: boolean
  onToggleAutoNewStep?: (checked: boolean) => void
  onAddField: (type: EditableField['type']) => void
}

export default function EditorToolbar({
  variant,
  targetLabel,
  autoNewStepOnAdd,
  onToggleAutoNewStep,
  onAddField,
}: EditorToolbarProps) {
  if (variant === 'bottom') {
    return (
      <div className="admin-builder-toolbar admin-builder-toolbar-bottom" aria-label="Tambah pertanyaan di bawah daftar">
        <div className="admin-builder-toolbar-bottom-head">
          <span className="admin-builder-toolbar-target-pill">
            {autoNewStepOnAdd ? 'Tambah pertanyaan sebagai langkah baru' : `Tambah ke: ${targetLabel}`}
          </span>
        </div>
        {fieldTypeOptions.map((type) => (
          <button
            key={`bottom-${type}`}
            type="button"
            onClick={() => onAddField(type)}
            className="admin-secondary-btn admin-builder-add-btn"
          >
            + {fieldTypeLabels[type]}
          </button>
        ))}
      </div>
    )
  }

  return (
    <div className="admin-builder-toolbar">
      <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
        <span className="admin-builder-toolbar-target-pill">
          {autoNewStepOnAdd
            ? 'Mode 1 Pertanyaan 1 Langkah Aktif (Pertanyaan baru otomatis dibuatkan langkah baru)'
            : `Menambahkan ke: ${targetLabel}`}
        </span>
        {onToggleAutoNewStep && (
          <label className="admin-auto-step-toggle" title="Jika aktif, setiap pertanyaan baru yang Anda tambahkan otomatis dibuatkan langkah baru">
            <input
              type="checkbox"
              checked={autoNewStepOnAdd}
              onChange={(e) => onToggleAutoNewStep(e.target.checked)}
            />
            <span>Otomatis langkah baru untuk tiap pertanyaan baru</span>
          </label>
        )}
      </div>
      {fieldTypeOptions.map((type) => (
        <button
          key={type}
          type="button"
          onClick={() => onAddField(type)}
          className="admin-secondary-btn admin-builder-add-btn"
        >
          + {fieldTypeLabels[type]}
        </button>
      ))}
    </div>
  )
}

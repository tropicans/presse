'use client'

import { getFileConstraintText, getFilePresetLabel } from '@/lib/admin-form-preview'
import type { UploadedFileInfo } from '@/components/attendance-form/form-helpers'
import type { FormField } from '@/lib/forms'

interface FileDropzoneFieldProps {
  field: Extract<FormField, { type: 'file' }>
  label: string
  uploaded?: UploadedFileInfo
  isUploading: boolean
  isDragging: boolean
  errorMessage?: string
  onDragStateChange: (fieldId: string | null) => void
  onUploadFile: (field: FormField, file: File) => void
  onRemoveFile: (fieldName: string) => void
}

export default function FileDropzoneField({
  field,
  label,
  uploaded,
  isUploading,
  isDragging,
  errorMessage,
  onDragStateChange,
  onUploadFile,
  onRemoveFile,
}: FileDropzoneFieldProps) {
  const presetLabel = getFilePresetLabel(field.allowedPreset)
  const constraintText = getFileConstraintText(field.maxSizeMB, field.maxFiles)

  return (
    <div className="form-group public-file-dropzone">
      <label className="form-label">
        {label}
        {field.required ? ' *' : ''}
      </label>

      {uploaded ? (
        <div
          className="public-file-dropzone-box"
          style={{
            borderStyle: 'solid',
            borderColor: 'var(--text-primary, #000)',
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <div className="public-file-dropzone-icon" style={{ margin: 0, flexShrink: 0 }} aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" style={{ width: 24, height: 24 }}>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 600, fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {uploaded.filename}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>
                {(uploaded.size / 1024).toFixed(0)} KB • {uploaded.mime}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRemoveFile(field.name)}
            className="submit-btn submit-btn-secondary"
            style={{ padding: '6px 14px', fontSize: '12px', flexShrink: 0, width: 'auto' }}
          >
            Hapus
          </button>
        </div>
      ) : (
        <div
          className={`public-file-dropzone-box ${isDragging ? 'is-dragging' : ''}`}
          role="region"
          aria-label={label}
          onDragOver={(e) => {
            e.preventDefault()
            onDragStateChange(field.id)
          }}
          onDragLeave={(e) => {
            e.preventDefault()
            onDragStateChange(null)
          }}
          onDrop={(e) => {
            e.preventDefault()
            onDragStateChange(null)
            const f = e.dataTransfer.files?.[0]
            if (f) onUploadFile(field, f)
          }}
        >
          <input
            type="file"
            id={`file-input-${field.id}`}
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) onUploadFile(field, f)
              e.target.value = ''
            }}
          />
          <div className="public-file-dropzone-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
          </div>
          <div className="public-file-dropzone-label">{presetLabel}</div>
          <div className="public-file-dropzone-constraints">{constraintText}</div>
          <button
            type="button"
            className="public-file-dropzone-btn"
            disabled={isUploading}
            onClick={() => {
              const el = document.getElementById(`file-input-${field.id}`) as HTMLInputElement | null
              el?.click()
            }}
            style={{ pointerEvents: 'auto', cursor: isUploading ? 'not-allowed' : 'pointer' }}
          >
            {isUploading ? 'Mengunggah...' : 'Pilih Berkas'}
          </button>
          <div className="public-file-dropzone-notice">
            {isUploading ? 'Sedang mengunggah berkas...' : 'Pengunggahan berkas aktif pada pengisian formulir'}
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="field-error" style={{ marginTop: '6px' }}>{errorMessage}</div>
      )}
    </div>
  )
}

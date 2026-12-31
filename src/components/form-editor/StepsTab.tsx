'use client'

import { fieldTypeLabels, type AdminFormDetail } from '@/components/form-editor/types'

interface StepsTabProps {
  form: AdminFormDetail
  showOutline: boolean
  highlightedFieldId: string | null
  emptyStepErrorIds: ReadonlySet<string>
  onToggleOutline: () => void
  onAutoSplit: () => void
  onCombineAll: () => void
  onAddPage: () => void
  onRemovePage: (pageId: string) => void
  onJumpToField: (fieldId: string, pageId: string) => void
  getStepFieldCount: (pageId: string) => number
}

export default function StepsTab({
  form,
  showOutline,
  highlightedFieldId,
  emptyStepErrorIds,
  onToggleOutline,
  onAutoSplit,
  onCombineAll,
  onAddPage,
  onRemovePage,
  onJumpToField,
  getStepFieldCount,
}: StepsTabProps) {
  return (
    <section
      id="editor-tab-steps"
      role="tabpanel"
      className="admin-builder-panel editorial-form-editor-panel editorial-form-editor-structure-panel"
    >
      <h2>Langkah &amp; Alur</h2>
      <p className="editorial-form-editor-section-note">
        Kelompokkan pertanyaan menjadi beberapa langkah dan lihat peta navigasi lengkap formulir.
      </p>

      <div className="admin-builder-pages-panel">
        <div className="admin-builder-pages-head">
          <div>
            <h3>Langkah Form</h3>
            <p>Kelompokkan pertanyaan per langkah. Setiap langkah harus memiliki minimal satu field.</p>
          </div>
          <div className="admin-builder-pages-actions">
            <button
              type="button"
              onClick={onAutoSplit}
              className="admin-secondary-btn"
              title="Pecah setiap pertanyaan ke langkahnya masing-masing secara berurutan"
              disabled={form.fields.length === 0}
            >
              Pecah 1 Pertanyaan / Langkah
            </button>
            <button
              type="button"
              onClick={onCombineAll}
              className="admin-secondary-btn"
              title="Gabungkan semua pertanyaan ke dalam 1 langkah tunggal"
              disabled={form.pages.length <= 1}
            >
              Gabungkan ke 1 Langkah
            </button>
            <button
              type="button"
              onClick={onAddPage}
              className="admin-secondary-btn admin-builder-add-btn"
            >
              + Tambah Langkah
            </button>
          </div>
        </div>
        <div className="admin-builder-page-list">
          {form.pages.map((page, index) => {
            const count = getStepFieldCount(page.id)
            const hasStepError = count === 0 && emptyStepErrorIds.has(page.id)
            return (
              <div
                key={page.id}
                className={`admin-builder-page-card ${hasStepError ? 'admin-builder-card-invalid' : ''}`}
              >
                <div className="admin-builder-page-card-head">
                  <strong>Langkah {index + 1}</strong>
                  <button
                    type="button"
                    onClick={() => onRemovePage(page.id)}
                    className="admin-builder-icon-btn danger"
                    disabled={form.pages.length <= 1}
                    aria-label={`Hapus Langkah ${index + 1}`}
                  >
                    ✕
                  </button>
                </div>
                <small>{count} field pada langkah ini.</small>
                {count === 0 && (
                  <small className="admin-builder-warning-text">
                    Langkah kosong tidak bisa disimpan. Tambahkan field atau pindahkan field ke langkah ini.
                  </small>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="admin-outline-panel">
        <div
          className="admin-outline-header"
          onClick={onToggleOutline}
          role="button"
          tabIndex={0}
          aria-expanded={showOutline}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onToggleOutline()
            }
          }}
        >
          <div className="admin-outline-header-left">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="8" y1="6" x2="21" y2="6" />
              <line x1="8" y1="12" x2="21" y2="12" />
              <line x1="8" y1="18" x2="21" y2="18" />
              <line x1="3" y1="6" x2="3.01" y2="6" />
              <line x1="3" y1="12" x2="3.01" y2="12" />
              <line x1="3" y1="18" x2="3.01" y2="18" />
            </svg>
            <strong>Peta Navigasi Formulir (Outline)</strong>
            <small>({form.fields.length} pertanyaan)</small>
          </div>
          <span className={`admin-builder-chevron ${showOutline ? '' : 'collapsed'}`}>▼</span>
        </div>

        {showOutline && (
          <div className="admin-outline-body">
            {form.pages.map((page, pageIdx) => {
              const stepFields = form.fields.filter((f) => f.pageId === page.id)
              return (
                <div key={page.id} className="admin-outline-step-group">
                  <div className="admin-outline-step-title">
                    <span>{`Langkah ${pageIdx + 1}`}</span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--ledger-muted)' }}>({stepFields.length} field)</span>
                  </div>
                  {stepFields.length === 0 ? (
                    <small style={{ color: 'var(--ledger-muted)', paddingLeft: '8px', fontStyle: 'italic' }}>
                      Belum ada field di langkah ini
                    </small>
                  ) : (
                    <div className="admin-outline-list">
                      {stepFields.map((f) => {
                        const globalIdx = form.fields.findIndex((item) => item.id === f.id)
                        return (
                          <button
                            key={f.id}
                            type="button"
                            className={`admin-outline-item ${highlightedFieldId === f.id ? 'active' : ''}`}
                            onClick={() => onJumpToField(f.id, f.pageId)}
                          >
                            <span className="admin-outline-item-index">#{globalIdx + 1}</span>
                            <span className="admin-outline-item-label">{f.label || f.name || 'Pertanyaan tanpa label'}</span>
                            <span className="admin-outline-item-type">{fieldTypeLabels[f.type]}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

'use client'

import {
  getFileConstraintText,
  getFilePresetShortLabel,
} from '@/lib/admin-form-preview'
import {
  CONDITIONAL_ROUTE_SUBMIT,
  createOptionsForType,
  fieldTypeLabels,
  fieldTypeOptions,
  type AdminFormDetail,
  type EditableField,
} from '@/components/form-editor/types'

interface FieldCardProps {
  form: AdminFormDetail
  field: EditableField
  globalIndex: number
  fieldReactKey: string
  isCollapsed: boolean
  isHighlighted: boolean
  isAdvancedExpanded: boolean
  fieldError?: string
  usesQuizScoring: boolean
  expandedRouteKeys: ReadonlySet<string>
  bulkFieldId: string | null
  bulkText: string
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

export default function FieldCard({
  form,
  field,
  globalIndex,
  fieldReactKey,
  isCollapsed,
  isHighlighted,
  isAdvancedExpanded,
  fieldError,
  usesQuizScoring,
  expandedRouteKeys,
  bulkFieldId,
  bulkText,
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
}: FieldCardProps) {
  return (
    <div
      id={`field-card-${field.id}`}
      className={`admin-builder-card ${isCollapsed ? 'collapsed' : ''} ${isHighlighted ? 'admin-builder-card-highlight' : ''} ${fieldError ? 'admin-builder-card-invalid' : ''}`}
    >
      <div
        className="admin-builder-card-head clickable"
        onClick={() => onToggleCollapse(field.id)}
        role="button"
        tabIndex={0}
        aria-expanded={!isCollapsed}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onToggleCollapse(field.id)
          }
        }}
      >
        <div className="admin-builder-card-head-left">
          <span className={`admin-builder-chevron ${isCollapsed ? 'collapsed' : ''}`} aria-hidden="true">
            ▼
          </span>
          <span className="admin-builder-card-index-pill">#{globalIndex + 1}</span>
          <div className="admin-builder-card-title-group">
            <strong className="admin-builder-card-title-text" title={field.label || field.name}>
              {field.label || field.name || 'Pertanyaan tanpa label'}
            </strong>
            <span className="admin-builder-pill type">{fieldTypeLabels[field.type]}</span>
            {field.required && <span className="admin-builder-pill required">Wajib</span>}
            {(field.type === 'radio' || field.type === 'select' || field.type === 'likert') && (
              <span className="admin-builder-pill meta">{field.options.length} Opsi</span>
            )}
            {field.type === 'file' && (
              <>
                <span className="admin-builder-pill meta">{getFilePresetShortLabel(field.allowedPreset)}</span>
                <span className="admin-builder-pill meta">{getFileConstraintText(field.maxSizeMB, field.maxFiles)}</span>
              </>
            )}
            {usesQuizScoring && field.type === 'radio' && (
              <span className="admin-builder-pill score">
                {field.options.find((o) => o.isCorrect) ? 'Kuis (1 Benar)' : 'Non-Skor'}
              </span>
            )}
          </div>
        </div>
        <div className="admin-builder-card-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => onMoveField(field.id, 'up')}
            className="admin-builder-icon-btn"
            disabled={globalIndex === 0}
            aria-label={`Pindahkan ${field.label || field.name} ke atas`}
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => onMoveField(field.id, 'down')}
            className="admin-builder-icon-btn"
            disabled={globalIndex === form.fields.length - 1}
            aria-label={`Pindahkan ${field.label || field.name} ke bawah`}
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => onDuplicateField(field.id)}
            className="admin-builder-icon-btn duplicate"
            title="Duplikasi pertanyaan ini"
            aria-label={`Duplikasi field ${field.label || field.name}`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => onRemoveField(field.id)}
            className="admin-builder-icon-btn danger"
            disabled={form.fields.length === 1}
            aria-label={`Hapus field ${field.label || field.name}`}
          >
            ✕
          </button>
        </div>
      </div>

      {isCollapsed && fieldError && (
        <p className="admin-builder-field-error" role="alert">{fieldError}</p>
      )}

      {!isCollapsed && (
        <div className="admin-builder-card-body">
          {fieldError && (
            <p className="admin-builder-field-error" role="alert">{fieldError}</p>
          )}

          <div className="admin-builder-field-grid">
            <label className="admin-builder-field admin-builder-field-main">
              <span>{field.type === 'checkbox' ? 'Pernyataan Persetujuan / Disclaimer' : 'Label Pertanyaan'}</span>
              {field.type === 'checkbox' ? (
                <textarea
                  ref={(el) => onLabelInputRef(field.id, el)}
                  value={field.label}
                  onChange={(e) => onUpdateField(field.id, { label: e.target.value })}
                  className="admin-builder-input"
                  rows={3}
                  placeholder="Contoh: Saya memahami bahwa pembentukan atau pelengkapan tim bergantung pada ketersediaan peserta dan tidak dijamin oleh panitia."
                  style={{ resize: 'vertical', minHeight: '68px', lineHeight: 1.5 }}
                />
              ) : (
                <input
                  ref={(el) => onLabelInputRef(field.id, el)}
                  value={field.label}
                  onChange={(e) => onUpdateField(field.id, { label: e.target.value })}
                  className="admin-builder-input"
                  placeholder="Tulis teks pertanyaan di sini..."
                />
              )}
            </label>

            <label className="admin-builder-field">
              <span>Tipe Field</span>
              <select
                value={field.type}
                onChange={(e) => {
                  const newType = e.target.value as EditableField['type']
                  onUpdateField(field.id, {
                    type: newType,
                    options: createOptionsForType(newType, field.options),
                    placeholder: newType === 'signature'
                      || newType === 'radio'
                      || newType === 'select'
                      || newType === 'likert'
                      || newType === 'checkbox'
                      || newType === 'file'
                      ? ''
                      : field.placeholder,
                    maxSizeMB: newType === 'file' ? (field.maxSizeMB ?? 5) : field.maxSizeMB,
                    allowedPreset: newType === 'file' ? (field.allowedPreset ?? 'images_and_pdf') : field.allowedPreset,
                    maxFiles: newType === 'file' ? (field.maxFiles ?? 1) : field.maxFiles,
                  })
                }}
                className="admin-builder-select"
              >
                {fieldTypeOptions.map((type) => (
                  <option key={type} value={type}>{fieldTypeLabels[type]}</option>
                ))}
              </select>
            </label>

            <label className="admin-builder-field">
              <span>Langkah</span>
              <select
                value={field.pageId}
                onChange={(e) => onUpdateField(field.id, { pageId: e.target.value })}
                className="admin-builder-select"
              >
                {form.pages.map((page, pageIndex) => (
                  <option key={page.id} value={page.id}>{`Langkah ${pageIndex + 1}`}</option>
                ))}
              </select>
            </label>
          </div>

          {(field.type === 'text' || field.type === 'textarea') && (
            <>
              <label className="admin-builder-field">
                <span>Placeholder</span>
                <input
                  value={field.placeholder}
                  onChange={(e) => onUpdateField(field.id, { placeholder: e.target.value })}
                  className="admin-builder-input"
                />
              </label>
              <div className="admin-builder-advanced-wrap">
                <button
                  type="button"
                  className="admin-builder-disclosure-btn"
                  aria-expanded={isAdvancedExpanded}
                  onClick={() => onToggleAdvanced(fieldReactKey)}
                >
                  {isAdvancedExpanded ? '▾ Sembunyikan opsi lanjutan' : '▸ Opsi lanjutan'}
                  {field.copyFromFieldId ? ' (Salin aktif)' : ''}
                </button>
                {isAdvancedExpanded && (
                  <div className="admin-builder-field admin-builder-advanced-panel">
                    <label>
                      <span>Salin dari Pertanyaan Lain (Opsional)</span>
                      <p className="admin-builder-option-helper">
                        Responden akan melihat kotak centang &quot;Sama dengan...&quot; untuk mengisi otomatis nilai dari pertanyaan yang dipilih.
                      </p>
                      <select
                        value={field.copyFromFieldId ?? ''}
                        onChange={(e) => {
                          onUpdateField(field.id, {
                            copyFromFieldId: e.target.value || undefined,
                          })
                        }}
                        className="admin-builder-select"
                      >
                        <option value="">-- Tidak ada (diisi manual) --</option>
                        {form.fields
                          .filter((other) => other.id !== field.id)
                          .map((other, otherIdx) => (
                            <option key={other.id} value={other.id}>
                              {other.label.trim() ? other.label : `Pertanyaan ${otherIdx + 1}`} ({fieldTypeLabels[other.type] || other.type})
                            </option>
                          ))}
                      </select>
                    </label>
                    {field.copyFromFieldId && (
                      <label style={{ marginTop: '0.5rem', display: 'block' }}>
                        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                          Label Checkbox Kustom (Opsional)
                        </span>
                        <input
                          value={field.copyFromLabel ?? ''}
                          placeholder={(() => {
                            const src = form.fields.find((f) => f.id === field.copyFromFieldId)
                            return src?.label ? `Sama dengan ${src.label}` : 'Sama dengan pertanyaan sebelumnya'
                          })()}
                          onChange={(e) => onUpdateField(field.id, { copyFromLabel: e.target.value })}
                          className="admin-builder-input"
                        />
                      </label>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {(field.type === 'radio' || field.type === 'select' || field.type === 'likert') && (
            <div className="admin-builder-field">
              <span>Opsi</span>
              {(field.type === 'radio' || field.type === 'select') && form.pages.length > 1 && (
                <p className="admin-builder-option-helper">
                  Menu branching ada di bawah setiap opsi. Arah perpindahan hanya bisa maju ke langkah berikutnya, ke langkah tertentu, atau langsung submit.
                </p>
              )}
              <div className="admin-builder-option-list">
                {field.options.map((option, optionIndex) => {
                  const branchTargetPages = (field.type === 'radio' || field.type === 'select')
                    ? getBranchTargetPages(field.pageId)
                    : []
                  const nextPageId = option.nextPageId === CONDITIONAL_ROUTE_SUBMIT
                    || branchTargetPages.some((page) => page.id === option.nextPageId)
                    ? option.nextPageId ?? ''
                    : ''
                  const routeSummary = nextPageId === CONDITIONAL_ROUTE_SUBMIT
                    ? 'Setelah dipilih, form langsung dikirim.'
                    : nextPageId
                      ? `Setelah dipilih, langsung lompat ke ${getStepLabel(nextPageId)}.`
                      : branchTargetPages.length > 0
                        ? `Setelah dipilih, lanjut otomatis ke ${getStepLabel(branchTargetPages[0].id)}.`
                        : 'Opsi ini berada di langkah terakhir, jadi alurnya akan lanjut ke submit form.'

                  const optionRouteKey = `${fieldReactKey}:${optionIndex}`
                  const canConfigureRoute = (field.type === 'radio' || field.type === 'select') && form.pages.length > 1
                  const showRouteControl = canConfigureRoute && (Boolean(nextPageId) || expandedRouteKeys.has(optionRouteKey))

                  return (
                    <div key={`${fieldReactKey}-option-${optionIndex}`} className="admin-builder-option-card">
                      <div className="admin-builder-option-row">
                        <input
                          ref={(el) => onOptionInputRef(optionRouteKey, el)}
                          value={option.label}
                          onChange={(e) => onUpdateOption(field.id, optionIndex, { label: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                              e.preventDefault()
                              onInsertOptionAfter(field.id, optionIndex, fieldReactKey)
                            }
                          }}
                          className="admin-builder-input"
                          placeholder={`Opsi ${optionIndex + 1} (Enter untuk tambah)`}
                        />
                        {usesQuizScoring && field.type === 'radio' && (
                          <label className="admin-builder-inline-checkbox">
                            <input
                              type="checkbox"
                              checked={option.isCorrect}
                              onChange={(e) => onUpdateOption(field.id, optionIndex, { isCorrect: e.target.checked })}
                            />
                            Benar
                          </label>
                        )}
                        {canConfigureRoute && (
                          <button
                            type="button"
                            onClick={() => onToggleRouteControl(optionRouteKey)}
                            className="admin-builder-disclosure-btn"
                            aria-expanded={showRouteControl}
                          >
                            {showRouteControl ? 'Tutup alur' : (nextPageId ? 'Alur aktif' : 'Alur lompat')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveOption(field.id, optionIndex)}
                          className="admin-builder-icon-btn danger"
                          disabled={field.options.length <= 1}
                          aria-label={`Hapus opsi ${option.label || `ke-${optionIndex + 1}`}`}
                        >
                          ✕
                        </button>
                      </div>
                      {showRouteControl && (
                        <div className="admin-builder-option-route">
                          <label className="admin-builder-field">
                            <span>Navigasi Setelah Opsi Ini Dipilih</span>
                            <select
                              value={nextPageId}
                              onChange={(e) => onUpdateOption(field.id, optionIndex, { nextPageId: e.target.value })}
                              className="admin-builder-select"
                            >
                              <option value="">{branchTargetPages.length > 0 ? 'Lanjut ke langkah berikutnya' : 'Ikuti alur default'}</option>
                              <option value={CONDITIONAL_ROUTE_SUBMIT}>Submit form</option>
                              {branchTargetPages.map((page) => (
                                <option key={page.id} value={page.id}>
                                  Lompat ke {getStepLabel(page.id)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <p className="admin-builder-option-summary">{routeSummary}</p>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              {bulkFieldId === field.id ? (
                <div className="admin-builder-bulk-input" style={{ marginTop: '12px', display: 'grid', gap: '8px' }}>
                  <textarea
                    rows={5}
                    value={bulkText}
                    onChange={(e) => onSetBulkField(field.id, e.target.value)}
                    className="admin-builder-input"
                    placeholder="Masukkan opsi baru, satu per baris (misal: Jawa Barat, Jawa Tengah, Jawa Timur)..."
                    style={{ width: '100%', minHeight: '120px', padding: '10px', fontSize: '0.875rem', fontFamily: 'inherit' }}
                  />
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => onSaveBulk(field.id, false)}
                      className="admin-btn secondary"
                      style={{ fontSize: '0.8rem', padding: '6px 12px' }}
                    >
                      + Tambah Opsi
                    </button>
                    <button
                      type="button"
                      onClick={() => onSaveBulk(field.id, true)}
                      className="admin-btn danger"
                      style={{ fontSize: '0.8rem', padding: '6px 12px' }}
                    >
                      Ganti Semua Opsi
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetBulkField(null, '')}
                      className="admin-link-btn"
                      style={{ marginLeft: 'auto', fontSize: '0.8rem' }}
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <div className="admin-builder-option-actions" style={{ display: 'flex', gap: '16px' }}>
                  <button type="button" onClick={() => onAddOption(field.id)} className="admin-link-btn">
                    + Tambah opsi
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetBulkField(field.id, '')}
                    className="admin-link-btn"
                    style={{ color: 'var(--ledger-secondary)' }}
                  >
                    + Bulk Input Opsi
                  </button>
                </div>
              )}
              <small style={{ marginTop: '8px', display: 'block' }}>
                {field.type === 'radio'
                  ? 'Tandai satu opsi benar untuk soal kuis. Jika tidak ada opsi yang ditandai benar, field radio diperlakukan sebagai evaluasi biasa. Untuk form multi-langkah, tiap opsi juga bisa diarahkan ke langkah berikutnya, ke langkah tertentu, atau langsung mengirim form.'
                  : field.type === 'select'
                    ? 'Untuk form multi-langkah, tiap opsi dropdown bisa diarahkan ke langkah berikutnya, ke langkah tertentu, atau langsung mengirim form.'
                    : 'Field Likert dapat diatur tingkatnya (misalnya 4 atau 5 pilihan). Anda bisa menambahkan atau menghapus tingkat/opsi, serta mengubah label tiap tingkat.'}
              </small>
            </div>
          )}

          {field.type === 'file' && (
            <div className="admin-builder-field-grid" style={{ marginTop: '0.5rem', marginBottom: '0.5rem' }}>
              <label className="admin-builder-field">
                <span>Format Berkas yang Diizinkan</span>
                <select
                  value={field.allowedPreset ?? 'images_and_pdf'}
                  onChange={(e) => onUpdateField(field.id, {
                    allowedPreset: e.target.value as EditableField['allowedPreset'],
                  })}
                  className="admin-builder-select"
                >
                  <option value="images_and_pdf">Gambar &amp; Dokumen PDF (PNG, JPG, WEBP, PDF)</option>
                  <option value="images">Gambar saja (PNG, JPG, WEBP)</option>
                  <option value="pdf">Dokumen PDF saja (PDF)</option>
                  <option value="all">Semua format didukung (Maks 50 MB)</option>
                </select>
              </label>

              <label className="admin-builder-field">
                <span>Ukuran Maksimal Berkas</span>
                <select
                  value={field.maxSizeMB ?? 5}
                  onChange={(e) => onUpdateField(field.id, { maxSizeMB: Number(e.target.value) })}
                  className="admin-builder-select"
                >
                  <option value={1}>1 MB</option>
                  <option value={2}>2 MB</option>
                  <option value={5}>5 MB (Standar)</option>
                  <option value={10}>10 MB</option>
                  <option value={25}>25 MB</option>
                  <option value={50}>50 MB (Maksimal)</option>
                </select>
              </label>

              <label className="admin-builder-field">
                <span>Jumlah Maksimal Berkas</span>
                <select
                  value={field.maxFiles ?? 1}
                  onChange={(e) => onUpdateField(field.id, { maxFiles: Number(e.target.value) })}
                  className="admin-builder-select"
                >
                  <option value={1}>1 berkas</option>
                  <option value={2}>2 berkas</option>
                  <option value={3}>3 berkas</option>
                  <option value={4}>4 berkas</option>
                  <option value={5}>5 berkas</option>
                </select>
              </label>

              <div style={{ gridColumn: '1 / -1' }}>
                <p className="admin-builder-option-helper" style={{ margin: '4px 0 0 0' }}>
                  Berkas yang diunggah responden akan disimpan secara aman di penyimpanan objek privat. Batas maksimal ukuran berkas sistem adalah 50 MB.
                </p>
              </div>
            </div>
          )}

          <label className="admin-builder-checkbox">
            <input
              type="checkbox"
              checked={field.required}
              onChange={(e) => onUpdateField(field.id, { required: e.target.checked })}
            />
            {field.type === 'checkbox'
              ? 'Wajib disetujui (formulir tidak dapat dikirim sebelum dicentang)'
              : 'Wajib diisi'}
          </label>
          {field.type === 'checkbox' && (
            <p className="admin-builder-option-helper" style={{ margin: '4px 0 0 0' }}>
              Responden akan melihat kotak centang khusus dengan pernyataan persetujuan ini pada formulir publik.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

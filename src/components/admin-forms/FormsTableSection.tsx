'use client'

import Link from 'next/link'
import { getAdminFormModeLabel, getAdminFormStatusLabel } from '@/lib/admin-display'
import { getDeleteDisabledReason } from '@/lib/form-delete-utils'
import {
  closeDetailsMenu,
  dateTimeFormatter,
  getPublicFormPath,
  numberFormatter,
  type AdminFormListItem,
} from '@/components/admin-forms/types'

interface FormsTableSectionProps {
  loading: boolean
  loadError: string | null
  forms: AdminFormListItem[]
  filteredForms: AdminFormListItem[]
  tableSummary: string
  search: string
  statusFilter: 'all' | AdminFormListItem['status']
  copiedSlug: string | null
  duplicatingId: string | null
  deletingId: string | null
  duplicateLabel: string
  onSearchChange: (val: string) => void
  onStatusFilterChange: (val: 'all' | AdminFormListItem['status']) => void
  onResetFilters: () => void
  onRetry: () => void
  onOpenCreate: () => void
  onCopyPublicUrl: (form: AdminFormListItem) => void
  onShareWhatsApp: (form: AdminFormListItem) => void
  onShareX: (form: AdminFormListItem) => void
  onShareThreads: (form: AdminFormListItem) => void
  onDuplicate: (form: AdminFormListItem) => void
  onDelete: (form: AdminFormListItem) => void
}

export default function FormsTableSection({
  loading,
  loadError,
  forms,
  filteredForms,
  tableSummary,
  search,
  statusFilter,
  copiedSlug,
  duplicatingId,
  deletingId,
  duplicateLabel,
  onSearchChange,
  onStatusFilterChange,
  onResetFilters,
  onRetry,
  onOpenCreate,
  onCopyPublicUrl,
  onShareWhatsApp,
  onShareX,
  onShareThreads,
  onDuplicate,
  onDelete,
}: FormsTableSectionProps) {
  return (
    <section className="forms-dashboard-panel forms-dashboard-table-panel" id="forms-dashboard-table">
      <div className="forms-dashboard-panel-header">
        <div>
          <p className="forms-dashboard-overline">Daftar Form</p>
          <h2>Daftar Form</h2>
          <p>{tableSummary}</p>
        </div>

        <div className="forms-dashboard-panel-controls">
          <label className="forms-dashboard-search" aria-label="Cari form">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Cari judul, slug, atau deskripsi..."
            />
          </label>

          <label className="forms-dashboard-select-wrap" aria-label="Filter status">
            <select
              value={statusFilter}
              onChange={(event) => onStatusFilterChange(event.target.value as 'all' | AdminFormListItem['status'])}
              className="forms-dashboard-select"
            >
              <option value="all">Semua status</option>
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Publik</option>
              <option value="ARCHIVED">Arsip</option>
            </select>
          </label>
        </div>
      </div>

      {loading ? (
        <div className="forms-dashboard-table-wrap forms-dashboard-table-wrap-compact">
          <table className="forms-dashboard-table forms-dashboard-table-compact">
            <thead>
              <tr>
                <th scope="col">Judul &amp; Deskripsi</th>
                <th scope="col">Status</th>
                <th scope="col">Mode</th>
                <th scope="col">Kiriman</th>
                <th scope="col">Diperbarui</th>
                <th scope="col">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 5 }).map((_, index) => (
                <tr key={index}>
                  <td data-label="Judul & Deskripsi">
                    <div className="admin-skeleton-line" style={{ width: '60%', height: '18px', marginBottom: '8px' }} />
                    <div className="admin-skeleton-line short" style={{ marginBottom: '8px' }} />
                    <div className="admin-skeleton-line" style={{ width: '25%', height: '12px' }} />
                  </td>
                  <td data-label="Status"><div className="admin-skeleton-badge" /></td>
                  <td data-label="Mode"><div className="admin-skeleton-badge" style={{ width: '70px' }} /></td>
                  <td data-label="Kiriman"><div className="admin-skeleton-line short" style={{ height: '24px', width: '40px' }} /></td>
                  <td data-label="Diperbarui"><div className="admin-skeleton-line medium" /></td>
                  <td data-label="Aksi">
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                      <div className="admin-skeleton-line" style={{ width: '50px', height: '32px', borderRadius: '999px' }} />
                      <div className="admin-skeleton-line" style={{ width: '80px', height: '32px', borderRadius: '999px' }} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : loadError ? (
        <div className="forms-dashboard-empty-state" role="alert">
          <h3>Gagal Memuat Daftar Formulir</h3>
          <p>{loadError}</p>
          <div className="admin-empty-state-actions">
            <button type="button" className="forms-dashboard-primary-button" onClick={onRetry}>
              Coba Lagi
            </button>
          </div>
        </div>
      ) : forms.length === 0 ? (
        <div className="forms-dashboard-empty-state">
          <div className="admin-empty-icon-wrap" aria-hidden="true">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="12" y1="18" x2="12" y2="12" />
              <line x1="9" y1="15" x2="15" y2="15" />
            </svg>
          </div>
          <h3>Belum Ada Formulir</h3>
          <p>Mulai buat formulir pertama Anda untuk mengumpulkan respons survei, pendaftaran acara, atau kuis interaktif.</p>
          <div className="admin-empty-state-actions">
            <button type="button" className="forms-dashboard-primary-button" onClick={onOpenCreate}>
              <span>+</span>
              <span>Buat Formulir Baru</span>
            </button>
          </div>
        </div>
      ) : filteredForms.length === 0 ? (
        <div className="forms-dashboard-empty-state">
          <div className="admin-empty-icon-wrap" aria-hidden="true">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
              <line x1="8" y1="11" x2="14" y2="11" />
            </svg>
          </div>
          <h3>Tidak Ada Form yang Cocok</h3>
          <p>Tidak ditemukan formulir dengan kata kunci atau filter status tersebut. Ubah kata kunci pencarian atau reset filter.</p>
          <div className="admin-empty-state-actions">
            <button type="button" className="forms-dashboard-secondary-button" onClick={onResetFilters}>
              Reset Filter &amp; Pencarian
            </button>
          </div>
        </div>
      ) : (
        <div className="forms-dashboard-table-wrap forms-dashboard-table-wrap-compact">
          <table className="forms-dashboard-table forms-dashboard-table-compact">
            <thead>
              <tr>
                <th scope="col">Judul &amp; Deskripsi</th>
                <th scope="col">Status</th>
                <th scope="col">Mode</th>
                <th scope="col">Kiriman</th>
                <th scope="col">Diperbarui</th>
                <th scope="col">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredForms.map((form) => {
                const publicFormPath = getPublicFormPath(form)
                const deleteDisabledReason = getDeleteDisabledReason(form)
                const isDeleting = deletingId === form.id
                const updatedAtLabel = dateTimeFormatter.format(new Date(form.updatedAt))

                return (
                  <tr key={form.id}>
                    <td data-label="Judul & Deskripsi">
                      <div className="forms-dashboard-table-title">{form.title}</div>
                      <div className="forms-dashboard-table-subtitle">
                        {form.description || 'Belum ada deskripsi untuk form ini.'}
                      </div>
                      <div className="forms-dashboard-table-meta">
                        <code>{form.slug}</code>
                        {publicFormPath && <span>{publicFormPath}</span>}
                      </div>
                      <dl className="forms-dashboard-table-overview">
                        <div>
                          <dt>Status</dt>
                          <dd>
                            <span className={`forms-dashboard-status-chip ${form.status.toLowerCase()}`}>
                              {getAdminFormStatusLabel(form.status)}
                            </span>
                          </dd>
                        </div>
                        <div>
                          <dt>Mode</dt>
                          <dd><span className="forms-dashboard-mode-chip">{getAdminFormModeLabel(form.mode)}</span></dd>
                        </div>
                        <div>
                          <dt>Kiriman</dt>
                          <dd>{numberFormatter.format(form.submissionCount)}</dd>
                        </div>
                        <div>
                          <dt>Diperbarui</dt>
                          <dd>{updatedAtLabel}</dd>
                        </div>
                      </dl>
                    </td>
                    <td data-label="Status">
                      <span className={`forms-dashboard-status-chip ${form.status.toLowerCase()}`}>
                        {getAdminFormStatusLabel(form.status)}
                      </span>
                    </td>
                    <td data-label="Mode">
                      <span className="forms-dashboard-mode-chip">{getAdminFormModeLabel(form.mode)}</span>
                    </td>
                    <td data-label="Kiriman" className="forms-dashboard-table-number">
                      {numberFormatter.format(form.submissionCount)}
                    </td>
                    <td data-label="Diperbarui">{updatedAtLabel}</td>
                    <td data-label="Aksi">
                      <div className="forms-dashboard-row-actions forms-dashboard-row-actions-primary">
                        <Link href={`/admin/forms/${form.id}`} className="forms-dashboard-action-link">Edit</Link>
                        <Link href={`/admin/forms/${form.id}/submissions`} className="forms-dashboard-action-link">Lihat Kiriman</Link>
                        {publicFormPath && (
                          <details className="forms-dashboard-share-menu">
                            <summary className="forms-dashboard-action-link">Bagikan</summary>
                            <div className="forms-dashboard-share-panel">
                              <button type="button" className="forms-dashboard-share-link" onClick={() => onShareWhatsApp(form)}>WhatsApp</button>
                              <button type="button" className="forms-dashboard-share-link" onClick={() => onShareX(form)}>X</button>
                              <button type="button" className="forms-dashboard-share-link" onClick={() => onShareThreads(form)}>Threads</button>
                              <Link
                                href={publicFormPath}
                                className="forms-dashboard-share-link"
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(event) => closeDetailsMenu(event.currentTarget.closest('details'))}
                              >
                                Buka form publik
                              </Link>
                            </div>
                          </details>
                        )}
                      </div>
                      <div className="forms-dashboard-row-actions forms-dashboard-row-actions-secondary">
                        <details className="forms-dashboard-share-menu forms-dashboard-more-menu">
                          <summary className="forms-dashboard-action-link forms-dashboard-action-link-subtle">Lainnya</summary>
                          <div className="forms-dashboard-share-panel forms-dashboard-more-panel">
                            <Link
                              href={`/admin/forms/${form.id}/analytics`}
                              className="forms-dashboard-share-link"
                              onClick={(event) => closeDetailsMenu(event.currentTarget.closest('details'))}
                            >
                              Lihat analitik
                            </Link>
                            <Link
                              href={`/admin/forms/${form.id}/preview`}
                              className="forms-dashboard-share-link"
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(event) => closeDetailsMenu(event.currentTarget.closest('details'))}
                            >
                              Preview desktop
                            </Link>
                            <Link
                              href={`/admin/forms/${form.id}/preview?device=mobile`}
                              className="forms-dashboard-share-link"
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(event) => closeDetailsMenu(event.currentTarget.closest('details'))}
                            >
                              Preview mobile
                            </Link>
                            {publicFormPath && (
                              <button type="button" className="forms-dashboard-share-link" onClick={() => onCopyPublicUrl(form)}>
                                {copiedSlug === form.slug ? 'Tersalin' : 'Salin link'}
                              </button>
                            )}
                            <button
                              type="button"
                              className="forms-dashboard-share-link"
                              onClick={(event) => {
                                closeDetailsMenu(event.currentTarget.closest('details'))
                                onDuplicate(form)
                              }}
                              disabled={duplicatingId !== null}
                            >
                              {duplicatingId === form.id ? 'Menduplikasi...' : duplicateLabel}
                            </button>
                            <button
                              type="button"
                              className="forms-dashboard-share-link danger"
                              onClick={() => onDelete(form)}
                              disabled={deletingId !== null || !!deleteDisabledReason}
                              title={deleteDisabledReason ?? 'Hapus form ini secara permanen'}
                            >
                              {isDeleting ? 'Menghapus...' : 'Hapus'}
                            </button>
                          </div>
                        </details>
                      </div>
                      {deleteDisabledReason && (
                        <p className="forms-dashboard-row-note">{deleteDisabledReason}</p>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

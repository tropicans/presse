'use client'

import Link from 'next/link'
import FormLogo from '@/components/FormLogo'
import { numberFormatter } from '@/components/form-submissions/helpers'

interface SubmissionsTopbarProps {
  formId: string
  minimal?: boolean
  hasFileFields?: boolean
  filteredItems?: number
  exportPageSize?: number
  exportPages?: number
  exporting?: boolean
  exportingPage?: number | null
  exportingZip?: boolean
  onExport?: (e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>, pageNum: number) => void
  onExportZip?: () => void
}

export default function SubmissionsTopbar({
  formId,
  minimal = false,
  hasFileFields = false,
  filteredItems = 0,
  exportPageSize = 500,
  exportPages = 1,
  exporting = false,
  exportingPage = null,
  exportingZip = false,
  onExport,
  onExportZip,
}: SubmissionsTopbarProps) {
  return (
    <header className="editorial-form-editor-topbar">
      <div className="editorial-form-editor-topbar-left">
        <div className="forms-dashboard-brand">
          <FormLogo size="sm" />
          <div>
            <strong>Form</strong>
            <span>Hasil Form</span>
          </div>
        </div>

        <div className="editorial-form-editor-divider" aria-hidden="true" />

        <Link href="/admin/forms" className="editorial-form-editor-backlink">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span>Kembali ke Formulir</span>
        </Link>
      </div>

      <div className="editorial-form-editor-topbar-actions">
        {!minimal && (
          <Link href={`/admin/forms/${formId}/analytics`} className="editorial-form-editor-ghost-btn">
            Analitik Respon
          </Link>
        )}
        <Link href={`/admin/forms/${formId}`} className="editorial-form-editor-ghost-btn">
          Edit Formulir
        </Link>

        {!minimal && hasFileFields && onExportZip && (
          <button
            type="button"
            disabled={exportingZip}
            onClick={onExportZip}
            className="editorial-form-editor-ghost-btn"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            title="Unduh seluruh file lampiran peserta dalam satu arsip ZIP"
          >
            {exportingZip ? (
              <>
                <span className="spinner" />
                <span>Mengunduh ZIP...</span>
              </>
            ) : (
              <>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>Download Berkas (ZIP)</span>
              </>
            )}
          </button>
        )}

        {!minimal && onExport && (
          exportPages === 1 ? (
            <button
              type="button"
              disabled={exporting}
              onClick={(e) => onExport(e, 1)}
              className="editorial-form-editor-primary-btn"
            >
              {exporting ? (
                <>
                  <span className="spinner" />
                  <span>Mengunduh...</span>
                </>
              ) : (
                'Download All Excel'
              )}
            </button>
          ) : (
            <details className="forms-dashboard-share-menu">
              <summary className="editorial-form-editor-primary-btn">
                {exporting ? (
                  <>
                    <span className="spinner" />
                    <span>Mengunduh Part {exportingPage}...</span>
                  </>
                ) : (
                  'Download Excel'
                )}
              </summary>
              <div className="forms-dashboard-share-panel">
                {Array.from({ length: exportPages }, (_, index) => {
                  const exportPage = index + 1
                  const start = (index * exportPageSize) + 1
                  const end = Math.min(exportPage * exportPageSize, filteredItems)

                  return (
                    <button
                      key={exportPage}
                      type="button"
                      disabled={exporting}
                      onClick={(e) => {
                        onExport(e, exportPage)
                        const details = e.currentTarget.closest('details')
                        if (details) details.open = false
                      }}
                      className="forms-dashboard-share-link"
                      style={{ border: 'none', background: 'none', width: '100%', textAlign: 'left', padding: '10px 14px', borderRadius: '12px' }}
                    >
                      Part {numberFormatter.format(exportPage)} ({numberFormatter.format(start)}-{numberFormatter.format(end)})
                    </button>
                  )
                })}
              </div>
            </details>
          )
        )}
      </div>
    </header>
  )
}

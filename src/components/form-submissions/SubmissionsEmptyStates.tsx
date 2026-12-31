'use client'

import Link from 'next/link'
import type { SubmissionData } from '@/components/form-submissions/types'

export function SubmissionsEmptyNoData({
  formId,
  form,
  copiedPublicUrl,
  onCopyPublicUrl,
}: {
  formId: string
  form: SubmissionData['form']
  copiedPublicUrl: boolean
  onCopyPublicUrl: () => void
}) {
  return (
    <div className="forms-dashboard-empty-state">
      <div className="admin-empty-icon-wrap" aria-hidden="true">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 12h-6l-2 3h-4l-2-3H2" />
          <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
        </svg>
      </div>
      <h3>Belum Ada Kiriman Masuk</h3>
      {form.status === 'PUBLISHED' ? (
        <>
          <p>
            Formulir ini sudah dipublikasikan tetapi belum menerima kiriman data. Bagikan tautan formulir kepada responden untuk mulai mengumpulkan tanggapan.
          </p>
          <div className="admin-empty-state-actions">
            <button
              type="button"
              className="forms-dashboard-primary-button"
              onClick={onCopyPublicUrl}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <span>{copiedPublicUrl ? 'Tautan Disalin!' : 'Salin Tautan Form'}</span>
            </button>
            <a
              href={`/f/${encodeURIComponent(form.slug)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="forms-dashboard-secondary-button"
            >
              <span>Buka Form Publik</span>
            </a>
          </div>
        </>
      ) : form.status === 'DRAFT' ? (
        <>
          <p>
            Formulir ini masih berstatus Draf dan belum dapat diakses oleh publik. Buka editor formulir untuk mempublikasikannya agar responden dapat mengisi.
          </p>
          <div className="admin-empty-state-actions">
            <Link href={`/admin/forms/${formId}`} className="forms-dashboard-primary-button">
              <span>Buka Form Editor</span>
            </Link>
          </div>
        </>
      ) : (
        <>
          <p>Formulir ini telah diarsipkan dan tidak lagi menerima kiriman data baru.</p>
          <div className="admin-empty-state-actions">
            <Link href={`/admin/forms/${formId}`} className="forms-dashboard-secondary-button">
              <span>Buka Form Editor</span>
            </Link>
          </div>
        </>
      )}
    </div>
  )
}

export function SubmissionsEmptyFiltered({ onReset }: { onReset: () => void }) {
  return (
    <div className="forms-dashboard-empty-state">
      <div className="admin-empty-icon-wrap" aria-hidden="true">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
          <line x1="8" y1="11" x2="14" y2="11" />
        </svg>
      </div>
      <h3>Tidak Ada Kiriman yang Cocok</h3>
      <p>Tidak ditemukan data kiriman yang sesuai dengan filter atau kata kunci saat ini.</p>
      <div className="admin-empty-state-actions">
        <button
          type="button"
          className="forms-dashboard-secondary-button"
          onClick={onReset}
        >
          Reset Semua Filter
        </button>
      </div>
    </div>
  )
}

'use client'

import Link from 'next/link'
import FormLogo from '@/components/FormLogo'
import type { AdminFormDetail } from '@/components/form-editor/types'

interface EditorTopbarProps {
  formId: string
  status: AdminFormDetail['status']
  isDirty: boolean
  saving: boolean
  publishLabel: string
  onLinkClick: (e: React.MouseEvent<HTMLAnchorElement>, href: string) => void
  onPreview: () => void
  onDiscard: () => void
  onSave: () => void
  onPublish: () => void
}

export default function EditorTopbar({
  formId,
  status,
  isDirty,
  saving,
  publishLabel,
  onLinkClick,
  onPreview,
  onDiscard,
  onSave,
  onPublish,
}: EditorTopbarProps) {
  return (
    <header className="editorial-form-editor-topbar">
      <div className="editorial-form-editor-topbar-left">
        <div className="forms-dashboard-brand">
          <FormLogo size="sm" />
          <div>
            <strong>Form</strong>
            <span>Ruang kerja penyusunan formulir</span>
          </div>
        </div>

        <div className="editorial-form-editor-divider" aria-hidden="true" />

        <Link href="/admin/forms" className="editorial-form-editor-backlink" onClick={(e) => onLinkClick(e, '/admin/forms')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span>Kembali ke daftar</span>
        </Link>
      </div>

      <div className="editorial-form-editor-topbar-actions">
        <button
          type="button"
          className="editorial-form-editor-ghost-btn"
          onClick={onPreview}
          title="Buka pratinjau form interaktif di tab baru"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span>Pratinjau Form</span>
        </button>
        <Link href={`/admin/forms/${formId}/submissions`} className="editorial-form-editor-ghost-btn" onClick={(e) => onLinkClick(e, `/admin/forms/${formId}/submissions`)}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
          <span>Lihat Kiriman</span>
        </Link>
        <button
          type="button"
          className="editorial-form-editor-ghost-btn"
          onClick={onDiscard}
          disabled={!isDirty || saving}
        >
          Batalkan
        </button>
        <button
          type="button"
          className={status === 'PUBLISHED' ? 'editorial-form-editor-primary-btn' : 'editorial-form-editor-ghost-btn'}
          onClick={onSave}
          disabled={saving}
          title="Simpan perubahan (Ctrl+S)"
        >
          {saving ? 'Menyimpan...' : 'Simpan'}
        </button>
        {status !== 'PUBLISHED' && (
          <button
            type="button"
            className="editorial-form-editor-primary-btn"
            onClick={onPublish}
            disabled={saving}
          >
            {publishLabel}
          </button>
        )}
      </div>
    </header>
  )
}

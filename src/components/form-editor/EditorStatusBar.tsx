'use client'

import Link from 'next/link'
import { getAdminFormStatusLabel } from '@/lib/admin-display'
import { canAutoSaveForm } from '@/lib/admin-form-editor-utils'
import type { AdminFormDetail } from '@/components/form-editor/types'

interface EditorStatusBarProps {
  form: AdminFormDetail
  isDirty: boolean
  saving: boolean
  onLinkClick: (e: React.MouseEvent<HTMLAnchorElement>, href: string) => void
}

export default function EditorStatusBar({
  form,
  isDirty,
  saving,
  onLinkClick,
}: EditorStatusBarProps) {
  return (
    <>
      <div className="editorial-form-editor-statusbar" aria-live="polite">
        <div className="editorial-form-editor-statusbar-info">
          <span className={`editorial-form-editor-status-dot ${isDirty ? 'dirty' : 'saved'}`} aria-hidden="true" />
          <div>
            <strong>{saving ? 'Menyimpan perubahan...' : isDirty ? 'Perubahan belum disimpan' : 'Semua perubahan tersimpan'}</strong>
            <span>
              {isDirty
                ? canAutoSaveForm(form)
                  ? 'Auto-save aktif. Tekan Ctrl+S untuk menyimpan segera.'
                  : 'Lengkapi judul, label pertanyaan, dan opsi agar auto-save aktif.'
                : 'Versi editor dan database tersinkronisasi.'}
            </span>
          </div>
        </div>
        <div className="editorial-form-editor-status-meta">
          <span className={`forms-dashboard-status-chip ${form.status.toLowerCase()}`}>{getAdminFormStatusLabel(form.status)}</span>
          <code>{form.slug}</code>
        </div>
      </div>

      <nav className="admin-breadcrumbs" aria-label="Breadcrumb">
        <Link href="/admin" className="admin-breadcrumb-link" onClick={(e) => onLinkClick(e, '/admin')}>Admin</Link>
        <span className="admin-breadcrumb-separator">/</span>
        <Link href="/admin/forms" className="admin-breadcrumb-link" onClick={(e) => onLinkClick(e, '/admin/forms')}>Formulir</Link>
        <span className="admin-breadcrumb-separator">/</span>
        <span className="admin-breadcrumb-current">{form.title || 'Form tanpa judul'}</span>
        <span className="admin-breadcrumb-separator">/</span>
        <span className="admin-breadcrumb-current muted">Editor</span>
      </nav>
    </>
  )
}

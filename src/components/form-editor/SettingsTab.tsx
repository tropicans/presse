'use client'

import Link from 'next/link'
import type { AdminFormDetail } from '@/components/form-editor/types'

interface SettingsTabProps {
  form: AdminFormDetail
  isDirty: boolean
  copied: boolean
  publicFormPath: string | null
  usesAttendanceMode: boolean
  usesQuizScoring: boolean
  onUpdateForm: (patch: Partial<AdminFormDetail>) => void
  onCopyPublicUrl: () => void
  onShareWhatsApp: () => void
  onShareX: () => void
  onShareThreads: () => void
}

function closeShareMenu(menu: HTMLDetailsElement | null) {
  if (menu) {
    menu.open = false
  }
}

export default function SettingsTab({
  form,
  isDirty,
  copied,
  publicFormPath,
  usesAttendanceMode,
  usesQuizScoring,
  onUpdateForm,
  onCopyPublicUrl,
  onShareWhatsApp,
  onShareX,
  onShareThreads,
}: SettingsTabProps) {
  return (
    <section
      id="editor-tab-settings"
      role="tabpanel"
      className="admin-builder-panel editorial-form-editor-panel editorial-form-editor-settings-panel"
    >
      <h2>Pengaturan &amp; Bagikan</h2>
      <p className="editorial-form-editor-section-note">
        Atur pesan selesai, status publikasi, mode penilaian, dan tautan publik formulir.
      </p>

      <label className="admin-builder-field">
        <span>Pesan sukses</span>
        <textarea
          value={form.successMessage ?? ''}
          onChange={(e) => onUpdateForm({ successMessage: e.target.value })}
          className="admin-builder-textarea"
          rows={3}
        />
      </label>

      <div className="admin-builder-field-grid">
        <label className="admin-builder-field">
          <span>Status</span>
          <select
            value={form.status}
            onChange={(e) => onUpdateForm({ status: e.target.value as AdminFormDetail['status'] })}
            className="admin-builder-select"
          >
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Publik</option>
            <option value="ARCHIVED">Arsip</option>
          </select>
        </label>

        <label className="admin-builder-field">
          <span>Mode</span>
          <select
            value={form.mode}
            onChange={(e) => onUpdateForm({ mode: e.target.value as AdminFormDetail['mode'] })}
            className="admin-builder-select"
          >
            <option value="STANDARD">Standar</option>
            <option value="QUIZ">QUIZ</option>
            <option value="ATTENDANCE">PRESENSI + QUIZ + EVALUASI</option>
          </select>
        </label>
      </div>
      <small>
        {usesAttendanceMode
          ? 'Mode ini ditujukan untuk form gabungan presensi, kuis, dan evaluasi dengan builder multi-langkah.'
          : 'Mode kuis atau standar tetap bisa memakai langkah dan branching sesuai kebutuhan.'}
      </small>

      {usesQuizScoring && (
        <label className="admin-builder-field">
          <span>Nilai lulus (%)</span>
          <input
            type="number"
            min={1}
            max={100}
            value={form.quizSettings.passingPercentage}
            onChange={(e) => onUpdateForm({
              quizSettings: {
                passingPercentage: Math.min(100, Math.max(1, Number(e.target.value) || 1)),
              },
            })}
            className="admin-builder-input admin-builder-points-input"
          />
          <small>Peserta dinyatakan lulus jika skornya mencapai persentase ini dari total nilai kuis.</small>
        </label>
      )}

      <div className="admin-builder-share-panel">
        <div className="admin-builder-share-head">
          <h3>Bagikan form</h3>
          <p>
            {publicFormPath
              ? 'Gunakan link ini untuk membagikan form ke pengisi.'
              : isDirty
                ? 'Simpan perubahan terlebih dahulu agar status publikasi aktif.'
                : 'Publikasikan form terlebih dahulu untuk mengaktifkan link publik.'}
          </p>
        </div>
        <div className="admin-builder-share-url">
          <code>{publicFormPath ?? '/f/{slug}'}</code>
        </div>
        <div className="admin-action-group">
          <button
            type="button"
            className="admin-link-btn admin-copy-btn"
            onClick={(event) => {
              onCopyPublicUrl()
              closeShareMenu(event.currentTarget.closest('details'))
            }}
            disabled={!publicFormPath}
          >
            {copied ? 'Tersalin' : 'Salin Link'}
          </button>
          {publicFormPath ? (
            <details className="admin-share-menu">
              <summary className="admin-link-btn admin-share-summary">
                Bagikan
              </summary>
              <div className="admin-share-menu-panel">
                <button
                  type="button"
                  className="admin-link-btn admin-share-btn whatsapp"
                  onClick={onShareWhatsApp}
                >
                  WhatsApp
                </button>
                <button
                  type="button"
                  className="admin-link-btn admin-share-btn x"
                  onClick={onShareX}
                >
                  X
                </button>
                <button
                  type="button"
                  className="admin-link-btn admin-share-btn threads"
                  onClick={onShareThreads}
                >
                  Threads
                </button>
                <Link
                  href={publicFormPath}
                  className="admin-link-btn"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Lihat form publik
                </Link>
              </div>
            </details>
          ) : (
            <button type="button" className="admin-link-btn admin-share-summary" disabled>
              Bagikan
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

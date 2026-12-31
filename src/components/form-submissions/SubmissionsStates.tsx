'use client'

import Link from 'next/link'
import SubmissionsTopbar from '@/components/form-submissions/SubmissionsTopbar'

export function SubmissionsSkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div className="submissions-dashboard-card-list">
      {Array.from({ length: count }).map((_, index) => (
        <article key={index} className="submissions-dashboard-card">
          <div className="submissions-dashboard-card-head">
            <div className="submissions-dashboard-primary-cell">
              <div className="admin-skeleton-line short" style={{ marginBottom: '6px' }} />
              <div className="admin-skeleton-line" style={{ width: '150px' }} />
            </div>
            <div className="submissions-dashboard-card-badges">
              <div className="admin-skeleton-line" style={{ width: '80px', height: '24px', borderRadius: '12px' }} />
            </div>
          </div>
          <div className="submissions-dashboard-answer-grid" style={{ marginTop: '16px' }}>
            {Array.from({ length: 3 }).map((_, fieldIdx) => (
              <div key={fieldIdx}>
                <div className="admin-skeleton-line short" style={{ marginBottom: '8px' }} />
                <div className="admin-skeleton-line" />
              </div>
            ))}
          </div>
        </article>
      ))}
    </div>
  )
}

export function SubmissionsLoadingState({ formId }: { formId: string }) {
  return (
    <div className="editorial-form-editor-shell">
      <SubmissionsTopbar formId={formId} minimal />

      <div className="editorial-form-editor-content submissions-dashboard-content">
        <div className="editorial-form-editor-statusbar" aria-live="polite">
          <div>
            <div className="admin-skeleton-line short" style={{ height: '14px', marginBottom: '8px' }} />
            <div className="admin-skeleton-line" style={{ width: '220px', height: '22px', marginBottom: '8px' }} />
            <div className="admin-skeleton-line medium" style={{ height: '14px' }} />
          </div>
          <div className="editorial-form-editor-status-meta">
            <div className="admin-skeleton-badge" />
            <div className="admin-skeleton-line short" style={{ width: '60px' }} />
          </div>
        </div>

        <nav className="admin-breadcrumbs" aria-label="Breadcrumb">
          <Link href="/admin" className="admin-breadcrumb-link">Admin</Link>
          <span className="admin-breadcrumb-separator">/</span>
          <Link href="/admin/forms" className="admin-breadcrumb-link">Formulir</Link>
          <span className="admin-breadcrumb-separator">/</span>
          <span className="admin-breadcrumb-current muted">Memuat...</span>
        </nav>

        <section className="forms-dashboard-stats" aria-label="Ringkasan kiriman">
          {Array.from({ length: 4 }).map((_, i) => (
            <article key={i} className="forms-dashboard-stat-card">
              <div className="forms-dashboard-stat-head">
                <div className="admin-skeleton-line short" style={{ width: '80px', height: '14px' }} />
              </div>
              <div className="admin-skeleton-line" style={{ width: '60px', height: '32px', margin: '8px 0' }} />
              <div className="admin-skeleton-line medium" style={{ height: '12px' }} />
            </article>
          ))}
        </section>

        <section className="forms-dashboard-panel forms-dashboard-table-panel">
          <div className="forms-dashboard-panel-header">
            <div>
              <div className="admin-skeleton-line short" style={{ width: '100px', height: '14px', marginBottom: '6px' }} />
              <div className="admin-skeleton-line" style={{ width: '160px', height: '24px' }} />
            </div>
          </div>
          <div className="forms-dashboard-table-wrap">
            <SubmissionsSkeletonCards count={4} />
          </div>
        </section>
      </div>
    </div>
  )
}

export function SubmissionsErrorState({ formId, error }: { formId: string; error: string | null }) {
  return (
    <div className="editorial-form-editor-shell">
      <SubmissionsTopbar formId={formId} minimal />

      <div className="editorial-form-editor-content submissions-dashboard-content">
        <nav className="admin-breadcrumbs" aria-label="Breadcrumb">
          <Link href="/admin" className="admin-breadcrumb-link">Admin</Link>
          <span className="admin-breadcrumb-separator">/</span>
          <Link href="/admin/forms" className="admin-breadcrumb-link">Formulir</Link>
          <span className="admin-breadcrumb-separator">/</span>
          <span className="admin-breadcrumb-current muted">Error</span>
        </nav>

        <div className="forms-dashboard-empty-state">
          <div className="admin-empty-icon-wrap" aria-hidden="true" style={{ color: 'var(--ledger-danger, #ef4444)', background: 'rgba(239, 68, 68, 0.12)' }}>
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <h3>Terjadi Kesalahan</h3>
          <p>{error || 'Data tidak ditemukan'}</p>
          <div className="admin-empty-state-actions">
            <Link href="/admin/forms" className="forms-dashboard-secondary-button">
              Kembali ke Formulir
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

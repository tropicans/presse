'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { signOut } from 'next-auth/react'
import { FormsInsightsSection, FormsStatsSection } from '@/components/admin-forms/FormsMetrics'
import { FormsMobileNav, FormsSidebar } from '@/components/admin-forms/FormsNav'
import FormsTableSection from '@/components/admin-forms/FormsTableSection'
import {
  getPublicFormPath,
  getPublicFormUrl,
  getShareText,
  numberFormatter,
  openShareWindow,
  type AdminFormListItem,
} from '@/components/admin-forms/types'
import FormLogo from '@/components/FormLogo'
import { getDeleteDisabledReason } from '@/lib/form-delete-utils'
import { FORM_TEMPLATES, type FormTemplateId } from '@/lib/form-templates'

export default function AdminFormsList({ isSuperAdmin = false }: { isSuperAdmin?: boolean } = {}) {
  const router = useRouter()
  const [forms, setForms] = useState<AdminFormListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [pendingDeleteForm, setPendingDeleteForm] = useState<AdminFormListItem | null>(null)
  const [newFormTitle, setNewFormTitle] = useState('')
  const [selectedTemplateId, setSelectedTemplateId] = useState<FormTemplateId>('event_registration')
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | AdminFormListItem['status']>('all')

  const loadForms = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await fetch('/api/admin/forms')
      if (!res.ok) {
        setLoadError('Gagal memuat daftar form. Silakan coba lagi.')
        return
      }
      const json = await res.json()
      setForms(json.data ?? [])
    } catch {
      setLoadError('Gagal terhubung ke server saat memuat daftar form.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadForms()
  }, [loadForms])

  useEffect(() => {
    if (!showCreateModal && !pendingDeleteForm) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (pendingDeleteForm && deletingId === null) setPendingDeleteForm(null)
        else if (showCreateModal && !creating) setShowCreateModal(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [showCreateModal, pendingDeleteForm, creating, deletingId])

  const handleCopyPublicUrl = async (form: Pick<AdminFormListItem, 'slug' | 'status'>) => {
    const path = getPublicFormPath(form)
    if (!path) return
    try {
      await navigator.clipboard.writeText(getPublicFormUrl(path))
      setCopiedSlug(form.slug)
      setFeedback({ type: 'success', message: `Link form ${form.slug} berhasil disalin` })
      window.setTimeout(() => {
        setCopiedSlug((current) => (current === form.slug ? null : current))
      }, 1800)
    } catch {
      setFeedback({ type: 'error', message: 'Gagal menyalin link form' })
    }
  }

  const handleShareWhatsApp = (form: Pick<AdminFormListItem, 'slug' | 'status' | 'title'>) => {
    const path = getPublicFormPath(form)
    if (!path) return
    openShareWindow(`https://api.whatsapp.com/send?text=${encodeURIComponent(getShareText(form, getPublicFormUrl(path)))}`)
  }

  const handleShareX = (form: Pick<AdminFormListItem, 'slug' | 'status' | 'title'>) => {
    const path = getPublicFormPath(form)
    if (!path) return
    const publicUrl = getPublicFormUrl(path)
    openShareWindow(`https://twitter.com/intent/tweet?text=${encodeURIComponent(`Isi form "${form.title}" di sini`)}&url=${encodeURIComponent(publicUrl)}`)
  }

  const handleShareThreads = (form: Pick<AdminFormListItem, 'slug' | 'status' | 'title'>) => {
    const path = getPublicFormPath(form)
    if (!path) return
    openShareWindow(`https://www.threads.net/intent/post?text=${encodeURIComponent(getShareText(form, getPublicFormUrl(path)))}`)
  }

  const handleOpenCreateModal = () => {
    setNewFormTitle('')
    setSelectedTemplateId('event_registration')
    setShowCreateModal(true)
    setFeedback(null)
  }

  const handleCreateForm = async () => {
    const title = newFormTitle.trim()
    if (!title) {
      setFeedback({ type: 'error', message: 'Judul form baru wajib diisi' })
      return
    }

    setCreating(true)
    try {
      const res = await fetch('/api/admin/forms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, templateId: selectedTemplateId }),
      })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', message: json.error || 'Gagal membuat form' })
        return
      }
      setFeedback({ type: 'success', message: 'Form baru berhasil dibuat' })
      setShowCreateModal(false)
      router.push(`/admin/forms/${json.data.id}`)
    } catch {
      setFeedback({ type: 'error', message: 'Gagal membuat form' })
    } finally {
      setCreating(false)
    }
  }

  const handleDuplicateForm = async (form: AdminFormListItem) => {
    setDuplicatingId(form.id)
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/forms/${form.id}/duplicate`, { method: 'POST' })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', message: json.error || 'Gagal menduplikasi form' })
        return
      }
      setFeedback({ type: 'success', message: `Salinan "${json.data.title}" berhasil dibuat sebagai Draft` })
      await loadForms()
    } catch {
      setFeedback({ type: 'error', message: 'Gagal menduplikasi form' })
    } finally {
      setDuplicatingId(null)
    }
  }

  const handleDeleteForm = (form: AdminFormListItem) => {
    const reason = getDeleteDisabledReason(form)
    if (reason) {
      setFeedback({ type: 'error', message: reason })
      return
    }
    setPendingDeleteForm(form)
  }

  const executeDeleteForm = async (form: AdminFormListItem) => {
    setDeletingId(form.id)
    try {
      const res = await fetch(`/api/admin/forms/${form.id}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', message: json.error || 'Gagal menghapus form' })
        return
      }
      setForms((current) => current.filter((item) => item.id !== form.id))
      setFeedback({ type: 'success', message: `Form ${form.title} berhasil dihapus` })
      setPendingDeleteForm(null)
    } catch {
      setFeedback({ type: 'error', message: 'Gagal menghapus form' })
    } finally {
      setDeletingId(null)
    }
  }

  const normalizedSearch = search.trim().toLowerCase()
  const filteredForms = useMemo(() => {
    return forms.filter((form) => {
      const matchesSearch = !normalizedSearch
        || [form.title, form.slug, form.description ?? ''].some((value) => value.toLowerCase().includes(normalizedSearch))
      return matchesSearch && (statusFilter === 'all' || form.status === statusFilter)
    })
  }, [forms, normalizedSearch, statusFilter])

  const filteredQuizForms = filteredForms.filter((form) => (form.mode === 'QUIZ' || form.mode === 'ATTENDANCE') && form.quizSummary)
  const filteredSubmissions = filteredForms.reduce((sum, form) => sum + form.submissionCount, 0)
  const filteredQuizSubmissions = filteredQuizForms.reduce((sum, form) => sum + (form.quizSummary?.totalQuizSubmissions ?? 0), 0)
  const filteredPassedQuiz = filteredQuizForms.reduce((sum, form) => sum + (form.quizSummary?.passedCount ?? 0), 0)
  const filteredQuizPassRate = filteredQuizSubmissions > 0 ? Math.round((filteredPassedQuiz / filteredQuizSubmissions) * 100) : null
  const publishedCount = filteredForms.filter((form) => form.status === 'PUBLISHED').length
  const draftCount = filteredForms.filter((form) => form.status === 'DRAFT').length
  const archivedCount = filteredForms.filter((form) => form.status === 'ARCHIVED').length

  const topSubmissionForms = useMemo(
    () => [...filteredForms].sort((left, right) => right.submissionCount - left.submissionCount).slice(0, 12),
    [filteredForms],
  )
  const leadingForm = topSubmissionForms[0] ?? null
  const leadingFormShare = leadingForm && filteredSubmissions > 0 ? Math.round((leadingForm.submissionCount / filteredSubmissions) * 100) : 0
  const highestSubmissionCount = topSubmissionForms[0]?.submissionCount ?? 0
  const activityBars = topSubmissionForms.map((form, index) => ({
    id: form.id,
    title: form.title,
    submissionCount: form.submissionCount,
    barHeight: highestSubmissionCount > 0 ? Math.max(14, Math.round((form.submissionCount / highestSubmissionCount) * 100)) : 14,
    isAccent: index % 3 === 1 || index === topSubmissionForms.length - 1,
  }))
  const latestUpdatedForm = filteredForms[0] ?? null
  const tableSummary = filteredForms.length === forms.length
    ? `Menampilkan semua ${numberFormatter.format(forms.length)} form yang tersedia.`
    : `Menampilkan ${numberFormatter.format(filteredForms.length)} dari ${numberFormatter.format(forms.length)} form.`

  return (
    <div className="forms-dashboard-shell">
      <header className="forms-dashboard-topbar">
        <div className="forms-dashboard-brand">
          <FormLogo size="sm" />
          <div>
            <strong>Form</strong>
            <span>Dashboard admin formulir</span>
          </div>
        </div>

        <div className="forms-dashboard-topbar-actions">
          <button
            type="button"
            className="forms-dashboard-topbar-icon"
            onClick={() => signOut({ callbackUrl: '/admin/login' })}
            aria-label="Logout"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
          </button>
        </div>
      </header>

      <div className="forms-dashboard-layout">
        <FormsSidebar isSuperAdmin={isSuperAdmin} onSignOut={() => signOut({ callbackUrl: '/admin/login' })} />

        <main className="forms-dashboard-main">
          <nav className="admin-breadcrumbs" aria-label="Breadcrumb">
            <a href="/admin" className="admin-breadcrumb-link">Admin</a>
            <span className="admin-breadcrumb-separator">/</span>
            <span className="admin-breadcrumb-current">Formulir</span>
            <span className="admin-breadcrumb-separator">/</span>
            <span className="admin-breadcrumb-current muted">Ringkasan</span>
          </nav>

          <section className="forms-dashboard-hero">
            <div className="forms-dashboard-hero-copy">
              <p className="forms-dashboard-overline">Dashboard Admin</p>
              <h1>Formulir</h1>
              <p>Kelola form publik, lihat kiriman, dan pantau hasil tanpa menu yang berulang.</p>
              <div className="forms-dashboard-hero-pills" aria-label="Ringkasan status form">
                <span>{numberFormatter.format(publishedCount)} publik</span>
                <span>{numberFormatter.format(draftCount)} draft</span>
                <span>{numberFormatter.format(archivedCount)} arsip</span>
              </div>
            </div>

            <div className="forms-dashboard-hero-actions">
              <button
                type="button"
                className="forms-dashboard-secondary-button"
                onClick={() => {
                  setFeedback(null)
                  void loadForms()
                }}
                disabled={loading}
              >
                {loading ? 'Memuat...' : 'Muat Ulang Data'}
              </button>
              <button type="button" className="forms-dashboard-primary-button" onClick={handleOpenCreateModal} disabled={creating}>
                <span>+</span>
                <span>Buat Form</span>
              </button>
            </div>
          </section>

          {feedback && (
            <div className={`admin-builder-alert ${feedback.type}`}>{feedback.message}</div>
          )}

          <FormsStatsSection
            totalForms={filteredForms.length}
            tableSummary={tableSummary}
            filteredSubmissions={filteredSubmissions}
            filteredQuizFormsCount={filteredQuizForms.length}
            filteredQuizPassRate={filteredQuizPassRate}
            filteredPassedQuiz={filteredPassedQuiz}
            filteredQuizSubmissions={filteredQuizSubmissions}
          />

          <FormsTableSection
            loading={loading}
            loadError={loadError}
            forms={forms}
            filteredForms={filteredForms}
            tableSummary={tableSummary}
            search={search}
            statusFilter={statusFilter}
            copiedSlug={copiedSlug}
            duplicatingId={duplicatingId}
            deletingId={deletingId}
            duplicateLabel="Duplikat"
            onSearchChange={setSearch}
            onStatusFilterChange={setStatusFilter}
            onResetFilters={() => {
              setSearch('')
              setStatusFilter('all')
            }}
            onRetry={() => void loadForms()}
            onOpenCreate={handleOpenCreateModal}
            onCopyPublicUrl={(form) => void handleCopyPublicUrl(form)}
            onShareWhatsApp={handleShareWhatsApp}
            onShareX={handleShareX}
            onShareThreads={handleShareThreads}
            onDuplicate={(form) => void handleDuplicateForm(form)}
            onDelete={handleDeleteForm}
          />

          <FormsInsightsSection
            activityBars={activityBars}
            leadingForm={leadingForm}
            leadingFormShare={leadingFormShare}
            publishedCount={publishedCount}
            draftCount={draftCount}
            archivedCount={archivedCount}
            latestUpdatedForm={latestUpdatedForm}
          />
        </main>
      </div>

      {showCreateModal && (
        <div className="admin-modal-backdrop" role="presentation">
          <div className="admin-modal-card" role="dialog" aria-modal="true" aria-labelledby="create-form-title">
            <div className="admin-modal-head">
              <h3 id="create-form-title">Buat form baru</h3>
              <p>Tulis judul lalu pilih template awal agar formulir siap dipakai lebih cepat.</p>
            </div>

            <label className="admin-builder-field">
              <span>Judul form</span>
              <textarea
                value={newFormTitle}
                onChange={(event) => setNewFormTitle(event.target.value.replace(/\r?\n/g, ' '))}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    if (newFormTitle.trim()) void handleCreateForm()
                  }
                }}
                className="admin-builder-textarea admin-builder-title-textarea"
                placeholder="Misal: Pendaftaran Workshop AI 2026"
                rows={2}
                autoFocus
              />
            </label>

            <div className="admin-template-picker" role="radiogroup" aria-label="Pilih template awal">
              <span className="admin-template-picker-label">Template awal</span>
              <div className="admin-template-grid">
                {FORM_TEMPLATES.map((template) => {
                  const isSelected = selectedTemplateId === template.id
                  return (
                    <button
                      key={template.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      className={`admin-template-card ${isSelected ? 'selected' : ''}`}
                      onClick={() => setSelectedTemplateId(template.id)}
                      disabled={creating}
                    >
                      <div className="admin-template-card-head">
                        <strong>{template.name}</strong>
                        <span className="admin-template-card-meta">
                          {template.mode === 'QUIZ' ? 'Kuis' : `${template.fields.length} field`}
                        </span>
                      </div>
                      <small>{template.summary}</small>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="admin-modal-actions">
              <button type="button" className="admin-link-btn" onClick={() => setShowCreateModal(false)} disabled={creating}>
                Batal
              </button>
              <button type="button" className="admin-primary-btn" onClick={() => void handleCreateForm()} disabled={creating}>
                {creating ? 'Membuat...' : 'Buat Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingDeleteForm && (
        <div className="admin-modal-backdrop" role="presentation">
          <div className="admin-modal-card" role="dialog" aria-modal="true" aria-labelledby="delete-form-modal-title">
            <div className="admin-modal-head">
              <h3 id="delete-form-modal-title">Hapus Formulir</h3>
              <p>Hapus form &quot;{pendingDeleteForm.title}&quot;? Tindakan ini permanen dan tidak bisa dibatalkan.</p>
            </div>

            <div className="admin-modal-actions">
              <button type="button" className="admin-link-btn" onClick={() => setPendingDeleteForm(null)} disabled={deletingId !== null}>
                Batal
              </button>
              <button type="button" className="admin-delete-confirm-btn" onClick={() => void executeDeleteForm(pendingDeleteForm)} disabled={deletingId !== null}>
                {deletingId !== null ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      <FormsMobileNav isSuperAdmin={isSuperAdmin} />
    </div>
  )
}

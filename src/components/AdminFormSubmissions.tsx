'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import AiAnalysisTab from '@/components/form-submissions/AiAnalysisTab'
import {
  computeSubmissionsSummary,
  downloadResponseBlob,
  getParticipantLabel,
  numberFormatter,
} from '@/components/form-submissions/helpers'
import SubmissionCard from '@/components/form-submissions/SubmissionCard'
import {
  SubmissionsEmptyFiltered,
  SubmissionsEmptyNoData,
} from '@/components/form-submissions/SubmissionsEmptyStates'
import SubmissionsInsights from '@/components/form-submissions/SubmissionsInsights'
import {
  SubmissionsErrorState,
  SubmissionsLoadingState,
  SubmissionsSkeletonCards,
} from '@/components/form-submissions/SubmissionsStates'
import SubmissionsSummaryStats from '@/components/form-submissions/SubmissionsSummaryStats'
import SubmissionsTopbar from '@/components/form-submissions/SubmissionsTopbar'
import type {
  AiAnalysisRecord,
  ParticipantFilter,
  QuizFilter,
  SubmissionData,
  SubmissionSortBy,
} from '@/components/form-submissions/types'
import { getAdminFormStatusLabel } from '@/lib/admin-display'

export type { SubmissionFileMeta } from '@/components/form-submissions/types'

interface Props {
  formId: string
}

export default function AdminFormSubmissions({ formId }: Props) {
  const [data, setData] = useState<SubmissionData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [participantFilter, setParticipantFilter] = useState<ParticipantFilter>('all')
  const [quizFilter, setQuizFilter] = useState<QuizFilter>('all')
  const [sortBy, setSortBy] = useState<SubmissionSortBy>('newest')
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportingPage, setExportingPage] = useState<number | null>(null)
  const [exportingZip, setExportingZip] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [pendingBulkDelete, setPendingBulkDelete] = useState(false)
  const [activeTab, setActiveTab] = useState<'data' | 'ai-analysis'>('data')
  const [aiAnalysis, setAiAnalysis] = useState<AiAnalysisRecord | null>(null)
  const [loadingAnalysis, setLoadingAnalysis] = useState(false)
  const [generatingAnalysis, setGeneratingAnalysis] = useState(false)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [copiedPublicUrl, setCopiedPublicUrl] = useState(false)
  const [uploadingSubmissionId, setUploadingSubmissionId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const params = new URLSearchParams({
        participantType: participantFilter,
        quizStatus: quizFilter,
        sortBy,
        page: page.toString(),
        pageSize: '20',
      })
      const res = await fetch(`/api/admin/forms/${formId}/submissions?${params.toString()}`)
      const json = await res.json()

      if (!res.ok) {
        setError(json.error || 'Gagal memuat kiriman')
        return
      }

      setData(json.data)
    } catch {
      setError('Gagal memuat kiriman')
    } finally {
      setLoading(false)
    }
  }, [formId, participantFilter, quizFilter, sortBy, page])

  useEffect(() => {
    void load()
  }, [load])

  const loadAiAnalysis = useCallback(async () => {
    setLoadingAnalysis(true)
    setAnalysisError(null)
    try {
      const res = await fetch(`/api/admin/forms/${formId}/ai-analysis`)
      const json = await res.json()
      if (res.ok) {
        setAiAnalysis(json.data)
      } else if (res.status === 404) {
        setAiAnalysis(null)
      } else {
        setAnalysisError(json.error || 'Gagal memuat analisis AI')
      }
    } catch {
      setAnalysisError('Gagal memuat analisis AI')
    } finally {
      setLoadingAnalysis(false)
    }
  }, [formId])

  useEffect(() => {
    if (activeTab === 'ai-analysis') {
      void loadAiAnalysis()
    }
  }, [activeTab, loadAiAnalysis])

  useEffect(() => {
    setPage(1)
  }, [participantFilter, quizFilter, sortBy])

  useEffect(() => {
    setSelectedIds([])
  }, [search, participantFilter, quizFilter, sortBy, page])

  useEffect(() => {
    if (!pendingDeleteId && !pendingBulkDelete) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) {
        setPendingDeleteId(null)
        setPendingBulkDelete(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pendingDeleteId, pendingBulkDelete, deleting])

  const handleAdminUploadFile = async (submissionId: string, file: File) => {
    setUploadingSubmissionId(submissionId)
    setFeedback(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('submissionId', submissionId)

      const res = await fetch('/api/admin/files/upload', {
        method: 'POST',
        body: formData,
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Gagal mengunggah berkas lampiran')
      }

      setFeedback({ type: 'success', message: 'Lampiran berhasil ditambahkan' })
      if (data && json.file) {
        setData({
          ...data,
          items: data.items.map((item) =>
            item.id === submissionId
              ? { ...item, files: [...(item.files ?? []), json.file] }
              : item
          ),
        })
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal mengunggah berkas lampiran'
      setFeedback({ type: 'error', message })
    } finally {
      setUploadingSubmissionId(null)
    }
  }

  const handleCopyPublicUrl = async () => {
    if (!data?.form.slug) return
    try {
      const url = new URL(`/f/${encodeURIComponent(data.form.slug)}`, window.location.origin).toString()
      await navigator.clipboard.writeText(url)
      setCopiedPublicUrl(true)
      setFeedback({ type: 'success', message: 'Tautan form publik berhasil disalin' })
      window.setTimeout(() => setCopiedPublicUrl(false), 2000)
    } catch {
      setFeedback({ type: 'error', message: 'Gagal menyalin tautan form' })
    }
  }

  const handleResetFilters = () => {
    setSearch('')
    setParticipantFilter('all')
    setQuizFilter('all')
    setSortBy('newest')
    setPage(1)
  }

  const handleDownloadExport = async (
    url: string,
    fallbackFilename: string,
    kind: 'excel' | 'zip',
    pageNum?: number,
  ) => {
    if (kind === 'excel') {
      if (exporting) return
      setExporting(true)
      if (pageNum !== undefined) setExportingPage(pageNum)
    } else {
      if (exportingZip) return
      setExportingZip(true)
    }

    try {
      const res = await fetch(url)
      if (!res.ok) {
        const errJson = kind === 'zip' ? await res.json().catch(() => null) : null
        setFeedback({
          type: 'error',
          message: errJson?.error || (kind === 'excel' ? 'Gagal mengekspor data Excel' : 'Gagal mengekspor berkas ZIP'),
        })
        return
      }
      const filename = await downloadResponseBlob(res, fallbackFilename)
      setFeedback({
        type: 'success',
        message: kind === 'excel' ? `Berhasil mengunduh Excel ${filename}` : `Berhasil mengunduh berkas ZIP ${filename}`,
      })
    } catch {
      setFeedback({
        type: 'error',
        message: kind === 'excel' ? 'Terjadi kesalahan saat mengekspor data' : 'Terjadi kesalahan saat mengunduh berkas ZIP',
      })
    } finally {
      if (kind === 'excel') {
        setExporting(false)
        setExportingPage(null)
      } else {
        setExportingZip(false)
      }
    }
  }

  const handleBulkExport = () => {
    if (selectedIds.length === 0) return
    const params = new URLSearchParams({ submissionIds: selectedIds.map((id) => encodeURIComponent(id)).join(',') })
    const fallback = `kiriman-terpilih-${new Date().toISOString().split('T')[0]}.xlsx`
    void handleDownloadExport(`/api/admin/forms/${formId}/export?${params.toString()}`, fallback, 'excel')
  }

  const handleExport = (e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>, pageNum: number) => {
    e.preventDefault()
    if (!data) return
    const params = new URLSearchParams({
      participantType: participantFilter,
      quizStatus: quizFilter,
      sortBy,
      page: pageNum.toString(),
      pageSize: '500',
    })
    void handleDownloadExport(
      `/api/admin/forms/${data.form.id}/export?${params.toString()}`,
      `kiriman-${data.form.slug}-part-${pageNum}.xlsx`,
      'excel',
      pageNum,
    )
  }

  const handleExportZip = () => {
    if (!data) return
    const params = new URLSearchParams({ participantType: participantFilter, quizStatus: quizFilter, sortBy })
    const fallback = `berkas-${data.form.slug}-${new Date().toISOString().split('T')[0]}.zip`
    void handleDownloadExport(`/api/admin/forms/${data.form.id}/export/files?${params.toString()}`, fallback, 'zip')
  }

  const handleBulkExportZip = () => {
    if (selectedIds.length === 0 || !data) return
    const params = new URLSearchParams({ submissionIds: selectedIds.map((id) => encodeURIComponent(id)).join(',') })
    const fallback = `berkas-terpilih-${data.form.slug}-${new Date().toISOString().split('T')[0]}.zip`
    void handleDownloadExport(`/api/admin/forms/${data.form.id}/export/files?${params.toString()}`, fallback, 'zip')
  }

  const executeBulkDelete = async () => {
    setDeleting(true)
    try {
      const res = await fetch(
        `/api/admin/forms/${formId}/submissions?submissionId=${selectedIds.map((id) => encodeURIComponent(id)).join(',')}`,
        { method: 'DELETE' },
      )
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', message: json.error || 'Gagal menghapus kiriman' })
        return
      }
      setFeedback({ type: 'success', message: `${selectedIds.length} kiriman berhasil dihapus` })
      setSelectedIds([])
      setPendingBulkDelete(false)
      await load()
    } catch {
      setFeedback({ type: 'error', message: 'Gagal menghapus kiriman' })
    } finally {
      setDeleting(false)
    }
  }

  const handleDelete = async (submissionId: string) => {
    setDeleting(true)
    try {
      const res = await fetch(
        `/api/admin/forms/${formId}/submissions?submissionId=${encodeURIComponent(submissionId)}`,
        { method: 'DELETE' },
      )
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', message: json.error || 'Gagal menghapus kiriman' })
        return
      }
      setFeedback({ type: 'success', message: 'Kiriman berhasil dihapus' })
      setPendingDeleteId(null)
      await load()
    } catch {
      setFeedback({ type: 'error', message: 'Gagal menghapus kiriman' })
    } finally {
      setDeleting(false)
    }
  }

  const generateAiAnalysis = async () => {
    if (generatingAnalysis) return
    setGeneratingAnalysis(true)
    setAnalysisError(null)
    try {
      const res = await fetch(`/api/admin/forms/${formId}/ai-analysis`, { method: 'POST' })
      const json = await res.json()
      if (res.ok) {
        setAiAnalysis(json.data)
        setFeedback({ type: 'success', message: 'Analisis AI berhasil diperbarui' })
      } else {
        setAnalysisError(json.error || 'Gagal membuat analisis AI')
      }
    } catch {
      setAnalysisError('Terjadi kesalahan saat memanggil API Analisis AI')
    } finally {
      setGeneratingAnalysis(false)
    }
  }

  if (loading && !data) return <SubmissionsLoadingState formId={formId} />
  if (!data) return <SubmissionsErrorState formId={formId} error={error} />

  const exportPageSize = 500
  const exportPages = Math.max(1, Math.ceil(data.filteredItems / exportPageSize))
  const answerColumns = data.columns.filter((column) => column.name !== 'participantType')
  const firstAnswerColumns = answerColumns.slice(0, 3)
  const remainingAnswerColumns = answerColumns.slice(3)
  const hasFileFields = data.columns.some((col) => col.type === 'file') || data.items.some((item) => (item.files?.length ?? 0) > 0)
  const summary = computeSubmissionsSummary(data)
  const firstVisibleItem = data.filteredItems > 0 ? ((data.page - 1) * data.pageSize) + 1 : 0
  const lastVisibleItem = Math.min(data.page * data.pageSize, data.filteredItems)

  const normalizedSearch = search.trim().toLowerCase()
  const filteredItems = data.items.filter((item) => {
    if (!normalizedSearch) return true
    const matchesAnswers = Object.values(item.answers).some((val) => val.toLowerCase().includes(normalizedSearch))
    const matchesId = item.id.toLowerCase().includes(normalizedSearch)
    const matchesParticipant = item.meta.participantType
      && getParticipantLabel(item.meta.participantType).toLowerCase().includes(normalizedSearch)
    return matchesAnswers || matchesId || matchesParticipant
  })

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedIds(e.target.checked ? filteredItems.map((item) => item.id) : [])
  }

  const handleSelectItem = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  return (
    <div className="editorial-form-editor-shell">
      <SubmissionsTopbar
        formId={data.form.id}
        hasFileFields={hasFileFields}
        filteredItems={data.filteredItems}
        exportPageSize={exportPageSize}
        exportPages={exportPages}
        exporting={exporting}
        exportingPage={exportingPage}
        exportingZip={exportingZip}
        onExport={handleExport}
        onExportZip={handleExportZip}
      />

      <main className="editorial-form-editor-content submissions-dashboard-content">
        {(feedback || error) && (
          <div className={`admin-builder-alert ${error ? 'error' : feedback?.type}`} role={error || feedback?.type === 'error' ? 'alert' : 'status'}>
            {error || feedback?.message}
          </div>
        )}

        <div className="editorial-form-editor-statusbar" aria-live="polite">
          <div>
            <p className="forms-dashboard-overline">Kiriman Form</p>
            <strong>{data.form.title}</strong>
            <span>Lihat kiriman, evaluasi kuis, dan unduh semua hasil tersaring ke Excel.</span>
            <p className="editorial-form-editor-section-note submissions-dashboard-note">
              Download Excel mengambil semua kiriman sesuai filter saat ini. Jika lebih dari 500 kiriman, unduh per part.
            </p>
          </div>
          <div className="editorial-form-editor-status-meta">
            <span className={`forms-dashboard-status-chip ${data.form.status.toLowerCase()}`}>{getAdminFormStatusLabel(data.form.status)}</span>
            <code>{data.form.slug}</code>
          </div>
        </div>

        <nav className="admin-breadcrumbs" aria-label="Breadcrumb">
          <Link href="/admin" className="admin-breadcrumb-link">Admin</Link>
          <span className="admin-breadcrumb-separator">/</span>
          <Link href="/admin/forms" className="admin-breadcrumb-link">Formulir</Link>
          <span className="admin-breadcrumb-separator">/</span>
          <Link href={`/admin/forms/${data.form.id}`} className="admin-breadcrumb-link">{data.form.title}</Link>
          <span className="admin-breadcrumb-separator">/</span>
          <span className="admin-breadcrumb-current">Kiriman</span>
        </nav>

        <div className="submissions-tab-navigation" role="tablist" aria-label="Tampilan hasil kiriman">
          <button
            type="button"
            role="tab"
            id="submissions-tab-data"
            aria-selected={activeTab === 'data'}
            aria-controls="submissions-panel-data"
            onClick={() => setActiveTab('data')}
            className={`submissions-tab-button ${activeTab === 'data' ? 'active' : ''}`}
          >
            Data Masuk
          </button>
          <button
            type="button"
            role="tab"
            id="submissions-tab-ai"
            aria-selected={activeTab === 'ai-analysis'}
            aria-controls="submissions-panel-ai"
            onClick={() => setActiveTab('ai-analysis')}
            className={`submissions-tab-button ${activeTab === 'ai-analysis' ? 'active' : ''}`}
          >
            <span>Analisis AI</span>
          </button>
        </div>

        {activeTab === 'data' && (
          <div id="submissions-panel-data" role="tabpanel" aria-labelledby="submissions-tab-data">
            <section className="forms-dashboard-hero submissions-dashboard-hero">
              <div className="forms-dashboard-hero-copy">
                <p className="forms-dashboard-overline">Tinjauan Kiriman</p>
                <h1>Kiriman</h1>
                <p>
                  Menampilkan {numberFormatter.format(firstVisibleItem)}-{numberFormatter.format(lastVisibleItem)} dari{' '}
                  {numberFormatter.format(data.filteredItems)} hasil tersaring, total {numberFormatter.format(data.totalItems)} kiriman.
                </p>
              </div>
              <div className="forms-dashboard-hero-actions">
                <button
                  type="button"
                  className="forms-dashboard-secondary-button"
                  onClick={() => {
                    setFeedback(null)
                    void load()
                  }}
                  disabled={loading}
                >
                  {loading ? 'Memuat...' : 'Muat Ulang Data'}
                </button>
              </div>
            </section>

            <SubmissionsSummaryStats
              filteredItems={data.filteredItems}
              totalItems={data.totalItems}
              hasParticipantType={data.hasParticipantType}
              hasQuiz={data.hasQuiz}
              internalCount={summary.internalCount}
              externalCount={summary.externalCount}
              passRate={summary.passRate}
              passedQuizCount={summary.passedQuizCount}
              failedQuizCount={summary.failedQuizCount}
            />

            <section className="forms-dashboard-panel forms-dashboard-table-panel" id="submissions-dashboard-table">
              <div className="forms-dashboard-panel-header">
                <div>
                  <p className="forms-dashboard-overline">Tabel Kiriman</p>
                  <h2>Data Masuk</h2>
                  <p>Filter, urutkan, lalu hapus kiriman yang tidak valid bila memang diperlukan.</p>
                </div>

                <div className="submissions-dashboard-filterbar">
                  <label className="forms-dashboard-search submissions-ai-search" aria-label="Cari kiriman">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="7" />
                      <path d="m20 20-3.5-3.5" />
                    </svg>
                    <input
                      type="text"
                      placeholder="Cari dalam jawaban..."
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </label>

                  {data.hasParticipantType && (
                    <label className="submissions-dashboard-filter">
                      <span>Peserta</span>
                      <select
                        value={participantFilter}
                        onChange={(event) => setParticipantFilter(event.target.value as ParticipantFilter)}
                        className="forms-dashboard-select"
                      >
                        <option value="all">Semua peserta</option>
                        <option value="internal">Internal</option>
                        <option value="external">Eksternal</option>
                      </select>
                    </label>
                  )}

                  {data.hasQuiz && (
                    <label className="submissions-dashboard-filter">
                      <span>Kuis</span>
                      <select
                        value={quizFilter}
                        onChange={(event) => setQuizFilter(event.target.value as QuizFilter)}
                        className="forms-dashboard-select"
                      >
                        <option value="all">Semua nilai</option>
                        <option value="passed">Lulus</option>
                        <option value="failed">Belum lulus</option>
                        <option value="ungraded">Tanpa kuis</option>
                      </select>
                    </label>
                  )}

                  <label className="submissions-dashboard-filter">
                    <span>Urutan</span>
                    <select
                      value={sortBy}
                      onChange={(event) => setSortBy(event.target.value as SubmissionSortBy)}
                      className="forms-dashboard-select"
                    >
                      <option value="newest">Terbaru</option>
                      <option value="oldest">Terlama</option>
                      {data.hasQuiz && <option value="score-desc">Skor tertinggi</option>}
                      {data.hasQuiz && <option value="score-asc">Skor terendah</option>}
                    </select>
                  </label>
                </div>
              </div>

              {selectedIds.length > 0 && (
                <div className="admin-bulk-actions-bar submissions-bulk-bar">
                  <span>{selectedIds.length} kiriman terpilih</span>
                  <div className="admin-bulk-actions-buttons">
                    <button type="button" onClick={handleBulkExport} className="admin-bulk-action-btn primary" disabled={exporting}>
                      {exporting ? 'Mengunduh...' : 'Ekspor Terpilih'}
                    </button>
                    {hasFileFields && (
                      <button type="button" onClick={handleBulkExportZip} className="admin-bulk-action-btn secondary" disabled={exportingZip}>
                        {exportingZip ? 'Mengunduh ZIP...' : 'Ekspor Berkas (ZIP)'}
                      </button>
                    )}
                    <button type="button" onClick={() => setPendingBulkDelete(true)} className="admin-bulk-action-btn danger">
                      Hapus Terpilih
                    </button>
                    <button type="button" onClick={() => setSelectedIds([])} className="admin-bulk-action-btn secondary">
                      Batal
                    </button>
                  </div>
                </div>
              )}

              <div className="forms-dashboard-table-wrap">
                {loading ? (
                  <SubmissionsSkeletonCards count={5} />
                ) : data.totalItems === 0 ? (
                  <SubmissionsEmptyNoData
                    formId={formId}
                    form={data.form}
                    copiedPublicUrl={copiedPublicUrl}
                    onCopyPublicUrl={() => void handleCopyPublicUrl()}
                  />
                ) : filteredItems.length === 0 ? (
                  <SubmissionsEmptyFiltered onReset={handleResetFilters} />
                ) : (
                  <>
                    <div className="submissions-select-all-bar">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === filteredItems.length}
                        onChange={handleSelectAll}
                        id="select-all-submissions"
                        className="submissions-checkbox"
                      />
                      <label htmlFor="select-all-submissions">Pilih Semua Kiriman di Halaman Ini</label>
                    </div>
                    <div className="submissions-dashboard-card-list">
                      {filteredItems.map((item) => (
                        <SubmissionCard
                          key={item.id}
                          item={item}
                          firstAnswerColumns={firstAnswerColumns}
                          remainingAnswerColumns={remainingAnswerColumns}
                          hasParticipantType={data.hasParticipantType}
                          hasQuiz={data.hasQuiz}
                          selected={selectedIds.includes(item.id)}
                          uploading={uploadingSubmissionId === item.id}
                          onToggleSelect={handleSelectItem}
                          onUploadFile={(submissionId, file) => void handleAdminUploadFile(submissionId, file)}
                          onRequestDelete={setPendingDeleteId}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>

              {data.filteredItems > 0 && (
                <div className="attendance-dashboard-pagination">
                  <span className="attendance-dashboard-pagination-info">
                    Menampilkan {numberFormatter.format(firstVisibleItem)}-{numberFormatter.format(lastVisibleItem)} dari{' '}
                    {numberFormatter.format(data.filteredItems)} kiriman tersaring · Halaman {numberFormatter.format(data.page)} dari{' '}
                    {numberFormatter.format(data.totalPages)}
                  </span>
                  <div className="attendance-dashboard-pagination-buttons">
                    <button
                      type="button"
                      onClick={() => setPage((current) => Math.max(1, current - 1))}
                      disabled={data.page <= 1 || loading}
                      className="forms-dashboard-action-link"
                    >
                      Sebelumnya
                    </button>
                    <button
                      type="button"
                      onClick={() => setPage((current) => Math.min(data.totalPages, current + 1))}
                      disabled={data.page >= data.totalPages || loading}
                      className="forms-dashboard-action-link"
                    >
                      Selanjutnya
                    </button>
                  </div>
                </div>
              )}
            </section>

            <SubmissionsInsights
              itemsCount={data.items.length}
              totalItems={data.totalItems}
              hasParticipantType={data.hasParticipantType}
              hasQuiz={data.hasQuiz}
              internalCount={summary.internalCount}
              externalCount={summary.externalCount}
              passedQuizCount={summary.passedQuizCount}
              averageQuizPercentage={summary.averageQuizPercentage}
              passRate={summary.passRate}
              bestQuizSubmission={summary.bestQuizSubmission}
              bestQuizPercentage={summary.bestQuizPercentage}
            />
          </div>
        )}

        {activeTab === 'ai-analysis' && (
          <AiAnalysisTab
            filteredItems={data.filteredItems}
            loading={loading}
            aiAnalysis={aiAnalysis}
            loadingAnalysis={loadingAnalysis}
            generatingAnalysis={generatingAnalysis}
            analysisError={analysisError}
            onGenerate={() => void generateAiAnalysis()}
          />
        )}
      </main>

      {pendingDeleteId && (
        <div className="admin-modal-backdrop" role="presentation">
          <div className="admin-modal-card" role="dialog" aria-modal="true" aria-labelledby="delete-submission-title">
            <div className="admin-modal-head">
              <h3 id="delete-submission-title">Hapus Kiriman</h3>
              <p>Kiriman ini akan dihapus dari form builder. Untuk form attendance, data legacy terkait juga ikut dihapus.</p>
            </div>
            <div className="admin-modal-actions">
              <button type="button" className="admin-link-btn" onClick={() => setPendingDeleteId(null)} disabled={deleting}>
                Batal
              </button>
              <button type="button" className="admin-delete-confirm-btn" onClick={() => void handleDelete(pendingDeleteId)} disabled={deleting}>
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingBulkDelete && (
        <div className="admin-modal-backdrop" role="presentation">
          <div className="admin-modal-card" role="dialog" aria-modal="true" aria-labelledby="delete-bulk-submission-title">
            <div className="admin-modal-head">
              <h3 id="delete-bulk-submission-title">Hapus Massal Kiriman</h3>
              <p>Apakah Anda yakin ingin menghapus {selectedIds.length} kiriman terpilih? Tindakan ini tidak bisa dibatalkan.</p>
            </div>
            <div className="admin-modal-actions">
              <button type="button" className="admin-link-btn" onClick={() => setPendingBulkDelete(false)} disabled={deleting}>
                Batal
              </button>
              <button type="button" className="admin-delete-confirm-btn" onClick={() => void executeBulkDelete()} disabled={deleting}>
                {deleting ? 'Menghapus...' : 'Ya, Hapus Massal'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

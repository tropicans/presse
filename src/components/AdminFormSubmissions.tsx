'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { getAdminFormStatusLabel } from '@/lib/admin-display'
import FormLogo from '@/components/FormLogo'

function MarkdownRenderer({ content }: { content: string }) {
  const lines = content.split('\n')
  const elements: React.ReactNode[] = []
  let listItems: string[] = []
  let inTable = false
  let tableRows: string[][] = []

  const parseInline = (text: string): React.ReactNode[] => {
    const parts = text.split(/\*\*([^*]+)\*\*/g)
    return parts.map((part, index) => {
      if (index % 2 === 1) {
        return <strong key={index}>{part}</strong>
      }
      const subparts = part.split(/`([^`]+)`/g)
      return subparts.map((subpart, subindex) => {
        if (subindex % 2 === 1) {
          return (
            <code key={subindex} className="md-code">
              {subpart}
            </code>
          )
        }
        return subpart
      })
    })
  }

  const flushList = (key: number) => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={`ul-${key}`} className="md-list">
          {listItems.map((item, idx) => (
            <li key={idx}>
              {parseInline(item)}
            </li>
          ))}
        </ul>
      )
      listItems = []
    }
  }

  const flushTable = (key: number) => {
    if (tableRows.length > 0) {
      const headers = tableRows[0]
      const dataRows = tableRows.slice(1).filter(row => {
        return !row.every(cell => cell.trim().match(/^:?-+:?$/))
      })

      elements.push(
        <div key={`table-container-${key}`} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {headers.map((cell, idx) => (
                  <th key={idx}>
                    {parseInline(cell.trim())}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dataRows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>
                      {parseInline(cell.trim())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      tableRows = []
      inTable = false
    }
  }

  let keyCounter = 0
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 1) {
      flushList(keyCounter++)
      inTable = true
      const cells = trimmed.slice(1, -1).split('|')
      tableRows.push(cells)
      continue
    } else if (inTable && !trimmed.startsWith('|')) {
      flushTable(keyCounter++)
    }

    if (trimmed.startsWith('# ')) {
      flushList(keyCounter++)
      elements.push(
        <h2 key={keyCounter++} className="md-h1">
          {parseInline(trimmed.slice(2))}
        </h2>
      )
    } else if (trimmed.startsWith('## ')) {
      flushList(keyCounter++)
      elements.push(
        <h3 key={keyCounter++} className="md-h2">
          {parseInline(trimmed.slice(3))}
        </h3>
      )
    } else if (trimmed.startsWith('### ')) {
      flushList(keyCounter++)
      elements.push(
        <h4 key={keyCounter++} className="md-h3">
          {parseInline(trimmed.slice(4))}
        </h4>
      )
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      listItems.push(trimmed.slice(2))
    } else if (trimmed.match(/^\d+\.\s/)) {
      flushList(keyCounter++)
      const match = trimmed.match(/^(\d+)\.\s(.*)/)
      if (match) {
        elements.push(
          <div key={keyCounter++} className="md-ordered-item">
            <span className="md-ordered-num">{match[1]}.</span>
            <span>{parseInline(match[2])}</span>
          </div>
        )
      }
    } else if (trimmed === '') {
      flushList(keyCounter++)
    } else {
      flushList(keyCounter++)
      elements.push(
        <p key={keyCounter++} className="md-p">
          {parseInline(line)}
        </p>
      )
    }
  }

  flushList(keyCounter++)
  flushTable(keyCounter++)

  return <div className="markdown-body">{elements}</div>
}

export interface SubmissionFileMeta {
  id: string
  submissionId: string
  fieldId: string | null
  originalFilename: string
  sanitizedFilename: string
  mime: string
  size: number
  status: 'PENDING_UPLOAD' | 'QUEUED' | 'SYNCED' | 'FAILED' | 'ORPHANED'
  origin: 'participant' | 'admin'
  createdAt: string
}

interface SubmissionColumn {
  id: string
  name: string
  label: string
  type: 'text' | 'textarea' | 'radio' | 'select' | 'likert' | 'signature' | 'yes_no' | 'checkbox' | 'file'
}

interface SubmissionItem {
  id: string
  createdAt: string
  answers: Record<string, string>
  files?: SubmissionFileMeta[]
  meta: {
    participantType: 'internal' | 'external' | null
    quiz: {
      score: number
      maxScore: number
      correctAnswers: number
      totalQuestions: number
      passingScore: number
      passed: boolean
    } | null
  }
}

interface SubmissionData {
  form: {
    id: string
    slug: string
    title: string
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  }
  totalItems: number
  filteredItems: number
  page: number
  pageSize: number
  totalPages: number
  hasParticipantType: boolean
  hasQuiz: boolean
  columns: SubmissionColumn[]
  items: SubmissionItem[]
}

interface Props {
  formId: string
}

const numberFormatter = new Intl.NumberFormat('id-ID')

function getParticipantLabel(participantType: SubmissionItem['meta']['participantType']) {
  if (participantType === 'internal') {
    return 'Internal'
  }

  if (participantType === 'external') {
    return 'Eksternal'
  }

  return '-'
}

function getParticipantClass(participantType: SubmissionItem['meta']['participantType']) {
  if (participantType === 'internal') {
    return 'internal'
  }

  if (participantType === 'external') {
    return 'external'
  }

  return 'neutral'
}

function formatAnswer(value: string | undefined) {
  const normalized = value?.trim() ?? ''
  return normalized.length > 0 ? normalized : '-'
}

function isSignatureImage(value: string | undefined) {
  return /^data:image\/(png|jpeg|jpg);base64,/i.test(value ?? '')
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0)} ${units[i]}`
}

function getAnswerPreview(
  value: string | undefined,
  type: SubmissionColumn['type'],
  files?: SubmissionFileMeta[],
): React.ReactNode {
  if (type === 'signature' && isSignatureImage(value)) {
    return 'Tanda tangan tersimpan'
  }

  if (type === 'file') {
    const fileId = (value ?? '').trim()
    if (!fileId) return '-'
    const matching = files?.find((f) => f.id === fileId)
    const label = matching?.originalFilename || 'Unduh Berkas'
    return (
      <a
        href={`/api/files/${encodeURIComponent(fileId)}`}
        target="_blank"
        rel="noopener noreferrer"
        download
        className="submissions-file-link"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span>{label}</span>
      </a>
    )
  }

  if (type === 'checkbox') {
    const raw = (value ?? '').trim().toLowerCase()
    const isApproved = raw === 'true' || raw === '1' || raw === 'setuju' || raw === 'ya'
    if (isApproved) {
      return (
        <span className="submissions-agreement-badge">
          <span aria-hidden="true">✓</span>
          <span>Disetujui</span>
        </span>
      )
    }
    return '-'
  }

  const normalized = formatAnswer(value)
  return normalized.length > 140 ? `${normalized.slice(0, 140)}…` : normalized
}

function getQuizPercentage(item: SubmissionItem) {
  if (!item.meta.quiz) {
    return null
  }

  return Math.round((item.meta.quiz.score / Math.max(item.meta.quiz.maxScore, 1)) * 100)
}

export default function AdminFormSubmissions({ formId }: Props) {
  const [data, setData] = useState<SubmissionData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [participantFilter, setParticipantFilter] = useState<'all' | 'internal' | 'external'>('all')
  const [quizFilter, setQuizFilter] = useState<'all' | 'passed' | 'failed' | 'ungraded'>('all')
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'score-desc' | 'score-asc'>('newest')
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportingPage, setExportingPage] = useState<number | null>(null)
  const [exportingZip, setExportingZip] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [pendingBulkDelete, setPendingBulkDelete] = useState(false)

  const [activeTab, setActiveTab] = useState<'data' | 'ai-analysis'>('data')
  const [aiAnalysis, setAiAnalysis] = useState<{
    id: string
    formId: string
    analysisText: string
    analyzedCount: number
    modelUsed: string
    createdAt: string
    updatedAt: string
  } | null>(null)
  const [loadingAnalysis, setLoadingAnalysis] = useState(false)
  const [generatingAnalysis, setGeneratingAnalysis] = useState(false)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [copiedPublicUrl, setCopiedPublicUrl] = useState(false)
  const [uploadingSubmissionId, setUploadingSubmissionId] = useState<string | null>(null)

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
          items: data.items.map((item) => {
            if (item.id === submissionId) {
              return {
                ...item,
                files: [...(item.files ?? []), json.file],
              }
            }
            return item
          }),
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
      setTimeout(() => setCopiedPublicUrl(false), 2000)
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

  useEffect(() => {
    setSelectedIds([])
  }, [search, participantFilter, quizFilter, sortBy, page])

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked && data) {
      setSelectedIds(filteredItems.map((item) => item.id))
    } else {
      setSelectedIds([])
    }
  }

  const handleSelectItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleBulkExport = async () => {
    if (exporting || selectedIds.length === 0) return
    setExporting(true)
    try {
      const exportParams = new URLSearchParams({
        submissionIds: selectedIds.map((id) => encodeURIComponent(id)).join(','),
      })
      const res = await fetch(`/api/admin/forms/${formId}/export?${exportParams.toString()}`)
      if (!res.ok) {
        setFeedback({ type: 'error', message: 'Gagal mengekspor data Excel' })
        return
      }

      const contentDisposition = res.headers.get('Content-Disposition')
      let filename = `kiriman-terpilih-${new Date().toISOString().split('T')[0]}.xlsx`
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="(.+?)"/)
        if (match && match[1]) {
          filename = match[1]
        }
      }

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(link)
      setFeedback({ type: 'success', message: `Berhasil mengunduh Excel ${filename}` })
    } catch {
      setFeedback({ type: 'error', message: 'Gagal mengunduh file Excel' })
    } finally {
      setExporting(false)
    }
  }

  const executeBulkDelete = async () => {
    setDeleting(true)
    try {
      const res = await fetch(
        `/api/admin/forms/${formId}/submissions?submissionId=${selectedIds.map((id) => encodeURIComponent(id)).join(',')}`,
        { method: 'DELETE' }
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

  const handleExport = async (e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>, pageNum: number) => {
    e.preventDefault()
    if (exporting || !data) return
    setExporting(true)
    setExportingPage(pageNum)
    try {
      const exportParams = new URLSearchParams({
        participantType: participantFilter,
        quizStatus: quizFilter,
        sortBy: sortBy,
        page: pageNum.toString(),
        pageSize: '500',
      })
      const href = `/api/admin/forms/${data.form.id}/export?${exportParams.toString()}`
      const res = await fetch(href)
      if (!res.ok) {
        setFeedback({ type: 'error', message: 'Gagal mengekspor data Excel' })
        return
      }

      const contentDisposition = res.headers.get('Content-Disposition')
      let filename = `kiriman-${data.form.slug}-part-${pageNum}.xlsx`
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="(.+?)"/)
        if (match && match[1]) {
          filename = match[1]
        }
      }

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(link)
      setFeedback({ type: 'success', message: `Berhasil mengunduh Excel ${filename}` })
    } catch {
      setFeedback({ type: 'error', message: 'Terjadi kesalahan saat mengekspor data' })
    } finally {
      setExporting(false)
      setExportingPage(null)
    }
  }

  const handleExportZip = async () => {
    if (exportingZip || !data) return
    setExportingZip(true)
    try {
      const exportParams = new URLSearchParams({
        participantType: participantFilter,
        quizStatus: quizFilter,
        sortBy: sortBy,
      })
      const href = `/api/admin/forms/${data.form.id}/export/files?${exportParams.toString()}`
      const res = await fetch(href)
      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        setFeedback({
          type: 'error',
          message: errJson?.error || 'Gagal mengekspor berkas ZIP',
        })
        return
      }

      const contentDisposition = res.headers.get('Content-Disposition')
      let filename = `berkas-${data.form.slug}-${new Date().toISOString().split('T')[0]}.zip`
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="(.+?)"/)
        if (match && match[1]) {
          filename = match[1]
        }
      }

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(link)
      setFeedback({ type: 'success', message: `Berhasil mengunduh berkas ZIP ${filename}` })
    } catch {
      setFeedback({ type: 'error', message: 'Terjadi kesalahan saat mengunduh berkas ZIP' })
    } finally {
      setExportingZip(false)
    }
  }

  const handleBulkExportZip = async () => {
    if (exportingZip || selectedIds.length === 0 || !data) return
    setExportingZip(true)
    try {
      const exportParams = new URLSearchParams({
        submissionIds: selectedIds.map((id) => encodeURIComponent(id)).join(','),
      })
      const href = `/api/admin/forms/${data.form.id}/export/files?${exportParams.toString()}`
      const res = await fetch(href)
      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        setFeedback({
          type: 'error',
          message: errJson?.error || 'Gagal mengekspor berkas ZIP terpilih',
        })
        return
      }

      const contentDisposition = res.headers.get('Content-Disposition')
      let filename = `berkas-terpilih-${data.form.slug}-${new Date().toISOString().split('T')[0]}.zip`
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="(.+?)"/)
        if (match && match[1]) {
          filename = match[1]
        }
      }

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(link)
      setFeedback({ type: 'success', message: `Berhasil mengunduh berkas ZIP ${filename}` })
    } catch {
      setFeedback({ type: 'error', message: 'Terjadi kesalahan saat mengunduh berkas ZIP' })
    } finally {
      setExportingZip(false)
    }
  }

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
      } else {
        if (res.status === 404) {
          setAiAnalysis(null)
        } else {
          setAnalysisError(json.error || 'Gagal memuat analisis AI')
        }
      }
    } catch {
      setAnalysisError('Gagal memuat analisis AI')
    } finally {
      setLoadingAnalysis(false)
    }
  }, [formId])

  const generateAiAnalysis = async () => {
    if (generatingAnalysis) return
    setGeneratingAnalysis(true)
    setAnalysisError(null)
    try {
      const res = await fetch(`/api/admin/forms/${formId}/ai-analysis`, {
        method: 'POST',
      })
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

  useEffect(() => {
    if (activeTab === 'ai-analysis') {
      void loadAiAnalysis()
    }
  }, [activeTab, loadAiAnalysis])

  useEffect(() => {
    setPage(1)
  }, [participantFilter, quizFilter, sortBy])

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
  const handleDelete = async (submissionId: string) => {
    setDeleting(true)
    try {
      const res = await fetch(
        `/api/admin/forms/${formId}/submissions?submissionId=${encodeURIComponent(submissionId)}`,
        { method: 'DELETE' }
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

  if (loading && !data) {
    return (
      <div className="editorial-form-editor-shell">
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
            <Link href={`/admin/forms/${formId}`} className="editorial-form-editor-ghost-btn">
              Edit Formulir
            </Link>
          </div>
        </header>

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
              <div className="submissions-dashboard-card-list">
                {Array.from({ length: 4 }).map((_, index) => (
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
            </div>
          </section>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="editorial-form-editor-shell">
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
            <Link href={`/admin/forms/${formId}`} className="editorial-form-editor-ghost-btn">
              Edit Formulir
            </Link>
          </div>
        </header>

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

  const exportPageSize = 500
  const exportPages = Math.max(1, Math.ceil(data.filteredItems / exportPageSize))
  const answerColumns = data.columns.filter((column) => column.name !== 'participantType')
  const firstAnswerColumns = answerColumns.slice(0, 3)
  const remainingAnswerColumns = answerColumns.slice(3)
  const hasParticipantType = data.hasParticipantType
  const hasQuiz = data.hasQuiz
  const hasFileFields = data.columns.some((col) => col.type === 'file') || data.items.some((item) => (item.files?.length ?? 0) > 0)
  const quizItems = data.items.filter((item) => item.meta.quiz)
  const passedQuizCount = quizItems.filter((item) => item.meta.quiz?.passed).length
  const failedQuizCount = quizItems.filter((item) => item.meta.quiz && !item.meta.quiz.passed).length
  const internalCount = data.items.filter((item) => item.meta.participantType === 'internal').length
  const externalCount = data.items.filter((item) => item.meta.participantType === 'external').length
  const averageQuizPercentage = quizItems.length > 0
    ? Math.round(
        (quizItems.reduce((sum, item) => {
          const quiz = item.meta.quiz
          if (!quiz) {
            return sum
          }

          return sum + ((quiz.score / Math.max(quiz.maxScore, 1)) * 100)
        }, 0) / quizItems.length) * 10
      ) / 10
    : null
  const passRate = quizItems.length > 0
    ? Math.round((passedQuizCount / quizItems.length) * 100)
    : null

  const bestQuizSubmission = data.items.reduce<SubmissionItem | null>((best, item) => {
    const currentPercentage = getQuizPercentage(item)
    const bestPercentage = best ? getQuizPercentage(best) : null

    if (currentPercentage === null) {
      return best
    }

    if (bestPercentage === null || currentPercentage > bestPercentage) {
      return item
    }

    return best
  }, null)

  const bestQuizPercentage = bestQuizSubmission ? getQuizPercentage(bestQuizSubmission) : null
  const firstVisibleItem = data.filteredItems > 0 ? ((data.page - 1) * data.pageSize) + 1 : 0
  const lastVisibleItem = Math.min(data.page * data.pageSize, data.filteredItems)

  const normalizedSearch = search.trim().toLowerCase()
  const filteredItems = data.items.filter((item) => {
    if (!normalizedSearch) {
      return true
    }
    const matchesAnswers = Object.values(item.answers).some((val) =>
      val.toLowerCase().includes(normalizedSearch)
    )
    const matchesId = item.id.toLowerCase().includes(normalizedSearch)
    const matchesParticipant = item.meta.participantType && getParticipantLabel(item.meta.participantType).toLowerCase().includes(normalizedSearch)
    return matchesAnswers || matchesId || matchesParticipant
  })

  return (
    <div className="editorial-form-editor-shell">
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
          <Link href={`/admin/forms/${data.form.id}/analytics`} className="editorial-form-editor-ghost-btn">
            Analitik Respon
          </Link>
          <Link href={`/admin/forms/${data.form.id}`} className="editorial-form-editor-ghost-btn">
            Edit Formulir
          </Link>
          {hasFileFields && (
            <button
              type="button"
              disabled={exportingZip}
              onClick={handleExportZip}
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
          {exportPages === 1 ? (
            <button
              type="button"
              disabled={exporting}
              onClick={(e) => handleExport(e, 1)}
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
                  const end = Math.min(exportPage * exportPageSize, data.filteredItems)

                  return (
                    <button
                      key={exportPage}
                      type="button"
                      disabled={exporting}
                      onClick={(e) => {
                        void handleExport(e, exportPage)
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
          )}
        </div>
      </header>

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
            <span>
              Lihat kiriman, evaluasi kuis, dan unduh semua hasil tersaring ke Excel.
            </span>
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

        {/* Tab Navigation */}
        <div
          className="submissions-tab-navigation"
          role="tablist"
          aria-label="Tampilan hasil kiriman"
        >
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

            <section className="forms-dashboard-stats" aria-label="Ringkasan kiriman">
          <article className="forms-dashboard-stat-card">
            <div className="forms-dashboard-stat-head">
              <span>Total Tersaring</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3v18" />
                <path d="M3 12h18" />
              </svg>
            </div>
            <strong>{numberFormatter.format(data.filteredItems)}</strong>
            <small>Berdasarkan filter saat ini.</small>
          </article>

          <article className="forms-dashboard-stat-card">
            <div className="forms-dashboard-stat-head">
                <span>Total Kiriman</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
                <path d="M14 3v6h6" />
              </svg>
            </div>
            <strong>{numberFormatter.format(data.totalItems)}</strong>
              <small>Semua kiriman untuk form ini.</small>
          </article>

          {hasParticipantType && (
            <article className="forms-dashboard-stat-card">
              <div className="forms-dashboard-stat-head">
                <span>Peserta Internal</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
                  <path d="M6 20a6 6 0 0 1 12 0" />
                </svg>
              </div>
              <strong>{numberFormatter.format(internalCount)}</strong>
              <small>Pada halaman ini: {numberFormatter.format(externalCount)} kiriman lain berasal dari peserta eksternal.</small>
            </article>
          )}

          {hasQuiz && (
            <article className="forms-dashboard-stat-card">
              <div className="forms-dashboard-stat-head">
                <span>Tingkat lulus kuis</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m3 17 6-6 4 4 8-8" />
                  <path d="M14 7h7v7" />
                </svg>
              </div>
              <strong>{passRate !== null ? `${passRate}%` : '-'}</strong>
              <small>
                Pada halaman ini: {numberFormatter.format(passedQuizCount)} lulus, {numberFormatter.format(failedQuizCount)} belum lulus.
              </small>
            </article>
          )}
        </section>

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

              {hasParticipantType && (
                <label className="submissions-dashboard-filter">
                  <span>Peserta</span>
                  <select
                    value={participantFilter}
                    onChange={(event) => setParticipantFilter(event.target.value as typeof participantFilter)}
                    className="forms-dashboard-select"
                  >
                    <option value="all">Semua peserta</option>
                    <option value="internal">Internal</option>
                    <option value="external">Eksternal</option>
                  </select>
                </label>
              )}

              {hasQuiz && (
                <label className="submissions-dashboard-filter">
                  <span>Kuis</span>
                  <select
                    value={quizFilter}
                    onChange={(event) => setQuizFilter(event.target.value as typeof quizFilter)}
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
                  onChange={(event) => setSortBy(event.target.value as typeof sortBy)}
                  className="forms-dashboard-select"
                >
                  <option value="newest">Terbaru</option>
                  <option value="oldest">Terlama</option>
                  {hasQuiz && <option value="score-desc">Skor tertinggi</option>}
                  {hasQuiz && <option value="score-asc">Skor terendah</option>}
                </select>
              </label>
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="admin-bulk-actions-bar submissions-bulk-bar">
              <span>{selectedIds.length} kiriman terpilih</span>
              <div className="admin-bulk-actions-buttons">
                <button
                  type="button"
                  onClick={handleBulkExport}
                  className="admin-bulk-action-btn primary"
                  disabled={exporting}
                >
                  {exporting ? 'Mengunduh...' : 'Ekspor Terpilih'}
                </button>
                {hasFileFields && (
                  <button
                    type="button"
                    onClick={handleBulkExportZip}
                    className="admin-bulk-action-btn secondary"
                    disabled={exportingZip}
                  >
                    {exportingZip ? 'Mengunduh ZIP...' : 'Ekspor Berkas (ZIP)'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPendingBulkDelete(true)}
                  className="admin-bulk-action-btn danger"
                >
                  Hapus Terpilih
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="admin-bulk-action-btn secondary"
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          <div className="forms-dashboard-table-wrap">
            {loading ? (
              <div className="submissions-dashboard-card-list">
                {Array.from({ length: 5 }).map((_, index) => (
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
            ) : data.totalItems === 0 ? (
              <div className="forms-dashboard-empty-state">
                <div className="admin-empty-icon-wrap" aria-hidden="true">
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 12h-6l-2 3h-4l-2-3H2" />
                    <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
                  </svg>
                </div>
                <h3>Belum Ada Kiriman Masuk</h3>
                {data.form.status === 'PUBLISHED' ? (
                  <>
                    <p>
                      Formulir ini sudah dipublikasikan tetapi belum menerima kiriman data. Bagikan tautan formulir kepada responden untuk mulai mengumpulkan tanggapan.
                    </p>
                    <div className="admin-empty-state-actions">
                      <button
                        type="button"
                        className="forms-dashboard-primary-button"
                        onClick={handleCopyPublicUrl}
                      >
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                        <span>{copiedPublicUrl ? 'Tautan Disalin!' : 'Salin Tautan Form'}</span>
                      </button>
                      <a
                        href={`/f/${encodeURIComponent(data.form.slug)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="forms-dashboard-secondary-button"
                      >
                        <span>Buka Form Publik</span>
                      </a>
                    </div>
                  </>
                ) : data.form.status === 'DRAFT' ? (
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
                    <p>
                      Formulir ini telah diarsipkan dan tidak lagi menerima kiriman data baru.
                    </p>
                    <div className="admin-empty-state-actions">
                      <Link href={`/admin/forms/${formId}`} className="forms-dashboard-secondary-button">
                        <span>Buka Form Editor</span>
                      </Link>
                    </div>
                  </>
                )}
              </div>
            ) : filteredItems.length === 0 ? (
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
                    onClick={handleResetFilters}
                  >
                    Reset Semua Filter
                  </button>
                </div>
              </div>
            ) : (
              <>
                {filteredItems.length > 0 && (
                  <div className="submissions-select-all-bar">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === filteredItems.length}
                      onChange={handleSelectAll}
                      id="select-all-submissions"
                      className="submissions-checkbox"
                    />
                    <label htmlFor="select-all-submissions">
                      Pilih Semua Kiriman di Halaman Ini
                    </label>
                  </div>
                )}
                <div className="submissions-dashboard-card-list">
                  {filteredItems.map((item) => {
                    const quizPercentage = getQuizPercentage(item)
                    const submittedAt = new Date(item.createdAt).toLocaleString('id-ID')

                    return (
                      <article key={item.id} className="submissions-dashboard-card">
                        <div className="submissions-dashboard-card-head">
                          <div className="submissions-card-lead">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(item.id)}
                              onChange={() => handleSelectItem(item.id)}
                              aria-label={`Pilih kiriman ${item.id}`}
                              className="submissions-checkbox"
                            />
                            <div className="submissions-dashboard-primary-cell">
                              <span>Waktu Submit</span>
                              <strong>{submittedAt}</strong>
                              <code>{item.id}</code>
                            </div>
                          </div>
                        <div className="submissions-dashboard-card-badges">
                          {hasParticipantType && (
                            <span className={`submissions-dashboard-participant-chip ${getParticipantClass(item.meta.participantType)}`}>
                              {getParticipantLabel(item.meta.participantType)}
                            </span>
                          )}
                          {hasQuiz && item.meta.quiz && (
                            <span className={`admin-quiz-status ${item.meta.quiz.passed ? 'pass' : 'fail'}`}>
                              {quizPercentage}% · {item.meta.quiz.passed ? 'Lulus' : 'Belum lulus'}
                            </span>
                          )}
                        </div>
                      </div>

                      <dl className="submissions-dashboard-answer-grid">
                        {firstAnswerColumns.map((column) => (
                          <div key={column.id} className={column.type === 'signature' ? 'signature' : undefined}>
                            <dt>{column.label}</dt>
                            <dd>
                              {column.type === 'signature' && isSignatureImage(item.answers[column.name]) ? (
                                <Image
                                  src={item.answers[column.name]}
                                  alt="Tanda tangan pengirim"
                                  width={220}
                                  height={90}
                                  unoptimized
                                  className="submissions-dashboard-signature-image"
                                />
                              ) : (
                                getAnswerPreview(item.answers[column.name], column.type, item.files)
                              )}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      {remainingAnswerColumns.length > 0 && (
                        <details className="submissions-dashboard-details">
                          <summary>Lihat {remainingAnswerColumns.length} jawaban lainnya</summary>
                          <dl className="submissions-dashboard-answer-grid expanded">
                            {remainingAnswerColumns.map((column) => (
                              <div key={column.id} className={column.type === 'signature' ? 'signature' : undefined}>
                                <dt>{column.label}</dt>
                                <dd>
                                  {column.type === 'signature' && isSignatureImage(item.answers[column.name]) ? (
                                    <Image
                                      src={item.answers[column.name]}
                                      alt="Tanda tangan pengirim"
                                      width={220}
                                      height={90}
                                      unoptimized
                                      className="submissions-dashboard-signature-image"
                                    />
                                  ) : (
                                    getAnswerPreview(item.answers[column.name], column.type, item.files)
                                  )}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      )}

                      {/* Attachments Section (FILE-20, FILE-21, FILE-22) */}
                      <div className="submissions-dashboard-attachments">
                        <div className="submissions-attachments-head">
                          <strong className="submissions-attachments-title">
                            Lampiran Berkas ({item.files?.length ?? 0})
                          </strong>
                          <label className="forms-dashboard-action-link submissions-upload-label">
                            <input
                              type="file"
                              style={{ display: 'none' }}
                              disabled={uploadingSubmissionId === item.id}
                              onChange={(e) => {
                                const file = e.target.files?.[0]
                                if (file) {
                                  void handleAdminUploadFile(item.id, file)
                                  e.target.value = ''
                                }
                              }}
                            />
                            {uploadingSubmissionId === item.id ? 'Mengunggah...' : '+ Unggah Lampiran'}
                          </label>
                        </div>

                        {item.files && item.files.length > 0 ? (
                          <div className="submissions-attachments-list">
                            {item.files.map((file) => (
                              <div key={file.id} className="submissions-attachment-row">
                                <div className="submissions-attachment-meta">
                                  <span className="submissions-attachment-badge">
                                    {file.origin === 'admin' ? 'Admin' : 'Peserta'}
                                  </span>
                                  <span className={`submissions-attachment-badge ${file.status === 'SYNCED' ? 'synced' : 'pending'}`}>
                                    {file.status === 'SYNCED' ? 'Tersinkron' : 'Menunggu sinkronisasi'}
                                  </span>
                                  <span className="submissions-attachment-name" title={file.originalFilename}>
                                    {file.originalFilename}
                                  </span>
                                  <span className="submissions-attachment-size">
                                    ({formatFileSize(file.size)})
                                  </span>
                                </div>
                                <a
                                  href={`/api/files/${encodeURIComponent(file.id)}`}
                                  download
                                  className="forms-dashboard-action-link"
                                >
                                  Unduh
                                </a>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="submissions-attachment-empty">
                            Belum ada berkas terlampir pada kiriman ini.
                          </p>
                        )}
                      </div>

                      {hasQuiz && item.meta.quiz && (
                        <div className="submissions-dashboard-quiz-card">
                          <strong>{item.meta.quiz.score}/{item.meta.quiz.maxScore}</strong>
                          <span>{item.meta.quiz.correctAnswers} benar dari {item.meta.quiz.totalQuestions} soal</span>
                        </div>
                      )}

                      <div className="submissions-dashboard-card-actions">
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(item.id)}
                          className="forms-dashboard-action-link danger"
                          title="Hapus kiriman"
                        >
                          Hapus
                        </button>
                      </div>
                    </article>
                  )
                })}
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

        <section className="forms-dashboard-insights submissions-dashboard-insights">
          <article className="forms-dashboard-panel submissions-dashboard-breakdown-panel">
            <div className="forms-dashboard-panel-header compact">
                <div>
                  <p className="forms-dashboard-overline">Ringkasan</p>
                  <h2>Komposisi Hasil</h2>
                  <p>Pada halaman ini.</p>
                </div>
              </div>

            <div className="submissions-dashboard-breakdown-list">
              {hasParticipantType && (
                <div className="submissions-dashboard-breakdown-item">
                  <div>
                    <strong>Peserta Internal</strong>
                    <span>{numberFormatter.format(internalCount)} kiriman</span>
                  </div>
                  <div className="submissions-dashboard-breakdown-meter" aria-hidden="true">
                    <span style={{ width: `${data.items.length > 0 ? Math.max(10, Math.round((internalCount / data.items.length) * 100)) : 0}%` }} />
                  </div>
                </div>
              )}

              {hasParticipantType && (
                <div className="submissions-dashboard-breakdown-item">
                  <div>
                    <strong>Peserta Eksternal</strong>
                    <span>{numberFormatter.format(externalCount)} kiriman</span>
                  </div>
                  <div className="submissions-dashboard-breakdown-meter muted" aria-hidden="true">
                    <span style={{ width: `${data.items.length > 0 ? Math.max(10, Math.round((externalCount / data.items.length) * 100)) : 0}%` }} />
                  </div>
                </div>
              )}

              {hasQuiz && (
                <div className="submissions-dashboard-breakdown-item">
                  <div>
                    <strong>Kelulusan kuis</strong>
                    <span>{passRate !== null ? `${passRate}% tingkat kelulusan` : 'Belum ada nilai'}</span>
                  </div>
                  <div className="submissions-dashboard-breakdown-meter accent" aria-hidden="true">
                    <span style={{ width: `${passRate !== null ? Math.max(12, passRate) : 0}%` }} />
                  </div>
                </div>
              )}
            </div>
          </article>

          <article className="forms-dashboard-highlight-card">
              <div className="forms-dashboard-highlight-copy">
                <p className="forms-dashboard-overline dark">Sorotan utama</p>
                <strong>{bestQuizPercentage !== null ? `${bestQuizPercentage}%` : numberFormatter.format(data.items.length)}</strong>
                <h3>{bestQuizSubmission ? 'Nilai Tertinggi' : 'Kiriman Aktif'}</h3>
                <p>
                  {bestQuizSubmission
                    ? `Kiriman terbaik memiliki skor ${bestQuizSubmission.meta.quiz?.score}/${bestQuizSubmission.meta.quiz?.maxScore} dan dikirim pada ${new Date(bestQuizSubmission.createdAt).toLocaleString('id-ID')}.`
                    : 'Belum ada data kuis. Gunakan panel ini untuk memantau volume kiriman aktif.'}
                </p>
              </div>

            <dl className="forms-dashboard-highlight-list">
              <div>
                  <dt>Halaman ini</dt>
                <dd>{numberFormatter.format(data.items.length)}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{numberFormatter.format(data.totalItems)}</dd>
              </div>
              <div>
                  <dt>Lulus</dt>
                <dd>{numberFormatter.format(passedQuizCount)}</dd>
              </div>
              <div>
                  <dt>Rata-rata</dt>
                <dd>{averageQuizPercentage !== null ? `${averageQuizPercentage}%` : '-'}</dd>
              </div>
            </dl>
          </article>
        </section>
        </div>
      )}

      {activeTab === 'ai-analysis' && (
        <div id="submissions-panel-ai" role="tabpanel" aria-labelledby="submissions-tab-ai" className="submissions-ai-analysis-container">
          <div className="submissions-ai-card">
            <div className="submissions-ai-header">
              <div className="submissions-ai-title-wrap">
                <div className="submissions-ai-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                  </svg>
                </div>
                <div>
                  <h2 className="submissions-ai-title">Analisis Sentimen &amp; Kualitatif AI</h2>
                  <p className="submissions-ai-subtitle">
                    Ringkasan masukan, sentimen, dan pola jawaban berbasis model bahasa.
                  </p>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={generateAiAnalysis}
                  disabled={generatingAnalysis || loading}
                  className="editorial-form-editor-primary-btn"
                >
                  {generatingAnalysis ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      <span>Menganalisis ({data.filteredItems} Respon)...</span>
                    </>
                  ) : aiAnalysis ? (
                    <span>Perbarui Analisis AI</span>
                  ) : (
                    <span>Mulai Analisis AI</span>
                  )}
                </button>
              </div>
            </div>

            {aiAnalysis && (
              <div className="submissions-ai-meta-grid">
                <div className="submissions-ai-meta-item">
                  <span className="submissions-ai-meta-label">Sampel Dianalisis</span>
                  <strong className="submissions-ai-meta-value">{aiAnalysis.analyzedCount} Kiriman</strong>
                </div>
                <div className="submissions-ai-meta-item">
                  <span className="submissions-ai-meta-label">Model AI</span>
                  <strong className="submissions-ai-meta-value mono">{aiAnalysis.modelUsed}</strong>
                </div>
                <div className="submissions-ai-meta-item">
                  <span className="submissions-ai-meta-label">Terakhir Diperbarui</span>
                  <strong className="submissions-ai-meta-value">{new Date(aiAnalysis.updatedAt).toLocaleString('id-ID')}</strong>
                </div>
              </div>
            )}
          </div>

          {loadingAnalysis ? (
            <div className="submissions-ai-loading" aria-busy="true">
              <span className="spinner" aria-hidden="true" />
              <p>Memuat hasil analisis AI dari database...</p>
            </div>
          ) : analysisError ? (
            <div className="submissions-ai-error" role="alert">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{analysisError}</span>
            </div>
          ) : aiAnalysis ? (
            <div className="submissions-ai-report">
              <MarkdownRenderer content={aiAnalysis.analysisText} />
            </div>
          ) : (
            <div className="submissions-ai-empty">
              <h3>Belum Ada Analisis AI</h3>
              <p>
                Hasil analisis kualitatif belum dibuat untuk formulir ini. Jalankan analisis untuk merangkum kiriman masuk.
              </p>
              <button
                type="button"
                onClick={generateAiAnalysis}
                disabled={generatingAnalysis || loading}
                className="editorial-form-editor-primary-btn"
              >
                {generatingAnalysis ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    <span>Menganalisis ({data.filteredItems} Respon)...</span>
                  </>
                ) : (
                  <span>Mulai Analisis AI Pertama</span>
                )}
              </button>
            </div>
          )}
        </div>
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
              <button
                type="button"
                className="admin-link-btn"
                onClick={() => setPendingDeleteId(null)}
                disabled={deleting}
              >
                Batal
              </button>
              <button
                type="button"
                className="admin-delete-confirm-btn"
                onClick={() => handleDelete(pendingDeleteId)}
                disabled={deleting}
              >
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
              <button
                type="button"
                className="admin-link-btn"
                onClick={() => setPendingBulkDelete(false)}
                disabled={deleting}
              >
                Batal
              </button>
              <button
                type="button"
                className="admin-delete-confirm-btn"
                onClick={executeBulkDelete}
                disabled={deleting}
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Massal'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

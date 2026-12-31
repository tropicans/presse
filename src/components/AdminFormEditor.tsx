'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import DescriptionEditor from '@/components/form-editor/DescriptionEditor'
import {
  fetchAdminFormDetail,
  patchAdminFormDetail,
} from '@/components/form-editor/editor-api'
import {
  addFieldToForm,
  appendOptionInForm,
  applyBulkOptionsInForm,
  combineAllStepsToOne,
  duplicateFieldInForm,
  insertOptionAfterInForm,
  moveFieldInForm,
  remapSavedFieldIds,
  removeOptionInForm,
  removePageFromForm,
  splitOneQuestionPerStep,
  updateFieldInForm,
  updateOptionInForm,
} from '@/components/form-editor/editor-mutations'
import EditorStatusBar from '@/components/form-editor/EditorStatusBar'
import EditorTabsBar from '@/components/form-editor/EditorTabsBar'
import EditorToolbar from '@/components/form-editor/EditorToolbar'
import EditorTopbar from '@/components/form-editor/EditorTopbar'
import QuestionsListPanel from '@/components/form-editor/QuestionsListPanel'
import SettingsTab from '@/components/form-editor/SettingsTab'
import StepFilterTabs from '@/components/form-editor/StepFilterTabs'
import StepsTab from '@/components/form-editor/StepsTab'
import {
  clearPreviewSnapshot,
  createFormSnapshot,
  createPage,
  getPublicFormPath,
  getPublicFormUrl,
  getShareText,
  openShareWindow,
  persistPreviewSnapshot,
  type AdminFormDetail,
  type EditableField,
  type EditorTabId,
} from '@/components/form-editor/types'
import {
  buildSyncedFieldKeyMap,
  canAutoSaveForm,
  countActiveConditionalRoutes,
  getFormValidationErrors,
  restoreDeletedField,
  type DeletedFieldUndoState,
} from '@/lib/admin-form-editor-utils'

interface Props {
  formId: string
}

export default function AdminFormEditor({ formId }: Props) {
  const router = useRouter()
  const [form, setForm] = useState<AdminFormDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [lastSavedSnapshot, setLastSavedSnapshot] = useState<string | null>(null)
  const [bulkText, setBulkText] = useState('')
  const [bulkFieldId, setBulkFieldId] = useState<string | null>(null)
  const [activeEditorTab, setActiveEditorTab] = useState<EditorTabId>('questions')
  const [showDescriptionEditor, setShowDescriptionEditor] = useState(false)
  const [activeStepTab, setActiveStepTab] = useState<string>('all')
  const [collapsedFieldIds, setCollapsedFieldIds] = useState<Set<string>>(new Set())
  const [showOutline, setShowOutline] = useState(true)
  const [highlightedFieldId, setHighlightedFieldId] = useState<string | null>(null)
  const [autoNewStepOnAdd, setAutoNewStepOnAdd] = useState(false)
  const [pendingNavigationHref, setPendingNavigationHref] = useState<string | null>(null)
  const [pendingMergeConfirm, setPendingMergeConfirm] = useState<number | null>(null)
  const [deletedFieldUndo, setDeletedFieldUndo] = useState<DeletedFieldUndoState | null>(null)
  const [expandedAdvancedFieldIds, setExpandedAdvancedFieldIds] = useState<Set<string>>(new Set())
  const [expandedRouteKeys, setExpandedRouteKeys] = useState<Set<string>>(new Set())
  const [pendingFocusFieldId, setPendingFocusFieldId] = useState<string | null>(null)
  const [pendingFocusOptionKey, setPendingFocusOptionKey] = useState<string | null>(null)
  const [titleError, setTitleError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [emptyStepErrorIds, setEmptyStepErrorIds] = useState<Set<string>>(() => new Set())
  const [fieldKeyMap, setFieldKeyMap] = useState<Map<string, string>>(() => new Map())

  const titleInputRef = useRef<HTMLTextAreaElement>(null)
  const labelInputRefs = useRef<Map<string, HTMLInputElement | HTMLTextAreaElement>>(new Map())
  const optionInputRefs = useRef<Map<string, HTMLInputElement>>(new Map())
  const handleSaveRef = useRef<(overrideStatus?: AdminFormDetail['status']) => Promise<void>>(async () => {})
  const latestSnapshotRef = useRef<string | null>(null)
  const undoTimerRef = useRef<number | null>(null)

  const getFieldReactKey = (fieldId: string) => fieldKeyMap.get(fieldId) ?? fieldId

  const clearFieldError = (fieldId: string) => {
    setFieldErrors((prev) => {
      if (!(fieldId in prev)) return prev
      const next = { ...prev }
      delete next[fieldId]
      return next
    })
  }

  const syncFieldKeysAfterSave = (
    submittedFields: ReadonlyArray<{ id: string }>,
    persistedFields: ReadonlyArray<{ id: string }>,
  ) => {
    setFieldKeyMap((prev) => buildSyncedFieldKeyMap(prev, submittedFields, persistedFields))
  }

  const clearValidationState = () => {
    setTitleError(null)
    setFieldErrors({})
    setEmptyStepErrorIds(new Set())
  }

  const loadForm = async () => {
    setLoading(true)
    setError(null)

    try {
      const data = await fetchAdminFormDetail(formId)
      setForm(data)
      setFieldKeyMap(new Map(data.fields.map((field) => [field.id, field.id])))
      setLastSavedSnapshot(createFormSnapshot(data))
      setActiveStepTab(data.pages[0]?.id ?? 'all')
      clearValidationState()
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Gagal memuat form. Periksa koneksi lalu coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadForm()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId])

  useEffect(() => {
    if (!form) return
    try {
      persistPreviewSnapshot(form)
    } catch {}
  }, [form])

  useEffect(() => {
    const clearCurrentPreviewSnapshot = () => {
      try {
        clearPreviewSnapshot(formId)
      } catch {}
    }

    window.addEventListener('pagehide', clearCurrentPreviewSnapshot)
    return () => {
      window.removeEventListener('pagehide', clearCurrentPreviewSnapshot)
      clearCurrentPreviewSnapshot()
    }
  }, [formId])

  const isDirty = useMemo(() => {
    if (!form || !lastSavedSnapshot) return false
    return createFormSnapshot(form) !== lastSavedSnapshot
  }, [form, lastSavedSnapshot])

  const visibleFields = useMemo(() => {
    if (!form) return []
    if (form.pages.length <= 1 || activeStepTab === 'all') return form.fields
    return form.fields.filter((field) => field.pageId === activeStepTab)
  }, [form, activeStepTab])

  const activeEmptyStepErrorIds = useMemo(() => {
    if (!form || emptyStepErrorIds.size === 0) return new Set<string>()
    const next = new Set<string>()
    for (const page of form.pages) {
      if (emptyStepErrorIds.has(page.id) && !form.fields.some((f) => f.pageId === page.id)) {
        next.add(page.id)
      }
    }
    return next
  }, [form, emptyStepErrorIds])

  const questionErrorCount = (titleError ? 1 : 0) + Object.keys(fieldErrors).length

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirty])

  useEffect(() => {
    latestSnapshotRef.current = form ? createFormSnapshot(form) : null
  }, [form])

  useEffect(() => {
    if (!pendingFocusFieldId || !form) return
    const cardEl = document.getElementById(`field-card-${pendingFocusFieldId}`)
    const inputEl = labelInputRefs.current.get(pendingFocusFieldId)
    if (!cardEl && !inputEl) return

    const timer = window.setTimeout(() => {
      cardEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      inputEl?.focus()
      setPendingFocusFieldId(null)
    }, 60)

    return () => window.clearTimeout(timer)
  }, [pendingFocusFieldId, form])

  useEffect(() => {
    if (!pendingFocusOptionKey || !form) return
    const inputEl = optionInputRefs.current.get(pendingFocusOptionKey)
    if (!inputEl) return

    const timer = window.setTimeout(() => {
      inputEl.focus()
      inputEl.select()
      setPendingFocusOptionKey(null)
    }, 30)

    return () => window.clearTimeout(timer)
  }, [pendingFocusOptionKey, form])

  useEffect(() => {
    const handleSaveShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void handleSaveRef.current()
      }
    }
    window.addEventListener('keydown', handleSaveShortcut)
    return () => window.removeEventListener('keydown', handleSaveShortcut)
  }, [])

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!pendingNavigationHref && pendingMergeConfirm === null) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (pendingMergeConfirm !== null) {
          setPendingMergeConfirm(null)
        } else {
          setPendingNavigationHref(null)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pendingNavigationHref, pendingMergeConfirm])

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (isDirty) {
      e.preventDefault()
      setPendingNavigationHref(href)
    }
  }

  const getBranchTargetPages = (pageId: string) => {
    if (!form) return []
    const currentPageIndex = form.pages.findIndex((page) => page.id === pageId)
    return currentPageIndex >= 0
      ? form.pages.slice(currentPageIndex + 1)
      : form.pages.slice(1)
  }

  const getStepLabel = (pageId: string) => {
    if (pageId === '__SUBMIT__') return 'pengiriman form'
    if (!form) return 'langkah berikutnya'
    const pageIndex = form.pages.findIndex((item) => item.id === pageId)
    return pageIndex >= 0 ? `Langkah ${pageIndex + 1}` : 'langkah berikutnya'
  }

  const getStepFieldCount = (pageId: string) => {
    return form?.fields.filter((field) => field.pageId === pageId).length ?? 0
  }

  const toggleAdvancedField = (reactKey: string) => {
    setExpandedAdvancedFieldIds((prev) => {
      const next = new Set(prev)
      if (next.has(reactKey)) next.delete(reactKey)
      else next.add(reactKey)
      return next
    })
  }

  const toggleRouteControl = (routeKey: string) => {
    setExpandedRouteKeys((prev) => {
      const next = new Set(prev)
      if (next.has(routeKey)) next.delete(routeKey)
      else next.add(routeKey)
      return next
    })
  }

  const updateField = (fieldId: string, patch: Partial<EditableField>) => {
    clearFieldError(fieldId)
    setForm((current) => (current ? updateFieldInForm(current, fieldId, patch) : current))
  }

  const removeField = (fieldId: string) => {
    if (!form || form.fields.length <= 1) return
    const index = form.fields.findIndex((field) => field.id === fieldId)
    if (index === -1) return

    clearFieldError(fieldId)
    const removedField = form.fields[index]
    const wasCollapsed = collapsedFieldIds.has(fieldId)

    setForm((current) => {
      if (!current || current.fields.length <= 1) return current
      return {
        ...current,
        fields: current.fields.filter((field) => field.id !== fieldId),
      }
    })
    setCollapsedFieldIds((prev) => {
      const next = new Set(prev)
      next.delete(fieldId)
      return next
    })

    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current)
    }
    setDeletedFieldUndo({ field: removedField, index, wasCollapsed })
    undoTimerRef.current = window.setTimeout(() => {
      setDeletedFieldUndo(null)
      undoTimerRef.current = null
    }, 5000)
  }

  const handleUndoDeleteField = () => {
    if (!deletedFieldUndo) return
    const undo = deletedFieldUndo

    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current)
      undoTimerRef.current = null
    }
    setDeletedFieldUndo(null)

    setForm((current) => {
      if (!current) return current
      return {
        ...current,
        fields: restoreDeletedField(current.fields, current.pages, undo),
      }
    })

    if (undo.wasCollapsed) {
      setCollapsedFieldIds((prev) => {
        const next = new Set(prev)
        next.add(undo.field.id)
        return next
      })
    }
  }

  const toggleFieldCollapse = (fieldId: string) => {
    setCollapsedFieldIds((prev) => {
      const next = new Set(prev)
      if (next.has(fieldId)) next.delete(fieldId)
      else next.add(fieldId)
      return next
    })
  }

  const expandAll = () => setCollapsedFieldIds(new Set())
  const collapseAll = () => {
    if (!form) return
    setCollapsedFieldIds(new Set(visibleFields.map((f) => f.id)))
  }

  const duplicateField = (fieldId: string) => {
    setForm((current) => {
      if (!current) return current
      const { form: nextForm, cloneId } = duplicateFieldInForm(current, fieldId)
      if (cloneId) {
        setCollapsedFieldIds((prev) => {
          const next = new Set(prev)
          next.delete(cloneId)
          return next
        })
      }
      return nextForm
    })
  }

  const handleJumpToField = (fieldId: string, pageId: string) => {
    setActiveEditorTab('questions')
    if (activeStepTab !== 'all' && activeStepTab !== pageId) {
      setActiveStepTab(pageId)
    }

    setCollapsedFieldIds((prev) => {
      if (!prev.has(fieldId)) return prev
      const next = new Set(prev)
      next.delete(fieldId)
      return next
    })

    setHighlightedFieldId(fieldId)
    window.setTimeout(() => {
      document.getElementById(`field-card-${fieldId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 100)
    window.setTimeout(() => {
      setHighlightedFieldId((prev) => (prev === fieldId ? null : prev))
    }, 2000)
  }

  const moveField = (fieldId: string, direction: 'up' | 'down') => {
    setForm((current) => (current ? moveFieldInForm(current, fieldId, direction) : current))
  }

  const autoSplitOneQuestionPerStep = () => {
    setForm((current) => (current ? splitOneQuestionPerStep(current) : current))
    setActiveStepTab('all')
    setMessage('Berhasil memecah setiap pertanyaan menjadi 1 langkah tersendiri.')
  }

  const executeCombineAllToOneStep = () => {
    setForm((current) => (current ? combineAllStepsToOne(current) : current))
    setExpandedRouteKeys(new Set())
    setActiveStepTab('all')
    setPendingMergeConfirm(null)
    setMessage('Semua pertanyaan berhasil digabungkan ke dalam 1 langkah.')
  }

  const combineAllToOneStep = () => {
    if (!form || form.pages.length <= 1) return
    const activeRouteCount = countActiveConditionalRoutes(form.fields)
    if (activeRouteCount > 0) {
      setPendingMergeConfirm(activeRouteCount)
      return
    }
    executeCombineAllToOneStep()
  }

  const addField = (type: EditableField['type']) => {
    if (!form) return
    const { form: nextForm, createdFieldId } = addFieldToForm(form, type, activeStepTab, autoNewStepOnAdd)
    setForm(nextForm)
    setCollapsedFieldIds((prev) => {
      const next = new Set(prev)
      next.delete(createdFieldId)
      return next
    })
    if (autoNewStepOnAdd) setActiveStepTab('all')
    setPendingFocusFieldId(createdFieldId)
  }

  const addPage = () => {
    const newPage = createPage()
    setForm((current) => (current ? { ...current, pages: [...current.pages, newPage] } : current))
    setActiveStepTab(newPage.id)
  }

  const removePage = (pageId: string) => {
    setForm((current) => (current ? removePageFromForm(current, pageId) : current))
    setActiveStepTab((currentTab) => (currentTab === pageId ? 'all' : currentTab))
  }

  const updateOption = (
    fieldId: string,
    optionIndex: number,
    patch: Partial<EditableField['options'][number]>,
  ) => {
    clearFieldError(fieldId)
    setForm((current) => (current ? updateOptionInForm(current, fieldId, optionIndex, patch) : current))
  }

  const addOption = (fieldId: string) => {
    clearFieldError(fieldId)
    setForm((current) => (current ? appendOptionInForm(current, fieldId) : current))
  }

  const insertOptionAfter = (fieldId: string, optionIndex: number, fieldReactKey: string) => {
    clearFieldError(fieldId)
    setForm((current) => (current ? insertOptionAfterInForm(current, fieldId, optionIndex) : current))
    setPendingFocusOptionKey(`${fieldReactKey}:${optionIndex + 1}`)
  }

  const removeOption = (fieldId: string, optionIndex: number) => {
    clearFieldError(fieldId)
    setForm((current) => (current ? removeOptionInForm(current, fieldId, optionIndex) : current))
  }

  const handleSaveBulk = (fieldId: string, replaceAll: boolean) => {
    setForm((current) => {
      if (!current) return current
      return applyBulkOptionsInForm(current, fieldId, bulkText, replaceAll) ?? current
    })
    clearFieldError(fieldId)
    setBulkFieldId(null)
    setBulkText('')
  }

  const handleCopyPublicUrl = async () => {
    if (!form) return
    const path = getPublicFormPath(form)
    if (!path) return

    try {
      await navigator.clipboard.writeText(getPublicFormUrl(path))
      setCopied(true)
      setMessage(`Link form ${form.slug} berhasil disalin`)
      setError(null)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Gagal menyalin link form')
      setMessage(null)
    }
  }

  const handleShareWhatsApp = () => {
    if (!form) return
    const path = getPublicFormPath(form)
    if (!path) return
    openShareWindow(`https://api.whatsapp.com/send?text=${encodeURIComponent(getShareText(form, getPublicFormUrl(path)))}`)
  }

  const handleShareX = () => {
    if (!form) return
    const path = getPublicFormPath(form)
    if (!path) return
    const publicUrl = getPublicFormUrl(path)
    openShareWindow(`https://twitter.com/intent/tweet?text=${encodeURIComponent(`Isi form "${form.title}" di sini`)}&url=${encodeURIComponent(publicUrl)}`)
  }

  const handleShareThreads = () => {
    if (!form) return
    const path = getPublicFormPath(form)
    if (!path) return
    openShareWindow(`https://www.threads.net/intent/post?text=${encodeURIComponent(getShareText(form, getPublicFormUrl(path)))}`)
  }

  const handleOpenPreviewTab = (device: 'desktop' | 'mobile' = 'desktop') => {
    if (!form) return
    try {
      persistPreviewSnapshot(form)
    } catch {
      setError('Gagal menyiapkan pratinjau tab baru')
      setMessage(null)
      return
    }
    window.open(`/admin/forms/${form.id}/preview?device=${device}`, '_blank', 'noopener,noreferrer')
  }

  const handleSave = async (overrideStatus?: AdminFormDetail['status']) => {
    if (!form) return
    const nextForm: AdminFormDetail = overrideStatus ? { ...form, status: overrideStatus } : form
    const validation = getFormValidationErrors(nextForm)

    setTitleError(validation.titleError)
    setFieldErrors(validation.fieldErrors)
    setEmptyStepErrorIds(new Set(validation.emptyStepIds))

    if (validation.summaryMessage) {
      setMessage(null)
      setError(validation.summaryMessage)

      if (validation.titleError) {
        setActiveEditorTab('questions')
        window.setTimeout(() => {
          titleInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          titleInputRef.current?.focus()
        }, 50)
      } else if (validation.firstInvalidFieldId) {
        const offendingField = nextForm.fields.find((field) => field.id === validation.firstInvalidFieldId)
        if (offendingField) {
          handleJumpToField(offendingField.id, offendingField.pageId)
          if (!offendingField.label.trim()) setPendingFocusFieldId(offendingField.id)
        }
      } else if (validation.emptyStepIds.length > 0) {
        setActiveEditorTab('steps')
      }
      return
    }

    const submittedSnapshot = createFormSnapshot(nextForm)
    const submittedFields = nextForm.fields.map((field) => ({ id: field.id }))
    setSaving(true)
    setMessage(null)
    setError(null)

    try {
      const persistedForm = await patchAdminFormDetail(formId, nextForm)
      syncFieldKeysAfterSave(submittedFields, persistedForm.fields)
      setLastSavedSnapshot(createFormSnapshot(persistedForm))
      clearValidationState()

      if (latestSnapshotRef.current === submittedSnapshot || overrideStatus) {
        setForm(persistedForm)
      } else {
        setForm((current) => (current ? remapSavedFieldIds(current, submittedFields, persistedForm.fields) : current))
      }
      setMessage(overrideStatus === 'PUBLISHED' ? 'Form berhasil dipublikasikan' : 'Form berhasil diperbarui')
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Gagal menyimpan perubahan')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    handleSaveRef.current = handleSave
  })

  const handleDiscardChanges = () => {
    if (!form || !lastSavedSnapshot) return
    const snapshot = JSON.parse(lastSavedSnapshot) as Omit<AdminFormDetail, 'id' | 'slug'>
    setForm({ ...form, ...snapshot })
    clearValidationState()
    setMessage(null)
    setError(null)
  }

  useEffect(() => {
    if (!isDirty || saving || !form) return
    if (!canAutoSaveForm(form)) return
    const timer = window.setTimeout(() => {
      void handleSave()
    }, 3000)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, isDirty, saving])

  if (loading) {
    return (
      <main className="admin-wrapper">
        <div className="editorial-editor-state-card" aria-busy="true">
          <div className="admin-skeleton-line medium" />
          <div className="admin-skeleton-line full" />
          <p>Memuat editor formulir...</p>
        </div>
      </main>
    )
  }

  if (!form) {
    return (
      <main className="admin-wrapper">
        <div className="editorial-editor-state-card" role="alert">
          <h1 className="editorial-editor-title">Form Tidak Dapat Dimuat</h1>
          <p>{error || 'Form tidak ditemukan'}</p>
          <div className="admin-empty-state-actions">
            <button type="button" className="admin-primary-btn" onClick={() => void loadForm()}>
              Coba Lagi
            </button>
            <Link href="/admin/forms" className="admin-secondary-btn">
              Kembali ke Daftar Form
            </Link>
          </div>
        </div>
      </main>
    )
  }

  const publicFormPath = getPublicFormPath(form, isDirty)
  const usesAttendanceMode = form.mode === 'ATTENDANCE'
  const usesQuizScoring = form.mode === 'QUIZ' || form.mode === 'ATTENDANCE'

  const toolbarTargetLabel = activeStepTab === 'all' || form.pages.length <= 1
    ? getStepLabel(form.pages[form.pages.length - 1]?.id ?? '')
    : getStepLabel(activeStepTab)

  return (
    <div className="editorial-form-editor-shell">
      <EditorTopbar
        formId={form.id}
        status={form.status}
        isDirty={isDirty}
        saving={saving}
        publishLabel="Publikasikan"
        onLinkClick={handleLinkClick}
        onPreview={() => handleOpenPreviewTab('desktop')}
        onDiscard={handleDiscardChanges}
        onSave={() => void handleSave()}
        onPublish={() => void handleSave('PUBLISHED')}
      />

      <main className="editorial-form-editor-content">
        {(message || error) && (
          <div className={`admin-builder-alert ${error ? 'error' : 'success'}`} role={error ? 'alert' : 'status'}>
            {error || message}
          </div>
        )}

        <h1 className="editorial-editor-title">{form.title || 'Editor Formulir'}</h1>

        <EditorStatusBar
          form={form}
          isDirty={isDirty}
          saving={saving}
          onLinkClick={handleLinkClick}
        />

        <EditorTabsBar
          activeTab={activeEditorTab}
          onSelectTab={setActiveEditorTab}
          tabs={[
            {
              id: 'questions',
              label: 'Pertanyaan',
              count: form.fields.length,
              errorCount: questionErrorCount,
              errorTitle: `${questionErrorCount} masalah perlu diperbaiki`,
            },
            {
              id: 'steps',
              label: 'Langkah & Alur',
              count: form.pages.length,
              errorCount: activeEmptyStepErrorIds.size,
              errorTitle: `${activeEmptyStepErrorIds.size} langkah masih kosong`,
            },
            {
              id: 'settings',
              label: 'Pengaturan & Bagikan',
            },
          ]}
        />

        <div className="editorial-editor-single-col">
          {activeEditorTab === 'questions' && (
            <section
              id="editor-tab-questions"
              role="tabpanel"
              className="admin-builder-panel editorial-form-editor-panel editorial-form-editor-structure-panel"
            >
              <div className="editorial-editor-header-card">
                <label className="admin-builder-field">
                  <span>Judul formulir</span>
                  <textarea
                    ref={titleInputRef}
                    value={form.title}
                    onChange={(e) => {
                      setTitleError(null)
                      setForm({ ...form, title: e.target.value.replace(/\r?\n/g, ' ') })
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.preventDefault()
                    }}
                    className="admin-builder-textarea admin-builder-title-textarea"
                    aria-invalid={Boolean(titleError)}
                    rows={2}
                    placeholder="Judul formulir"
                  />
                  {titleError && (
                    <span className="admin-builder-field-error" role="alert">{titleError}</span>
                  )}
                </label>

                <div className="editorial-editor-desc-toggle-row">
                  <button
                    type="button"
                    className="admin-builder-disclosure-btn"
                    aria-expanded={showDescriptionEditor}
                    onClick={() => setShowDescriptionEditor((prev) => !prev)}
                  >
                    {showDescriptionEditor
                      ? '▾ Sembunyikan deskripsi'
                      : form.description?.trim()
                        ? '▸ Ubah deskripsi'
                        : '+ Tambah deskripsi'}
                  </button>
                  {!showDescriptionEditor && form.description?.trim() && (
                    <span className="editorial-editor-desc-snippet">
                      {form.description.replace(/\s+/g, ' ').trim()}
                    </span>
                  )}
                </div>

                {showDescriptionEditor && (
                  <DescriptionEditor
                    description={form.description ?? ''}
                    onChange={(value) => setForm({ ...form, description: value })}
                  />
                )}
              </div>

              <StepFilterTabs
                pages={form.pages}
                totalFields={form.fields.length}
                activeStepTab={activeStepTab}
                onSelectTab={setActiveStepTab}
                getStepFieldCount={getStepFieldCount}
              />

              <EditorToolbar
                variant="top"
                targetLabel={toolbarTargetLabel}
                autoNewStepOnAdd={autoNewStepOnAdd}
                onToggleAutoNewStep={setAutoNewStepOnAdd}
                onAddField={addField}
              />

              <QuestionsListPanel
                form={form}
                visibleFields={visibleFields}
                activeStepTab={activeStepTab}
                collapsedFieldIds={collapsedFieldIds}
                highlightedFieldId={highlightedFieldId}
                expandedAdvancedFieldIds={expandedAdvancedFieldIds}
                expandedRouteKeys={expandedRouteKeys}
                fieldErrors={fieldErrors}
                usesQuizScoring={usesQuizScoring}
                bulkFieldId={bulkFieldId}
                bulkText={bulkText}
                getFieldReactKey={getFieldReactKey}
                onExpandAll={expandAll}
                onCollapseAll={collapseAll}
                onToggleCollapse={toggleFieldCollapse}
                onMoveField={moveField}
                onDuplicateField={duplicateField}
                onRemoveField={removeField}
                onUpdateField={updateField}
                onToggleAdvanced={toggleAdvancedField}
                onToggleRouteControl={toggleRouteControl}
                onUpdateOption={updateOption}
                onAddOption={addOption}
                onInsertOptionAfter={insertOptionAfter}
                onRemoveOption={removeOption}
                onSetBulkField={(id, text = '') => {
                  setBulkFieldId(id)
                  setBulkText(text)
                }}
                onSaveBulk={handleSaveBulk}
                onLabelInputRef={(id, el) => {
                  if (el) labelInputRefs.current.set(id, el)
                  else labelInputRefs.current.delete(id)
                }}
                onOptionInputRef={(key, el) => {
                  if (el) optionInputRefs.current.set(key, el)
                  else optionInputRefs.current.delete(key)
                }}
                getBranchTargetPages={getBranchTargetPages}
                getStepLabel={getStepLabel}
              />

              <EditorToolbar
                variant="bottom"
                targetLabel={toolbarTargetLabel}
                autoNewStepOnAdd={autoNewStepOnAdd}
                onAddField={addField}
              />
            </section>
          )}

          {activeEditorTab === 'steps' && (
            <StepsTab
              form={form}
              showOutline={showOutline}
              highlightedFieldId={highlightedFieldId}
              emptyStepErrorIds={activeEmptyStepErrorIds}
              onToggleOutline={() => setShowOutline((prev) => !prev)}
              onAutoSplit={autoSplitOneQuestionPerStep}
              onCombineAll={combineAllToOneStep}
              onAddPage={addPage}
              onRemovePage={removePage}
              onJumpToField={handleJumpToField}
              getStepFieldCount={getStepFieldCount}
            />
          )}

          {activeEditorTab === 'settings' && (
            <SettingsTab
              form={form}
              isDirty={isDirty}
              copied={copied}
              publicFormPath={publicFormPath}
              usesAttendanceMode={usesAttendanceMode}
              usesQuizScoring={usesQuizScoring}
              onUpdateForm={(patch) => setForm({ ...form, ...patch })}
              onCopyPublicUrl={() => void handleCopyPublicUrl()}
              onShareWhatsApp={handleShareWhatsApp}
              onShareX={handleShareX}
              onShareThreads={handleShareThreads}
            />
          )}
        </div>
      </main>

      {deletedFieldUndo && (
        <div className="admin-undo-toast" role="status" aria-live="polite">
          <span>
            Pertanyaan &quot;{deletedFieldUndo.field.label || deletedFieldUndo.field.name || 'tanpa label'}&quot; dihapus.
          </span>
          <button type="button" className="admin-undo-toast-btn" onClick={handleUndoDeleteField}>
            Urungkan
          </button>
        </div>
      )}

      {pendingMergeConfirm !== null && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingMergeConfirm(null)
          }}
        >
          <div className="admin-modal-card" role="dialog" aria-modal="true" aria-labelledby="merge-steps-modal-title">
            <div className="admin-modal-head">
              <h3 id="merge-steps-modal-title">Gabungkan Langkah?</h3>
              <p>
                Terdapat {pendingMergeConfirm} aturan lompat langkah (branching) aktif yang akan dihapus jika seluruh pertanyaan digabungkan ke 1 langkah.
              </p>
            </div>
            <div className="admin-modal-actions">
              <button type="button" className="admin-link-btn" onClick={() => setPendingMergeConfirm(null)}>
                Batal
              </button>
              <button type="button" className="admin-delete-confirm-btn" onClick={executeCombineAllToOneStep}>
                Ya, Gabungkan
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingNavigationHref && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingNavigationHref(null)
          }}
        >
          <div className="admin-modal-card" role="dialog" aria-modal="true" aria-labelledby="unsaved-nav-modal-title">
            <div className="admin-modal-head">
              <h3 id="unsaved-nav-modal-title">Perubahan Belum Disimpan</h3>
              <p>Perubahan yang belum disimpan akan hilang jika Anda meninggalkan halaman ini.</p>
            </div>
            <div className="admin-modal-actions">
              <button type="button" className="admin-link-btn" onClick={() => setPendingNavigationHref(null)}>
                Tetap di Editor
              </button>
              <button
                type="button"
                className="admin-delete-confirm-btn"
                onClick={() => {
                  const target = pendingNavigationHref
                  setPendingNavigationHref(null)
                  router.push(target)
                }}
              >
                Tinggalkan Halaman
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

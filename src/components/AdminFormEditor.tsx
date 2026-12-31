'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import FormDescription from '@/components/FormDescription'
import {
  buildSyncedFieldKeyMap,
  canAutoSaveForm,
  countActiveConditionalRoutes,
  getFormValidationErrors,
  restoreDeletedField,
  type DeletedFieldUndoState,
} from '@/lib/admin-form-editor-utils'
import { getAdminFormStatusLabel } from '@/lib/admin-display'
import {
  getAdminPreviewStorageKey,
  getFileConstraintText,
  getFilePresetShortLabel,
  type AdminPreviewField,
  type AdminPreviewForm,
  type AdminPreviewPage,
} from '@/lib/admin-form-preview'
import FormLogo from '@/components/FormLogo'

type EditableField = AdminPreviewField
type EditablePage = AdminPreviewPage

interface AdminFormDetail {
  id: string
  slug: string
  title: string
  description: string | null
  successMessage: string | null
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  mode: 'STANDARD' | 'QUIZ' | 'ATTENDANCE'
  workflow: 'STANDARD' | 'WEBINAR'
  quizSettings: {
    passingPercentage: number
  }
  pages: EditablePage[]
  fields: EditableField[]
}

interface Props {
  formId: string
}

const defaultRadioOptions = [
  { label: 'Opsi 1', isCorrect: false, points: 0, nextPageId: '' },
  { label: 'Opsi 2', isCorrect: false, points: 0, nextPageId: '' },
]

const defaultLikertOptions = [
  { label: '1 - Sangat Tidak Setuju', isCorrect: false, points: 0, nextPageId: '' },
  { label: '2 - Tidak Setuju', isCorrect: false, points: 0, nextPageId: '' },
  { label: '3 - Netral', isCorrect: false, points: 0, nextPageId: '' },
  { label: '4 - Setuju', isCorrect: false, points: 0, nextPageId: '' },
  { label: '5 - Sangat Setuju', isCorrect: false, points: 0, nextPageId: '' },
]

const CONDITIONAL_ROUTE_SUBMIT = '__SUBMIT__'

const fieldTypeOptions: Array<EditableField['type']> = ['text', 'textarea', 'radio', 'select', 'likert', 'signature', 'checkbox', 'file']
const fieldTypeLabels: Record<EditableField['type'], string> = {
  text: 'Teks Singkat',
  textarea: 'Teks Panjang',
  radio: 'Pilihan',
  select: 'Dropdown',
  likert: 'Likert',
  signature: 'Tanda Tangan',
  yes_no: 'Ya/Tidak',
  checkbox: 'Persetujuan',
  file: 'Berkas',
}
function createOptionsForType(type: EditableField['type'], currentOptions: EditableField['options'] = []) {
  if (type === 'radio' || type === 'select') {
    return currentOptions.length
      ? currentOptions.map((option) => ({ ...option }))
      : defaultRadioOptions.map((option) => ({ ...option }))
  }

  if (type === 'likert') {
    return currentOptions.length
      ? currentOptions.map((option) => ({
          ...option,
          isCorrect: false,
          points: 0,
          nextPageId: '',
        }))
      : defaultLikertOptions.map((option) => ({ ...option }))
  }

  return []
}

function createPage(): EditablePage {
  return {
    id: `page-${crypto.randomUUID()}`,
  }
}

function createField(type: EditableField['type'], pageId: string): EditableField {
  const fileDefaults = type === 'file' ? {
    maxSizeMB: 5,
    allowedPreset: 'images_and_pdf' as const,
    maxFiles: 1,
  } : {}

  return {
    id: `new-${crypto.randomUUID()}`,
    name: 'field_baru',
    label: '',
    type,
    required: true,
    placeholder: '',
    pageId,
    options: createOptionsForType(type),
    copyFromFieldId: '',
    copyFromLabel: '',
    ...fileDefaults,
  }
}

function createFormSnapshot(form: AdminFormDetail) {
  return JSON.stringify({
    title: form.title,
    description: form.description ?? '',
    successMessage: form.successMessage ?? '',
    status: form.status,
    mode: form.mode,
    workflow: form.workflow,
    quizSettings: form.quizSettings,
    pages: form.pages,
    fields: form.fields,
  })
}

function createPreviewForm(form: Pick<AdminFormDetail, 'title' | 'description' | 'workflow' | 'pages' | 'fields'>): AdminPreviewForm {
  return {
    title: form.title,
    description: form.description,
    workflow: form.workflow,
    pages: form.pages,
    fields: form.fields,
  }
}

function persistPreviewSnapshot(form: Pick<AdminFormDetail, 'id' | 'title' | 'description' | 'workflow' | 'pages' | 'fields'>) {
  window.localStorage.setItem(getAdminPreviewStorageKey(form.id), JSON.stringify({
    formId: form.id,
    updatedAt: new Date().toISOString(),
    form: createPreviewForm(form),
  }))
}

function clearPreviewSnapshot(formId: string) {
  window.localStorage.removeItem(getAdminPreviewStorageKey(formId))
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
  const [activeEditorTab, setActiveEditorTab] = useState<'questions' | 'steps' | 'settings'>('questions')
  const [showDescriptionEditor, setShowDescriptionEditor] = useState(false)
  const [activeStepTab, setActiveStepTab] = useState<string>('all')
  const [collapsedFieldIds, setCollapsedFieldIds] = useState<Set<string>>(new Set())
  const [showOutline, setShowOutline] = useState(true)
  const [highlightedFieldId, setHighlightedFieldId] = useState<string | null>(null)
  const [autoNewStepOnAdd, setAutoNewStepOnAdd] = useState(false)
  const [descriptionTab, setDescriptionTab] = useState<'edit' | 'preview'>('edit')
  const [pendingNavigationHref, setPendingNavigationHref] = useState<string | null>(null)
  const [pendingMergeConfirm, setPendingMergeConfirm] = useState<number | null>(null)
  const [deletedFieldUndo, setDeletedFieldUndo] = useState<DeletedFieldUndoState | null>(null)
  const [expandedAdvancedFieldIds, setExpandedAdvancedFieldIds] = useState<Set<string>>(new Set())
  const [expandedRouteKeys, setExpandedRouteKeys] = useState<Set<string>>(new Set())
  const [pendingFocusFieldId, setPendingFocusFieldId] = useState<string | null>(null)
  const [pendingFocusOptionKey, setPendingFocusOptionKey] = useState<string | null>(null)
  const [titleError, setTitleError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [fieldKeyMap, setFieldKeyMap] = useState<Map<string, string>>(() => new Map())
  const titleInputRef = useRef<HTMLTextAreaElement>(null)
  const descriptionTextareaRef = useRef<HTMLTextAreaElement>(null)
  const labelInputRefs = useRef<Map<string, HTMLInputElement | HTMLTextAreaElement>>(new Map())
  const optionInputRefs = useRef<Map<string, HTMLInputElement>>(new Map())
  const handleSaveRef = useRef<(overrideStatus?: AdminFormDetail['status']) => Promise<void>>(async () => {})
  const latestSnapshotRef = useRef<string | null>(null)
  const undoTimerRef = useRef<number | null>(null)

  const clearFieldError = (fieldId: string) => {
    setFieldErrors((prev) => {
      if (!(fieldId in prev)) return prev
      const next = { ...prev }
      delete next[fieldId]
      return next
    })
  }

  const getFieldReactKey = (fieldId: string) => fieldKeyMap.get(fieldId) ?? fieldId

  const syncFieldKeysAfterSave = (
    submittedFields: ReadonlyArray<{ id: string }>,
    persistedFields: ReadonlyArray<{ id: string }>,
  ) => {
    setFieldKeyMap((prev) => buildSyncedFieldKeyMap(prev, submittedFields, persistedFields))
  }

  const toggleAdvancedField = (reactKey: string) => {
    setExpandedAdvancedFieldIds((prev) => {
      const next = new Set(prev)
      if (next.has(reactKey)) {
        next.delete(reactKey)
      } else {
        next.add(reactKey)
      }
      return next
    })
  }

  const toggleRouteControl = (routeKey: string) => {
    setExpandedRouteKeys((prev) => {
      const next = new Set(prev)
      if (next.has(routeKey)) {
        next.delete(routeKey)
      } else {
        next.add(routeKey)
      }
      return next
    })
  }

  const handleInsertDescriptionFormatting = (format: 'bold' | 'list' | 'ordered') => {
    const textarea = descriptionTextareaRef.current
    const currentVal = form?.description ?? ''

    if (!textarea) {
      if (format === 'bold') {
        setForm((prev) => (prev ? { ...prev, description: currentVal + '**teks tebal**' } : prev))
      } else if (format === 'list') {
        setForm((prev) => (prev ? { ...prev, description: currentVal + '\n- Poin ketentuan' } : prev))
      } else if (format === 'ordered') {
        setForm((prev) => (prev ? { ...prev, description: currentVal + '\n1. Langkah pertama' } : prev))
      }
      return
    }

    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selected = currentVal.substring(start, end)

    let replacement = ''
    let newCursorPos = start

    if (format === 'bold') {
      if (selected) {
        replacement = `**${selected}**`
        newCursorPos = start + replacement.length
      } else {
        replacement = '**teks tebal**'
        newCursorPos = start + 2
      }
    } else if (format === 'list') {
      if (selected) {
        const lines = selected.split('\n')
        replacement = lines.map((line) => (line.startsWith('- ') ? line : `- ${line}`)).join('\n')
        newCursorPos = start + replacement.length
      } else {
        const needsNewlineBefore = start > 0 && currentVal[start - 1] !== '\n'
        replacement = `${needsNewlineBefore ? '\n' : ''}- Poin ketentuan\n`
        newCursorPos = start + replacement.length
      }
    } else if (format === 'ordered') {
      if (selected) {
        const lines = selected.split('\n')
        replacement = lines
          .map((line, idx) => (line.match(/^\d+[.)]\s/) ? line : `${idx + 1}. ${line}`))
          .join('\n')
        newCursorPos = start + replacement.length
      } else {
        const needsNewlineBefore = start > 0 && currentVal[start - 1] !== '\n'
        replacement = `${needsNewlineBefore ? '\n' : ''}1. Langkah ketentuan\n`
        newCursorPos = start + replacement.length
      }
    }

    const nextVal = currentVal.substring(0, start) + replacement + currentVal.substring(end)
    setForm((prev) => (prev ? { ...prev, description: nextVal } : prev))

    setTimeout(() => {
      textarea.focus()
      textarea.setSelectionRange(newCursorPos, newCursorPos)
    }, 0)
  }

  const loadForm = async () => {
    setLoading(true)
    setError(null)

    try {
      const res = await fetch(`/api/admin/forms/${formId}`)
      const json = await res.json()

      if (!res.ok) {
        setError(json.error || 'Gagal memuat form')
        return
      }

      setForm(json.data)
      setFieldKeyMap(new Map(json.data.fields.map((field: EditableField) => [field.id, field.id])))
      setLastSavedSnapshot(createFormSnapshot(json.data))
      setActiveStepTab(json.data.pages[0]?.id ?? 'all')
    } catch {
      setError('Gagal memuat form. Periksa koneksi lalu coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadForm()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId])

  useEffect(() => {
    if (!form) {
      return
    }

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
    if (!form || !lastSavedSnapshot) {
      return false
    }

    return createFormSnapshot(form) !== lastSavedSnapshot
  }, [form, lastSavedSnapshot])

  const visibleFields = useMemo(() => {
    if (!form) return []
    if (form.pages.length <= 1 || activeStepTab === 'all') return form.fields
    return form.fields.filter((field) => field.pageId === activeStepTab)
  }, [form, activeStepTab])

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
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

  const getPublicFormPath = (currentForm: Pick<AdminFormDetail, 'slug' | 'status'>, hasUnsavedChanges = false) => {
    if (currentForm.status !== 'PUBLISHED' || hasUnsavedChanges) {
      return null
    }

    return `/f/${currentForm.slug}`
  }

  const getPublicFormUrl = (path: string) => {
    if (typeof window === 'undefined') {
      return path
    }

    return new URL(path, window.location.origin).toString()
  }

  const getShareText = (currentForm: Pick<AdminFormDetail, 'title'>, publicUrl: string) => {
    return `Isi formulir "${currentForm.title}" di sini: ${publicUrl}`
  }

  const openShareWindow = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const getBranchTargetPages = (pageId: string) => {
    if (!form) {
      return []
    }

    const currentPageIndex = form.pages.findIndex((page) => page.id === pageId)
    return currentPageIndex >= 0
      ? form.pages.slice(currentPageIndex + 1)
      : form.pages.slice(1)
  }

  const getStepLabel = (pageId: string) => {
    if (pageId === CONDITIONAL_ROUTE_SUBMIT) {
      return 'pengiriman form'
    }

    if (!form) {
      return 'langkah berikutnya'
    }

    const pageIndex = form.pages.findIndex((item) => item.id === pageId)
    return pageIndex >= 0 ? `Langkah ${pageIndex + 1}` : 'langkah berikutnya'
  }

  const getStepFieldCount = (pageId: string) => {
    return form?.fields.filter((field) => field.pageId === pageId).length ?? 0
  }

  const updateField = (fieldId: string, patch: Partial<EditableField>) => {
    clearFieldError(fieldId)
    setForm((current) => {
      if (!current) return current
      return {
        ...current,
        fields: current.fields.map((field) =>
          field.id === fieldId ? { ...field, ...patch } : field
        ),
      }
    })
  }

  const removeField = (fieldId: string) => {
    if (!form || form.fields.length <= 1) return

    const index = form.fields.findIndex((field) => field.id === fieldId)
    if (index === -1) return

    clearFieldError(fieldId)
    const removedField = form.fields[index]
    const wasCollapsed = collapsedFieldIds.has(fieldId)

    setForm((current) => {
      if (!current) return current
      if (current.fields.length <= 1) return current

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
      if (next.has(fieldId)) {
        next.delete(fieldId)
      } else {
        next.add(fieldId)
      }
      return next
    })
  }

  const expandAll = () => {
    setCollapsedFieldIds(new Set())
  }

  const collapseAll = () => {
    if (!form) return
    setCollapsedFieldIds(new Set(visibleFields.map((f) => f.id)))
  }

  const duplicateField = (fieldId: string) => {
    setForm((current) => {
      if (!current) return current

      const index = current.fields.findIndex((f) => f.id === fieldId)
      if (index === -1) return current

      const source = current.fields[index]
      const cloneId = `new-${crypto.randomUUID()}`
      const clonedField: EditableField = {
        ...source,
        id: cloneId,
        label: source.label ? `${source.label} (Salinan)` : 'Salinan Pertanyaan',
        options: source.options.map((opt) => ({ ...opt })),
      }

      setCollapsedFieldIds((prev) => {
        const next = new Set(prev)
        next.delete(cloneId)
        return next
      })

      const nextFields = [...current.fields]
      nextFields.splice(index + 1, 0, clonedField)

      return {
        ...current,
        fields: nextFields,
      }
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
    setTimeout(() => {
      const el = document.getElementById(`field-card-${fieldId}`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 100)

    setTimeout(() => {
      setHighlightedFieldId((prev) => (prev === fieldId ? null : prev))
    }, 2000)
  }

  const moveField = (fieldId: string, direction: 'up' | 'down') => {
    setForm((current) => {
      if (!current) return current

      const index = current.fields.findIndex((field) => field.id === fieldId)
      if (index === -1) return current

      const targetIndex = direction === 'up' ? index - 1 : index + 1
      if (targetIndex < 0 || targetIndex >= current.fields.length) {
        return current
      }

      const fields = [...current.fields]
      const [field] = fields.splice(index, 1)
      fields.splice(targetIndex, 0, field)

      return { ...current, fields }
    })
  }

  const autoSplitOneQuestionPerStep = () => {
    setForm((current) => {
      if (!current || current.fields.length === 0) return current

      const newPages: EditablePage[] = current.fields.map((_, index) => ({
        id: `page-${index + 1}`,
      }))

      const nextFields = current.fields.map((field, index) => ({
        ...field,
        pageId: newPages[index].id,
      }))

      return {
        ...current,
        pages: newPages,
        fields: nextFields,
      }
    })
    setActiveStepTab('all')
    setMessage('Berhasil memecah setiap pertanyaan menjadi 1 langkah tersendiri.')
  }

  const executeCombineAllToOneStep = () => {
    setForm((current) => {
      if (!current || current.pages.length <= 1) return current

      const firstPageId = current.pages[0]?.id || 'page-1'
      const singlePage: EditablePage = { id: firstPageId }

      const nextFields = current.fields.map((field) => ({
        ...field,
        pageId: firstPageId,
        options: field.options.map((opt) => ({
          ...opt,
          nextPageId: undefined,
        })),
      }))

      return {
        ...current,
        pages: [singlePage],
        fields: nextFields,
      }
    })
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
    let createdFieldId: string | null = null
    setForm((current) => {
      if (!current) return current

      let targetPageId: string
      let nextPages = current.pages

      if (autoNewStepOnAdd) {
        const newPage = createPage()
        nextPages = [...current.pages, newPage]
        targetPageId = newPage.id
      } else {
        targetPageId =
          activeStepTab !== 'all' && current.pages.some((page) => page.id === activeStepTab)
            ? activeStepTab
            : current.pages[current.pages.length - 1]?.id ?? 'page-1'
      }

      const newField = createField(type, targetPageId)
      createdFieldId = newField.id
      setCollapsedFieldIds((prev) => {
        const next = new Set(prev)
        next.delete(newField.id)
        return next
      })

      const lastIndexInPage = current.fields.reduce((lastIdx, field, idx) => {
        return field.pageId === targetPageId ? idx : lastIdx
      }, -1)

      const nextFields = [...current.fields]
      if (lastIndexInPage !== -1) {
        nextFields.splice(lastIndexInPage + 1, 0, newField)
      } else {
        nextFields.push(newField)
      }

      return {
        ...current,
        pages: nextPages,
        fields: nextFields,
      }
    })

    if (autoNewStepOnAdd) {
      setActiveStepTab('all')
    }
    if (createdFieldId) {
      setPendingFocusFieldId(createdFieldId)
    }
  }

  const addPage = () => {
    const newPage = createPage()
    setForm((current) => {
      if (!current) return current

      return {
        ...current,
        pages: [...current.pages, newPage],
      }
    })
    setActiveStepTab(newPage.id)
  }

  const removePage = (pageId: string) => {
    setForm((current) => {
      if (!current || current.pages.length <= 1) {
        return current
      }

      const nextPages = current.pages.filter((page) => page.id !== pageId)
      const fallbackPageId = nextPages[0]?.id ?? current.pages[0].id

      return {
        ...current,
        pages: nextPages,
        fields: current.fields.map((field) => (
          field.pageId === pageId
            ? { ...field, pageId: fallbackPageId }
            : field
        )),
      }
    })
    setActiveStepTab((currentTab) => (currentTab === pageId ? 'all' : currentTab))
  }

  const updateOption = (
    fieldId: string,
    optionIndex: number,
    patch: Partial<EditableField['options'][number]>
  ) => {
    clearFieldError(fieldId)
    setForm((current) => {
      if (!current) return current

      return {
        ...current,
        fields: current.fields.map((field) => {
          if (field.id !== fieldId) {
            return field
          }

          const nextOptions = field.options.map((option, index) => {
            if (index !== optionIndex) {
              return patch.isCorrect ? { ...option, isCorrect: false } : option
            }

            return {
              ...option,
              ...patch,
            }
          })

          return {
            ...field,
            options: nextOptions,
          }
        }),
      }
    })
  }

  const addOption = (fieldId: string) => {
    clearFieldError(fieldId)
    setForm((current) => {
      if (!current) return current

      return {
        ...current,
        fields: current.fields.map((field) => (
          field.id === fieldId
            ? {
                ...field,
                options: [
                  ...field.options,
                  {
                    label: `Opsi ${field.options.length + 1}`,
                    isCorrect: false,
                    points: 0,
                    nextPageId: '',
                  },
                ],
              }
            : field
        )),
      }
    })
  }

  const insertOptionAfter = (fieldId: string, optionIndex: number, fieldReactKey: string) => {
    clearFieldError(fieldId)
    setForm((current) => {
      if (!current) return current

      return {
        ...current,
        fields: current.fields.map((field) => {
          if (field.id !== fieldId) return field
          const nextOptions = [...field.options]
          nextOptions.splice(optionIndex + 1, 0, {
            label: '',
            isCorrect: false,
            points: 0,
            nextPageId: '',
          })
          return {
            ...field,
            options: nextOptions,
          }
        }),
      }
    })
    setPendingFocusOptionKey(`${fieldReactKey}:${optionIndex + 1}`)
  }

  const removeOption = (fieldId: string, optionIndex: number) => {
    clearFieldError(fieldId)
    setForm((current) => {
      if (!current) return current

      return {
        ...current,
        fields: current.fields.map((field) => (
          field.id === fieldId
            ? {
                ...field,
                options: field.options.filter((_, index) => index !== optionIndex),
              }
            : field
        )),
      }
    })
  }

  const handleSaveBulk = (fieldId: string, replaceAll: boolean) => {
    const lines = bulkText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)

    if (lines.length === 0) {
      setBulkFieldId(null)
      setBulkText('')
      return
    }

    const newOptions = lines.map((line) => ({
      label: line,
      isCorrect: false,
      points: 0,
      nextPageId: '',
    }))

    setForm((current) => {
      if (!current) return current

      return {
        ...current,
        fields: current.fields.map((field) => {
          if (field.id !== fieldId) return field

          return {
            ...field,
            options: replaceAll
              ? newOptions
              : [...field.options, ...newOptions],
          }
        }),
      }
    })

    clearFieldError(fieldId)
    setBulkFieldId(null)
    setBulkText('')
  }

  const handleCopyPublicUrl = async () => {
    if (!form) {
      return
    }

    const path = getPublicFormPath(form)

    if (!path) {
      return
    }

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
    if (!form) {
      return
    }

    const path = getPublicFormPath(form)

    if (!path) {
      return
    }

    const publicUrl = getPublicFormUrl(path)
    openShareWindow(`https://api.whatsapp.com/send?text=${encodeURIComponent(getShareText(form, publicUrl))}`)
  }

  const handleShareX = () => {
    if (!form) {
      return
    }

    const path = getPublicFormPath(form)

    if (!path) {
      return
    }

    const publicUrl = getPublicFormUrl(path)
    const shareText = `Isi form "${form.title}" di sini`
    openShareWindow(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(publicUrl)}`
    )
  }

  const handleShareThreads = () => {
    if (!form) {
      return
    }

    const path = getPublicFormPath(form)

    if (!path) {
      return
    }

    const publicUrl = getPublicFormUrl(path)
    openShareWindow(`https://www.threads.net/intent/post?text=${encodeURIComponent(getShareText(form, publicUrl))}`)
  }

  const handleOpenPreviewTab = (device: 'desktop' | 'mobile' = 'desktop') => {
    if (!form) {
      return
    }

    try {
      persistPreviewSnapshot(form)
    } catch {
      setError('Gagal menyiapkan pratinjau tab baru')
      setMessage(null)
      return
    }

    window.open(`/admin/forms/${form.id}/preview?device=${device}`, '_blank', 'noopener,noreferrer')
  }

  const closeShareMenu = (menu: HTMLDetailsElement | null) => {
    if (menu) {
      menu.open = false
    }
  }

  const handleSave = async (overrideStatus?: AdminFormDetail['status']) => {
    if (!form) return

    const nextForm: AdminFormDetail = overrideStatus
      ? { ...form, status: overrideStatus }
      : form

    const validation = getFormValidationErrors(nextForm)
    setTitleError(validation.titleError)
    setFieldErrors(validation.fieldErrors)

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
          if (!offendingField.label.trim()) {
            setPendingFocusFieldId(offendingField.id)
          }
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
      const res = await fetch(`/api/admin/forms/${formId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: nextForm.title,
          description: nextForm.description ?? '',
          successMessage: nextForm.successMessage ?? '',
          status: nextForm.status,
          mode: nextForm.mode,
          quizSettings: nextForm.quizSettings,
          pages: nextForm.pages,
          fields: nextForm.fields.map((field) => ({
            id: field.id,
            type: field.type,
            label: field.label,
            required: field.required,
            placeholder: field.placeholder,
            pageId: field.pageId,
            options: field.options,
            copyFromFieldId: field.copyFromFieldId || undefined,
            copyFromLabel: field.copyFromLabel?.trim() || undefined,
            maxSizeMB: field.type === 'file' ? (field.maxSizeMB ?? 5) : undefined,
            allowedPreset: field.type === 'file' ? (field.allowedPreset ?? 'images_and_pdf') : undefined,
            maxFiles: field.type === 'file' ? (field.maxFiles ?? 1) : undefined,
          })),
        }),
      })

      const json = await res.json()

      if (!res.ok) {
        setError(json.error || 'Gagal menyimpan perubahan')
        return
      }

      const persistedForm = json.data as AdminFormDetail
      syncFieldKeysAfterSave(submittedFields, persistedForm.fields)
      setLastSavedSnapshot(createFormSnapshot(persistedForm))
      setTitleError(null)
      setFieldErrors({})

      if (latestSnapshotRef.current === submittedSnapshot || overrideStatus) {
        setForm(persistedForm)
      } else {
        // Preserve newer keystrokes typed while auto-save was in flight; only remap new-* IDs to persisted IDs
        const idRemap = new Map<string, string>()
        if (submittedFields.length === persistedForm.fields.length) {
          submittedFields.forEach((submitted, idx) => {
            const persistedId = persistedForm.fields[idx].id
            if (submitted.id !== persistedId) {
              idRemap.set(submitted.id, persistedId)
            }
          })
        }
        if (idRemap.size > 0) {
          setForm((current) => {
            if (!current) return current
            return {
              ...current,
              fields: current.fields.map((field) => ({
                ...field,
                id: idRemap.get(field.id) ?? field.id,
                copyFromFieldId: field.copyFromFieldId
                  ? (idRemap.get(field.copyFromFieldId) ?? field.copyFromFieldId)
                  : field.copyFromFieldId,
              })),
            }
          })
        }
      }
      setMessage(overrideStatus === 'PUBLISHED' ? 'Form berhasil dipublikasikan' : 'Form berhasil diperbarui')
    } catch {
      setError('Gagal menyimpan perubahan')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    handleSaveRef.current = handleSave
  })

  const handleDiscardChanges = () => {
    if (!form || !lastSavedSnapshot) {
      return
    }

    const snapshot = JSON.parse(lastSavedSnapshot) as Omit<AdminFormDetail, 'id' | 'slug'>
    setForm({
      ...form,
      ...snapshot,
    })
    setTitleError(null)
    setFieldErrors({})
    setMessage(null)
    setError(null)
  }

  useEffect(() => {
    if (!isDirty || saving || !form) return

    // Skip auto-save until title, steps, labels, and choice options are valid
    if (!canAutoSaveForm(form)) return

    const timer = setTimeout(() => {
      void handleSave()
    }, 3000)

    return () => clearTimeout(timer)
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

  return (
    <div className="editorial-form-editor-shell">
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

          <Link href="/admin/forms" className="editorial-form-editor-backlink" onClick={(e) => handleLinkClick(e, '/admin/forms')}>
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
            onClick={() => handleOpenPreviewTab('desktop')}
            title="Buka pratinjau form interaktif di tab baru"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span>Pratinjau Form</span>
          </button>
          <Link href={`/admin/forms/${form.id}/submissions`} className="editorial-form-editor-ghost-btn" onClick={(e) => handleLinkClick(e, `/admin/forms/${form.id}/submissions`)}>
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
            onClick={handleDiscardChanges}
            disabled={!isDirty || saving}
          >
            Batalkan
          </button>
          <button
            type="button"
            className="editorial-form-editor-ghost-btn"
            onClick={handleDiscardChanges}
            disabled={!isDirty || saving}
          >
            Batalkan
          </button>
          <button
            type="button"
            className={form.status === 'PUBLISHED' ? 'editorial-form-editor-primary-btn' : 'editorial-form-editor-ghost-btn'}
            onClick={() => void handleSave()}
            disabled={saving}
            title="Simpan perubahan (Ctrl+S)"
          >
            {saving ? 'Menyimpan...' : 'Simpan'}
          </button>
          {form.status !== 'PUBLISHED' && (
            <button
              type="button"
              className="editorial-form-editor-primary-btn"
              onClick={() => void handleSave('PUBLISHED')}
              disabled={saving}
            >
              Publikasikan
            </button>
          )}
        </div>
      </header>

      <main className="editorial-form-editor-content">
        {(message || error) && (
          <div className={`admin-builder-alert ${error ? 'error' : 'success'}`} role={error ? 'alert' : 'status'}>
            {error || message}
          </div>
        )}

        <h1 className="editorial-editor-title">{form.title || 'Editor Formulir'}</h1>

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
          <Link href="/admin" className="admin-breadcrumb-link" onClick={(e) => handleLinkClick(e, '/admin')}>Admin</Link>
          <span className="admin-breadcrumb-separator">/</span>
          <Link href="/admin/forms" className="admin-breadcrumb-link" onClick={(e) => handleLinkClick(e, '/admin/forms')}>Formulir</Link>
          <span className="admin-breadcrumb-separator">/</span>
          <span className="admin-breadcrumb-current">{form.title || 'Form tanpa judul'}</span>
          <span className="admin-breadcrumb-separator">/</span>
          <span className="admin-breadcrumb-current muted">Editor</span>
        </nav>

        <div
          className="editorial-editor-tabs"
          role="tablist"
          aria-label="Bagian Editor Formulir"
          onKeyDown={(e) => {
            const tabIds: Array<'questions' | 'steps' | 'settings'> = ['questions', 'steps', 'settings']
            const currentIdx = tabIds.indexOf(activeEditorTab)
            if (e.key === 'ArrowRight') {
              e.preventDefault()
              setActiveEditorTab(tabIds[(currentIdx + 1) % tabIds.length])
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault()
              setActiveEditorTab(tabIds[(currentIdx - 1 + tabIds.length) % tabIds.length])
            }
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeEditorTab === 'questions'}
            aria-controls="editor-tab-questions"
            className={`editorial-editor-tab ${activeEditorTab === 'questions' ? 'active' : ''}`}
            onClick={() => setActiveEditorTab('questions')}
          >
            <span>Pertanyaan</span>
            <span className="admin-step-tab-badge">{form.fields.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeEditorTab === 'steps'}
            aria-controls="editor-tab-steps"
            className={`editorial-editor-tab ${activeEditorTab === 'steps' ? 'active' : ''}`}
            onClick={() => setActiveEditorTab('steps')}
          >
            <span>Langkah & Alur</span>
            <span className="admin-step-tab-badge">{form.pages.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeEditorTab === 'settings'}
            aria-controls="editor-tab-settings"
            className={`editorial-editor-tab ${activeEditorTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveEditorTab('settings')}
          >
            <span>Pengaturan & Bagikan</span>
          </button>
        </div>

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
                      if (e.key === 'Enter') {
                        e.preventDefault()
                      }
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
                  <div className="admin-builder-field admin-builder-description-field">
                    <div className="admin-builder-description-header">
                      <span className="admin-builder-field-label">Deskripsi</span>
                      <div className="admin-builder-desc-actions">
                        <div className="admin-builder-desc-toolbar" role="toolbar" aria-label="Format deskripsi">
                          <button
                            type="button"
                            className="admin-desc-tool-btn"
                            onClick={() => handleInsertDescriptionFormatting('bold')}
                            title="Teks Tebal (**teks**)"
                          >
                            <strong>B</strong>
                          </button>
                          <button
                            type="button"
                            className="admin-desc-tool-btn"
                            onClick={() => handleInsertDescriptionFormatting('list')}
                            title="Daftar Poin (- poin)"
                          >
                            • List
                          </button>
                          <button
                            type="button"
                            className="admin-desc-tool-btn"
                            onClick={() => handleInsertDescriptionFormatting('ordered')}
                            title="Daftar Nomor (1. poin)"
                          >
                            1. Angka
                          </button>
                        </div>
                        <div className="admin-desc-tabs">
                          <button
                            type="button"
                            className={`admin-desc-tab ${descriptionTab === 'edit' ? 'active' : ''}`}
                            onClick={() => setDescriptionTab('edit')}
                          >
                            Tulis
                          </button>
                          <button
                            type="button"
                            className={`admin-desc-tab ${descriptionTab === 'preview' ? 'active' : ''}`}
                            onClick={() => setDescriptionTab('preview')}
                          >
                            Pratinjau
                          </button>
                        </div>
                      </div>
                    </div>

                    {descriptionTab === 'edit' ? (
                      <>
                        <textarea
                          ref={descriptionTextareaRef}
                          value={form.description ?? ''}
                          onChange={(e) => setForm({ ...form, description: e.target.value })}
                          className="admin-builder-textarea admin-builder-description-textarea"
                          rows={5}
                          placeholder={`Contoh:\nFormulir ini digunakan untuk pendaftaran seleksi e-sport KORPRI.\n\nKetentuan:\n- Mobile Legends: tim 5-6 orang\n- eFootball: tim 2 orang\n\nPendaftaran dibuka sampai 19 Oktober 2026.`}
                        />
                        <p className="admin-builder-field-hint">
                          Mendukung baris baru, daftar list (<code>-</code> atau <code>1.</code>), dan teks tebal (<code>**teks**</code>).
                        </p>
                      </>
                    ) : (
                      <div className="admin-builder-description-preview-box">
                        <FormDescription
                          description={form.description}
                          fallback="Belum ada deskripsi yang ditulis."
                          variant="admin"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {form.pages.length > 1 && (
                <div className="admin-step-tabs-container">
                  <div
                    className="admin-step-tabs"
                    role="tablist"
                    aria-label="Navigasi Langkah Formulir"
                    onKeyDown={(e) => {
                      const tabIds = ['all', ...form.pages.map((p) => p.id)]
                      const currentIdx = tabIds.indexOf(activeStepTab)
                      if (e.key === 'ArrowRight') {
                        e.preventDefault()
                        const next = tabIds[(currentIdx + 1) % tabIds.length]
                        setActiveStepTab(next)
                      } else if (e.key === 'ArrowLeft') {
                        e.preventDefault()
                        const prev = tabIds[(currentIdx - 1 + tabIds.length) % tabIds.length]
                        setActiveStepTab(prev)
                      }
                    }}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeStepTab === 'all'}
                      aria-controls="editor-fields-panel"
                      className={`admin-step-tab ${activeStepTab === 'all' ? 'active' : ''}`}
                      onClick={() => setActiveStepTab('all')}
                    >
                      <span>Semua Langkah</span>
                      <span className="admin-step-tab-badge">{form.fields.length}</span>
                    </button>
                    {form.pages.map((page, index) => {
                      const count = getStepFieldCount(page.id)
                      const isActive = activeStepTab === page.id
                      return (
                        <button
                          key={page.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          aria-controls="editor-fields-panel"
                          className={`admin-step-tab ${isActive ? 'active' : ''}`}
                          onClick={() => setActiveStepTab(page.id)}
                        >
                          <span>{`Langkah ${index + 1}`}</span>
                          <span
                            className={`admin-step-tab-badge ${count === 0 ? 'empty' : ''}`}
                            title={count === 0 ? 'Langkah ini belum memiliki field' : undefined}
                          >
                            {count}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="admin-builder-toolbar">
                <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
                  <span className="admin-builder-toolbar-target-pill">
                    {autoNewStepOnAdd
                      ? 'Mode 1 Pertanyaan 1 Langkah Aktif (Pertanyaan baru otomatis dibuatkan langkah baru)'
                      : activeStepTab === 'all' || form.pages.length <= 1
                        ? `Menambahkan ke: ${getStepLabel(form.pages[form.pages.length - 1]?.id ?? '')}`
                        : `Menambahkan ke: ${getStepLabel(activeStepTab)}`}
                  </span>
                  <label className="admin-auto-step-toggle" title="Jika aktif, setiap pertanyaan baru yang Anda tambahkan otomatis dibuatkan langkah baru">
                    <input
                      type="checkbox"
                      checked={autoNewStepOnAdd}
                      onChange={(e) => setAutoNewStepOnAdd(e.target.checked)}
                    />
                    <span>Otomatis langkah baru untuk tiap pertanyaan baru</span>
                  </label>
                </div>
                {fieldTypeOptions.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addField(type)}
                    className="admin-secondary-btn admin-builder-add-btn"
                  >
                    + {fieldTypeLabels[type]}
                  </button>
                ))}
              </div>
              <div id="editor-fields-panel" role="region" aria-label="Daftar Pertanyaan" className="admin-builder-fields">
                <div className="admin-builder-mass-controls" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px', marginBottom: '8px' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--ledger-muted)', fontWeight: 600 }}>
                    {visibleFields.length} pertanyaan {form.pages.length > 1 && activeStepTab !== 'all' ? 'di langkah ini' : 'total'}
                  </span>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={expandAll}
                      className="admin-builder-mass-btn"
                    >
                      Buka Semua
                    </button>
                    <span style={{ color: 'var(--ledger-muted)', fontSize: '0.8rem' }}>•</span>
                    <button
                      type="button"
                      onClick={collapseAll}
                      className="admin-builder-mass-btn"
                    >
                      Tutup Semua
                    </button>
                  </div>
                </div>
                {visibleFields.length === 0 && activeStepTab !== 'all' ? (
                  <div className="admin-step-empty-card">
                    <p>Langkah ini belum memiliki field.</p>
                    <small>Gunakan tombol tipe field di toolbar atas untuk menambahkan pertanyaan langsung ke langkah ini.</small>
                  </div>
                ) : (
                  visibleFields.map((field) => {
                    const globalIndex = form.fields.findIndex((f) => f.id === field.id)
                    const isCollapsed = collapsedFieldIds.has(field.id)
                    const fieldReactKey = getFieldReactKey(field.id)
                    const isAdvancedExpanded = Boolean(field.copyFromFieldId) || expandedAdvancedFieldIds.has(fieldReactKey)
                    const fieldError = fieldErrors[field.id]
                    return (
                    <div key={fieldReactKey} id={`field-card-${field.id}`} className={`admin-builder-card ${isCollapsed ? 'collapsed' : ''} ${highlightedFieldId === field.id ? 'admin-builder-card-highlight' : ''} ${fieldError ? 'admin-builder-card-invalid' : ''}`}>
                  <div
                    className="admin-builder-card-head clickable"
                    onClick={() => toggleFieldCollapse(field.id)}
                    role="button"
                    tabIndex={0}
                    aria-expanded={!isCollapsed}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        toggleFieldCollapse(field.id)
                      }
                    }}
                  >
                    <div className="admin-builder-card-head-left">
                      <span className={`admin-builder-chevron ${isCollapsed ? 'collapsed' : ''}`} aria-hidden="true">
                        ▼
                      </span>
                      <span className="admin-builder-card-index-pill">
                        #{globalIndex + 1}
                      </span>
                      <div className="admin-builder-card-title-group">
                        <strong className="admin-builder-card-title-text" title={field.label || field.name}>
                          {field.label || field.name || 'Pertanyaan tanpa label'}
                        </strong>
                        <span className="admin-builder-pill type">
                          {fieldTypeLabels[field.type]}
                        </span>
                        {field.required && (
                          <span className="admin-builder-pill required">
                            Wajib
                          </span>
                        )}
                        {(field.type === 'radio' || field.type === 'select' || field.type === 'likert') && (
                          <span className="admin-builder-pill meta">
                            {field.options.length} Opsi
                          </span>
                        )}
                        {field.type === 'file' && (
                          <>
                            <span className="admin-builder-pill meta">
                              {getFilePresetShortLabel(field.allowedPreset)}
                            </span>
                            <span className="admin-builder-pill meta">
                              {getFileConstraintText(field.maxSizeMB, field.maxFiles)}
                            </span>
                          </>
                        )}
                        {usesQuizScoring && field.type === 'radio' && (
                          <span className="admin-builder-pill score">
                            {field.options.find((o) => o.isCorrect) ? 'Kuis (1 Benar)' : 'Non-Skor'}
                          </span>
                        )}
                      </div>
                    </div>
                    <div
                      className="admin-builder-card-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => moveField(field.id, 'up')}
                        className="admin-builder-icon-btn"
                        disabled={globalIndex === 0}
                        aria-label={`Pindahkan ${field.label || field.name} ke atas`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => moveField(field.id, 'down')}
                        className="admin-builder-icon-btn"
                        disabled={globalIndex === form.fields.length - 1}
                        aria-label={`Pindahkan ${field.label || field.name} ke bawah`}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateField(field.id)}
                        className="admin-builder-icon-btn duplicate"
                        title="Duplikasi pertanyaan ini"
                        aria-label={`Duplikasi field ${field.label || field.name}`}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeField(field.id)}
                        className="admin-builder-icon-btn danger"
                        disabled={form.fields.length === 1}
                        aria-label={`Hapus field ${field.label || field.name}`}
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  {isCollapsed && fieldError && (
                    <p className="admin-builder-field-error" role="alert">{fieldError}</p>
                  )}

                  {!isCollapsed && (
                  <div className="admin-builder-card-body">
                    {fieldError && (
                      <p className="admin-builder-field-error" role="alert">{fieldError}</p>
                    )}

                    <div className="admin-builder-field-grid">
                      <label className="admin-builder-field admin-builder-field-main">
                        <span>{field.type === 'checkbox' ? 'Pernyataan Persetujuan / Disclaimer' : 'Label Pertanyaan'}</span>
                        {field.type === 'checkbox' ? (
                          <textarea
                            ref={(el) => {
                              if (el) {
                                labelInputRefs.current.set(field.id, el)
                              } else {
                                labelInputRefs.current.delete(field.id)
                              }
                            }}
                            value={field.label}
                            onChange={(e) => updateField(field.id, { label: e.target.value })}
                            className="admin-builder-input"
                            rows={3}
                            placeholder="Contoh: Saya memahami bahwa pembentukan atau pelengkapan tim bergantung pada ketersediaan peserta dan tidak dijamin oleh panitia."
                            style={{ resize: 'vertical', minHeight: '68px', lineHeight: 1.5 }}
                          />
                        ) : (
                          <input
                            ref={(el) => {
                              if (el) {
                                labelInputRefs.current.set(field.id, el)
                              } else {
                                labelInputRefs.current.delete(field.id)
                              }
                            }}
                            value={field.label}
                            onChange={(e) => updateField(field.id, { label: e.target.value })}
                            className="admin-builder-input"
                            placeholder="Tulis teks pertanyaan di sini..."
                          />
                        )}
                      </label>

                      <label className="admin-builder-field">
                        <span>Tipe Field</span>
                        <select
                          value={field.type}
                          onChange={(e) => {
                            const newType = e.target.value as EditableField['type']
                            updateField(field.id, {
                              type: newType,
                              options: createOptionsForType(
                                newType,
                                field.options
                              ),
                              placeholder: newType === 'signature'
                                || newType === 'radio'
                                || newType === 'select'
                                || newType === 'likert'
                                || newType === 'checkbox'
                                || newType === 'file'
                                ? ''
                                : field.placeholder,
                              maxSizeMB: newType === 'file' ? (field.maxSizeMB ?? 5) : field.maxSizeMB,
                              allowedPreset: newType === 'file' ? (field.allowedPreset ?? 'images_and_pdf') : field.allowedPreset,
                              maxFiles: newType === 'file' ? (field.maxFiles ?? 1) : field.maxFiles,
                            })
                          }}
                          className="admin-builder-select"
                        >
                          {fieldTypeOptions.map((type) => (
                            <option key={type} value={type}>{fieldTypeLabels[type]}</option>
                          ))}
                        </select>
                      </label>

                      <label className="admin-builder-field">
                        <span>Langkah</span>
                        <select
                          value={field.pageId}
                          onChange={(e) => updateField(field.id, { pageId: e.target.value })}
                          className="admin-builder-select"
                        >
                          {form.pages.map((page, pageIndex) => (
                            <option key={page.id} value={page.id}>{`Langkah ${pageIndex + 1}`}</option>
                          ))}
                        </select>
                      </label>
                    </div>

                {(field.type === 'text' || field.type === 'textarea') && (
                  <>
                    <label className="admin-builder-field">
                      <span>Placeholder</span>
                      <input
                        value={field.placeholder}
                        onChange={(e) => updateField(field.id, { placeholder: e.target.value })}
                        className="admin-builder-input"
                      />
                    </label>
                    <div className="admin-builder-advanced-wrap">
                      <button
                        type="button"
                        className="admin-builder-disclosure-btn"
                        aria-expanded={isAdvancedExpanded}
                        onClick={() => toggleAdvancedField(fieldReactKey)}
                      >
                        {isAdvancedExpanded ? '▾ Sembunyikan opsi lanjutan' : '▸ Opsi lanjutan'}
                        {field.copyFromFieldId ? ' (Salin aktif)' : ''}
                      </button>
                      {isAdvancedExpanded && (
                        <div className="admin-builder-field admin-builder-advanced-panel">
                          <label>
                            <span>Salin dari Pertanyaan Lain (Opsional)</span>
                            <p className="admin-builder-option-helper">
                              Responden akan melihat kotak centang &quot;Sama dengan...&quot; untuk mengisi otomatis nilai dari pertanyaan yang dipilih.
                            </p>
                            <select
                              value={field.copyFromFieldId ?? ''}
                              onChange={(e) => {
                                const val = e.target.value
                                updateField(field.id, {
                                  copyFromFieldId: val || undefined,
                                })
                              }}
                              className="admin-builder-select"
                            >
                              <option value="">-- Tidak ada (diisi manual) --</option>
                              {form.fields
                                .filter((other) => other.id !== field.id)
                                .map((other, otherIdx) => (
                                  <option key={other.id} value={other.id}>
                                    {other.label.trim() ? other.label : `Pertanyaan ${otherIdx + 1}`} ({fieldTypeLabels[other.type] || other.type})
                                  </option>
                                ))}
                            </select>
                          </label>
                          {field.copyFromFieldId && (
                            <label style={{ marginTop: '0.5rem', display: 'block' }}>
                              <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                                Label Checkbox Kustom (Opsional)
                              </span>
                              <input
                                value={field.copyFromLabel ?? ''}
                                placeholder={(() => {
                                  const src = form.fields.find((f) => f.id === field.copyFromFieldId)
                                  return src?.label ? `Sama dengan ${src.label}` : 'Sama dengan pertanyaan sebelumnya'
                                })()}
                                onChange={(e) => updateField(field.id, { copyFromLabel: e.target.value })}
                                className="admin-builder-input"
                              />
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {(field.type === 'radio' || field.type === 'select' || field.type === 'likert') && (
                  <div className="admin-builder-field">
                    <span>Opsi</span>
                    {(field.type === 'radio' || field.type === 'select') && form.pages.length > 1 && (
                      <p className="admin-builder-option-helper">
                        Menu branching ada di bawah setiap opsi. Arah perpindahan hanya bisa maju ke langkah berikutnya, ke langkah tertentu, atau langsung submit.
                      </p>
                    )}
                    <div className="admin-builder-option-list">
                      {field.options.map((option, optionIndex) => {
                        const branchTargetPages = (field.type === 'radio' || field.type === 'select')
                          ? getBranchTargetPages(field.pageId)
                          : []
                        const nextPageId = option.nextPageId === CONDITIONAL_ROUTE_SUBMIT
                          || branchTargetPages.some((page) => page.id === option.nextPageId)
                          ? option.nextPageId ?? ''
                          : ''
                        const routeSummary = nextPageId === CONDITIONAL_ROUTE_SUBMIT
                          ? 'Setelah dipilih, form langsung dikirim.'
                          : nextPageId
                            ? `Setelah dipilih, langsung lompat ke ${getStepLabel(nextPageId)}.`
                            : branchTargetPages.length > 0
                              ? `Setelah dipilih, lanjut otomatis ke ${getStepLabel(branchTargetPages[0].id)}.`
                            : 'Opsi ini berada di langkah terakhir, jadi alurnya akan lanjut ke submit form.'

                        const optionRouteKey = `${fieldReactKey}:${optionIndex}`
                        const canConfigureRoute = (field.type === 'radio' || field.type === 'select') && form.pages.length > 1
                        const showRouteControl = canConfigureRoute && (Boolean(nextPageId) || expandedRouteKeys.has(optionRouteKey))

                        return (
                          <div key={`${fieldReactKey}-option-${optionIndex}`} className="admin-builder-option-card">
                            <div className="admin-builder-option-row">
                              <input
                                ref={(el) => {
                                  if (el) {
                                    optionInputRefs.current.set(optionRouteKey, el)
                                  } else {
                                    optionInputRefs.current.delete(optionRouteKey)
                                  }
                                }}
                                value={option.label}
                                onChange={(e) => updateOption(field.id, optionIndex, { label: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                                    e.preventDefault()
                                    insertOptionAfter(field.id, optionIndex, fieldReactKey)
                                  }
                                }}
                                className="admin-builder-input"
                                placeholder={`Opsi ${optionIndex + 1} (Enter untuk tambah)`}
                                />
                              {(field.type === 'radio' || field.type === 'select' || field.type === 'likert') && (
                                <>
                                  {usesQuizScoring && field.type === 'radio' && (
                                    <label className="admin-builder-inline-checkbox">
                                      <input
                                        type="checkbox"
                                        checked={option.isCorrect}
                                        onChange={(e) => updateOption(field.id, optionIndex, { isCorrect: e.target.checked })}
                                      />
                                      Benar
                                    </label>
                                  )}
                                  {canConfigureRoute && (
                                    <button
                                      type="button"
                                      onClick={() => toggleRouteControl(optionRouteKey)}
                                      className="admin-builder-disclosure-btn"
                                      aria-expanded={showRouteControl}
                                    >
                                      {showRouteControl ? 'Tutup alur' : (nextPageId ? 'Alur aktif' : 'Alur lompat')}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => removeOption(field.id, optionIndex)}
                                    className="admin-builder-icon-btn danger"
                                    disabled={field.options.length <= 1}
                                    aria-label={`Hapus opsi ${option.label || `ke-${optionIndex + 1}`}`}
                                  >
                                    ✕
                                  </button>
                                </>
                              )}
                            </div>
                            {showRouteControl && (
                              <div className="admin-builder-option-route">
                                <label className="admin-builder-field">
                                  <span>Navigasi Setelah Opsi Ini Dipilih</span>
                                  <select
                                    value={nextPageId}
                                    onChange={(e) => updateOption(field.id, optionIndex, { nextPageId: e.target.value })}
                                    className="admin-builder-select"
                                  >
                                    <option value="">{branchTargetPages.length > 0 ? 'Lanjut ke langkah berikutnya' : 'Ikuti alur default'}</option>
                                    <option value={CONDITIONAL_ROUTE_SUBMIT}>Submit form</option>
                                    {branchTargetPages.map((page) => (
                                      <option key={page.id} value={page.id}>
                                        Lompat ke {getStepLabel(page.id)}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <p className="admin-builder-option-summary">{routeSummary}</p>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                        {bulkFieldId === field.id ? (
                          <div className="admin-builder-bulk-input" style={{ marginTop: '12px', display: 'grid', gap: '8px' }}>
                            <textarea
                              rows={5}
                              value={bulkText}
                              onChange={(e) => setBulkText(e.target.value)}
                              className="admin-builder-input"
                              placeholder="Masukkan opsi baru, satu per baris (misal: Jawa Barat, Jawa Tengah, Jawa Timur)..."
                              style={{ width: '100%', minHeight: '120px', padding: '10px', fontSize: '0.875rem', fontFamily: 'inherit' }}
                            />
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleSaveBulk(field.id, false)}
                                className="admin-btn secondary"
                                style={{ fontSize: '0.8rem', padding: '6px 12px' }}
                              >
                                + Tambah Opsi
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveBulk(field.id, true)}
                                className="admin-btn danger"
                                style={{ fontSize: '0.8rem', padding: '6px 12px' }}
                              >
                                Ganti Semua Opsi
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBulkFieldId(null)
                                  setBulkText('')
                                }}
                                className="admin-link-btn"
                                style={{ marginLeft: 'auto', fontSize: '0.8rem' }}
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="admin-builder-option-actions" style={{ display: 'flex', gap: '16px' }}>
                            <button
                              type="button"
                              onClick={() => addOption(field.id)}
                              className="admin-link-btn"
                            >
                              + Tambah opsi
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setBulkFieldId(field.id)
                                setBulkText('')
                              }}
                              className="admin-link-btn"
                              style={{ color: 'var(--ledger-secondary)' }}
                            >
                              + Bulk Input Opsi
                            </button>
                          </div>
                        )}
                        <small style={{ marginTop: '8px', display: 'block' }}>
                          {field.type === 'radio'
                            ? 'Tandai satu opsi benar untuk soal kuis. Jika tidak ada opsi yang ditandai benar, field radio diperlakukan sebagai evaluasi biasa. Untuk form multi-langkah, tiap opsi juga bisa diarahkan ke langkah berikutnya, ke langkah tertentu, atau langsung mengirim form.'
                            : field.type === 'select'
                              ? 'Untuk form multi-langkah, tiap opsi dropdown bisa diarahkan ke langkah berikutnya, ke langkah tertentu, atau langsung mengirim form.'
                              : 'Field Likert dapat diatur tingkatnya (misalnya 4 atau 5 pilihan). Anda bisa menambahkan atau menghapus tingkat/opsi, serta mengubah label tiap tingkat.'}
                        </small>
                  </div>
                )}

                {field.type === 'file' && (
                  <div className="admin-builder-field-grid" style={{ marginTop: '0.5rem', marginBottom: '0.5rem' }}>
                    <label className="admin-builder-field">
                      <span>Format Berkas yang Diizinkan</span>
                      <select
                        value={field.allowedPreset ?? 'images_and_pdf'}
                        onChange={(e) => updateField(field.id, {
                          allowedPreset: e.target.value as EditableField['allowedPreset'],
                        })}
                        className="admin-builder-select"
                      >
                        <option value="images_and_pdf">Gambar &amp; Dokumen PDF (PNG, JPG, WEBP, PDF)</option>
                        <option value="images">Gambar saja (PNG, JPG, WEBP)</option>
                        <option value="pdf">Dokumen PDF saja (PDF)</option>
                        <option value="all">Semua format didukung (Maks 50 MB)</option>
                      </select>
                    </label>

                    <label className="admin-builder-field">
                      <span>Ukuran Maksimal Berkas</span>
                      <select
                        value={field.maxSizeMB ?? 5}
                        onChange={(e) => updateField(field.id, {
                          maxSizeMB: Number(e.target.value),
                        })}
                        className="admin-builder-select"
                      >
                        <option value={1}>1 MB</option>
                        <option value={2}>2 MB</option>
                        <option value={5}>5 MB (Standar)</option>
                        <option value={10}>10 MB</option>
                        <option value={25}>25 MB</option>
                        <option value={50}>50 MB (Maksimal)</option>
                      </select>
                    </label>

                    <label className="admin-builder-field">
                      <span>Jumlah Maksimal Berkas</span>
                      <select
                        value={field.maxFiles ?? 1}
                        onChange={(e) => updateField(field.id, {
                          maxFiles: Number(e.target.value),
                        })}
                        className="admin-builder-select"
                      >
                        <option value={1}>1 berkas</option>
                        <option value={2}>2 berkas</option>
                        <option value={3}>3 berkas</option>
                        <option value={4}>4 berkas</option>
                        <option value={5}>5 berkas</option>
                      </select>
                    </label>

                    <div style={{ gridColumn: '1 / -1' }}>
                      <p className="admin-builder-option-helper" style={{ margin: '4px 0 0 0' }}>
                        Berkas yang diunggah responden akan disimpan secara aman di penyimpanan objek privat. Batas maksimal ukuran berkas sistem adalah 50 MB.
                      </p>
                    </div>
                  </div>
                )}

                <label className="admin-builder-checkbox">
                  <input
                    type="checkbox"
                    checked={field.required}
                    onChange={(e) => updateField(field.id, { required: e.target.checked })}
                  />
                  {field.type === 'checkbox' ? 'Wajib disetujui (formulir tidak dapat dikirim sebelum dicentang)' : 'Wajib diisi'}
                </label>
                {field.type === 'checkbox' && (
                  <p className="admin-builder-option-helper" style={{ margin: '4px 0 0 0' }}>
                    Responden akan melihat kotak centang khusus dengan pernyataan persetujuan ini pada formulir publik.
                  </p>
                )}
              </div>
            )}
          </div>
        )
          }))}
            </div>
            <div className="admin-builder-toolbar admin-builder-toolbar-bottom" aria-label="Tambah pertanyaan di bawah daftar">
              <div className="admin-builder-toolbar-bottom-head">
                <span className="admin-builder-toolbar-target-pill">
                  {autoNewStepOnAdd
                    ? 'Tambah pertanyaan sebagai langkah baru'
                    : activeStepTab === 'all'
                      ? `Tambah ke: ${getStepLabel(form.pages[form.pages.length - 1]?.id ?? '')}`
                      : `Tambah ke: ${getStepLabel(activeStepTab)}`}
                </span>
              </div>
              {fieldTypeOptions.map((type) => (
                <button
                  key={`bottom-${type}`}
                  type="button"
                  onClick={() => addField(type)}
                  className="admin-secondary-btn admin-builder-add-btn"
                >
                  + {fieldTypeLabels[type]}
                </button>
              ))}
            </div>
          </section>
          )}

          {activeEditorTab === 'steps' && (
            <section
              id="editor-tab-steps"
              role="tabpanel"
              className="admin-builder-panel editorial-form-editor-panel editorial-form-editor-structure-panel"
            >
              <h2>Langkah &amp; Alur</h2>
              <p className="editorial-form-editor-section-note">
                Kelompokkan pertanyaan menjadi beberapa langkah dan lihat peta navigasi lengkap formulir.
              </p>

              <div className="admin-builder-pages-panel">
                <div className="admin-builder-pages-head">
                  <div>
                    <h3>Langkah Form</h3>
                    <p>Kelompokkan pertanyaan per langkah. Setiap langkah harus memiliki minimal satu field.</p>
                  </div>
                  <div className="admin-builder-pages-actions">
                    <button
                      type="button"
                      onClick={autoSplitOneQuestionPerStep}
                      className="admin-secondary-btn"
                      title="Pecah setiap pertanyaan ke langkahnya masing-masing secara berurutan"
                      disabled={!form.fields || form.fields.length === 0}
                    >
                      Pecah 1 Pertanyaan / Langkah
                    </button>
                    <button
                      type="button"
                      onClick={combineAllToOneStep}
                      className="admin-secondary-btn"
                      title="Gabungkan semua pertanyaan ke dalam 1 langkah tunggal"
                      disabled={form.pages.length <= 1}
                    >
                      Gabungkan ke 1 Langkah
                    </button>
                    <button
                      type="button"
                      onClick={addPage}
                      className="admin-secondary-btn admin-builder-add-btn"
                    >
                      + Tambah Langkah
                    </button>
                  </div>
                </div>
                <div className="admin-builder-page-list">
                  {form.pages.map((page, index) => (
                    <div key={page.id} className="admin-builder-page-card">
                      <div className="admin-builder-page-card-head">
                        <strong>Langkah {index + 1}</strong>
                        <button
                          type="button"
                          onClick={() => removePage(page.id)}
                          className="admin-builder-icon-btn danger"
                          disabled={form.pages.length <= 1}
                          aria-label={`Hapus Langkah ${index + 1}`}
                        >
                          ✕
                        </button>
                      </div>
                      <small>
                        {getStepFieldCount(page.id)} field pada langkah ini.
                      </small>
                      {getStepFieldCount(page.id) === 0 && (
                        <small className="admin-builder-warning-text">
                          Langkah kosong tidak bisa disimpan. Tambahkan field atau pindahkan field ke langkah ini.
                        </small>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="admin-outline-panel">
                <div
                  className="admin-outline-header"
                  onClick={() => setShowOutline((prev) => !prev)}
                  role="button"
                  tabIndex={0}
                  aria-expanded={showOutline}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setShowOutline((prev) => !prev)
                    }
                  }}
                >
                  <div className="admin-outline-header-left">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <line x1="8" y1="6" x2="21" y2="6" />
                      <line x1="8" y1="12" x2="21" y2="12" />
                      <line x1="8" y1="18" x2="21" y2="18" />
                      <line x1="3" y1="6" x2="3.01" y2="6" />
                      <line x1="3" y1="12" x2="3.01" y2="12" />
                      <line x1="3" y1="18" x2="3.01" y2="18" />
                    </svg>
                    <strong>Peta Navigasi Formulir (Outline)</strong>
                    <small>({form.fields.length} pertanyaan)</small>
                  </div>
                  <span className={`admin-builder-chevron ${showOutline ? '' : 'collapsed'}`}>▼</span>
                </div>

                {showOutline && (
                  <div className="admin-outline-body">
                    {form.pages.map((page, pageIdx) => {
                      const stepFields = form.fields.filter((f) => f.pageId === page.id)
                      return (
                        <div key={page.id} className="admin-outline-step-group">
                          <div className="admin-outline-step-title">
                            <span>{`Langkah ${pageIdx + 1}`}</span>
                            <span style={{ fontSize: '0.7rem', color: 'var(--ledger-muted)' }}>({stepFields.length} field)</span>
                          </div>
                          {stepFields.length === 0 ? (
                            <small style={{ color: 'var(--ledger-muted)', paddingLeft: '8px', fontStyle: 'italic' }}>
                              Belum ada field di langkah ini
                            </small>
                          ) : (
                            <div className="admin-outline-list">
                              {stepFields.map((f) => {
                                const globalIdx = form.fields.findIndex((item) => item.id === f.id)
                                return (
                                  <button
                                    key={f.id}
                                    type="button"
                                    className={`admin-outline-item ${highlightedFieldId === f.id ? 'active' : ''}`}
                                    onClick={() => handleJumpToField(f.id, f.pageId)}
                                  >
                                    <span className="admin-outline-item-index">#{globalIdx + 1}</span>
                                    <span className="admin-outline-item-label">{f.label || f.name || 'Pertanyaan tanpa label'}</span>
                                    <span className="admin-outline-item-type">{fieldTypeLabels[f.type]}</span>
                                  </button>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeEditorTab === 'settings' && (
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
                  onChange={(e) => setForm({ ...form, successMessage: e.target.value })}
                  className="admin-builder-textarea"
                  rows={3}
                />
              </label>

              <div className="admin-builder-field-grid">
                <label className="admin-builder-field">
                  <span>Status</span>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as AdminFormDetail['status'] })}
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
                    onChange={(e) => setForm({ ...form, mode: e.target.value as AdminFormDetail['mode'] })}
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
                    onChange={(e) => setForm({
                      ...form,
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
                      handleCopyPublicUrl()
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
                          onClick={handleShareWhatsApp}
                        >
                          WhatsApp
                        </button>
                        <button
                          type="button"
                          className="admin-link-btn admin-share-btn x"
                          onClick={handleShareX}
                        >
                          X
                        </button>
                        <button
                          type="button"
                          className="admin-link-btn admin-share-btn threads"
                          onClick={handleShareThreads}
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
          )}
        </div>
      </main>

      {deletedFieldUndo && (
        <div className="admin-undo-toast" role="status" aria-live="polite">
          <span>
            Pertanyaan &quot;{deletedFieldUndo.field.label || deletedFieldUndo.field.name || 'tanpa label'}&quot; dihapus.
          </span>
          <button
            type="button"
            className="admin-undo-toast-btn"
            onClick={handleUndoDeleteField}
          >
            Urungkan
          </button>
        </div>
      )}

      {pendingMergeConfirm !== null && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPendingMergeConfirm(null)
            }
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
              <button
                type="button"
                className="admin-link-btn"
                onClick={() => setPendingMergeConfirm(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="admin-delete-confirm-btn"
                onClick={executeCombineAllToOneStep}
              >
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
            if (e.target === e.currentTarget) {
              setPendingNavigationHref(null)
            }
          }}
        >
          <div className="admin-modal-card" role="dialog" aria-modal="true" aria-labelledby="unsaved-nav-modal-title">
            <div className="admin-modal-head">
              <h3 id="unsaved-nav-modal-title">Perubahan Belum Disimpan</h3>
              <p>Perubahan yang belum disimpan akan hilang jika Anda meninggalkan halaman ini.</p>
            </div>
            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-link-btn"
                onClick={() => setPendingNavigationHref(null)}
              >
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

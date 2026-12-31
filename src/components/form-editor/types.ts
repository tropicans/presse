import {
  getAdminPreviewStorageKey,
  type AdminPreviewField,
  type AdminPreviewForm,
  type AdminPreviewPage,
} from '@/lib/admin-form-preview'

export type EditableField = AdminPreviewField
export type EditablePage = AdminPreviewPage
export type EditorTabId = 'questions' | 'steps' | 'settings'

export interface AdminFormDetail {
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

export const CONDITIONAL_ROUTE_SUBMIT = '__SUBMIT__'

export const fieldTypeOptions: Array<EditableField['type']> = [
  'text',
  'textarea',
  'radio',
  'select',
  'likert',
  'signature',
  'checkbox',
  'file',
]

export const fieldTypeLabels: Record<EditableField['type'], string> = {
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

export function createOptionsForType(
  type: EditableField['type'],
  currentOptions: EditableField['options'] = [],
) {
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

export function createPage(): EditablePage {
  return {
    id: `page-${crypto.randomUUID()}`,
  }
}

export function createField(type: EditableField['type'], pageId: string): EditableField {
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

export function createFormSnapshot(form: AdminFormDetail) {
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

export function createPreviewForm(
  form: Pick<AdminFormDetail, 'title' | 'description' | 'workflow' | 'pages' | 'fields'>,
): AdminPreviewForm {
  return {
    title: form.title,
    description: form.description,
    workflow: form.workflow,
    pages: form.pages,
    fields: form.fields,
  }
}

export function persistPreviewSnapshot(
  form: Pick<AdminFormDetail, 'id' | 'title' | 'description' | 'workflow' | 'pages' | 'fields'>,
) {
  window.localStorage.setItem(getAdminPreviewStorageKey(form.id), JSON.stringify({
    formId: form.id,
    updatedAt: new Date().toISOString(),
    form: createPreviewForm(form),
  }))
}

export function clearPreviewSnapshot(formId: string) {
  window.localStorage.removeItem(getAdminPreviewStorageKey(formId))
}

export function getPublicFormPath(
  currentForm: Pick<AdminFormDetail, 'slug' | 'status'>,
  hasUnsavedChanges = false,
) {
  if (currentForm.status !== 'PUBLISHED' || hasUnsavedChanges) {
    return null
  }

  return `/f/${currentForm.slug}`
}

export function getPublicFormUrl(path: string) {
  if (typeof window === 'undefined') {
    return path
  }

  return new URL(path, window.location.origin).toString()
}

export function getShareText(currentForm: Pick<AdminFormDetail, 'title'>, publicUrl: string) {
  return `Isi formulir "${currentForm.title}" di sini: ${publicUrl}`
}

export function openShareWindow(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

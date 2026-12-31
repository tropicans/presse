export interface AdminFormListItem {
  id: string
  slug: string
  title: string
  description: string | null
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  mode: 'STANDARD' | 'QUIZ' | 'ATTENDANCE'
  submissionCount: number
  quizSummary: {
    totalQuizSubmissions: number
    passedCount: number
    failedCount: number
    passRate: number | null
    averageScorePercentage: number | null
  } | null
  updatedAt: string
}

export const numberFormatter = new Intl.NumberFormat('id-ID')

export const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

export function getPublicFormPath(form: Pick<AdminFormListItem, 'slug' | 'status'>) {
  if (form.status !== 'PUBLISHED') return null
  return `/f/${form.slug}`
}

export function getPublicFormUrl(path: string) {
  if (typeof window === 'undefined') return path
  return new URL(path, window.location.origin).toString()
}

export function getShareText(form: Pick<AdminFormListItem, 'title'>, publicUrl: string) {
  return `Isi formulir "${form.title}" di sini: ${publicUrl}`
}

export function openShareWindow(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function closeDetailsMenu(menu: HTMLDetailsElement | null) {
  if (menu) menu.open = false
}

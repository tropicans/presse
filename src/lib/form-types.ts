import type { SubmissionColumn } from '@/lib/form-analytics'

export type FieldType =
  | 'SHORT_TEXT'
  | 'LONG_TEXT'
  | 'RADIO'
  | 'SELECT'
  | 'YES_NO'
  | 'SIGNATURE'
  | 'CHECKBOX'
  | 'FILE'

export type FormWorkflow = 'STANDARD' | 'WEBINAR'
export type FormMode = 'STANDARD' | 'QUIZ' | 'ATTENDANCE'

export type FormFieldType =
  | 'text'
  | 'textarea'
  | 'radio'
  | 'select'
  | 'likert'
  | 'signature'
  | 'yes_no'
  | 'checkbox'
  | 'file'

interface BaseField {
  id: string
  name: string
  label: string
  type: FormFieldType
  required?: boolean
  isQuizQuestion?: boolean
  copyFromFieldId?: string
  copyFromLabel?: string
}

export interface TextField extends BaseField {
  type: 'text' | 'textarea'
  placeholder?: string | null
  maxLength?: number
  rows?: number
}

export interface RadioField extends BaseField {
  type: 'radio' | 'likert'
  options: string[]
  isQuizQuestion?: boolean
}

export interface SelectField extends BaseField {
  type: 'select'
  options: string[]
  isQuizQuestion?: boolean
}

export interface SignatureField extends BaseField {
  type: 'signature'
}

export interface YesNoField extends BaseField {
  type: 'yes_no'
}

export interface CheckboxField extends BaseField {
  type: 'checkbox'
  placeholder?: string | null
}

export type FileFieldPreset = 'images' | 'pdf' | 'images_and_pdf' | 'all'

export interface FileField extends BaseField {
  type: 'file'
  maxSizeMB?: number
  allowedPreset?: FileFieldPreset
  maxFiles?: number
}

export type FormField =
  | TextField
  | RadioField
  | SelectField
  | SignatureField
  | YesNoField
  | CheckboxField
  | FileField

export interface FormPageDefinition {
  id: string
  fieldIds: string[]
}

export interface FormConditionalRoute {
  fieldId: string
  optionLabel: string
  nextPageId: string
}

export interface FormFieldCopyRule {
  targetFieldId: string
  sourceFieldId: string
  checkboxLabel?: string
}

export interface FileFieldConfig {
  fieldId: string
  maxSizeMB?: number
  allowedPreset?: FileFieldPreset
  maxFiles?: number
}

export interface QuizSettings {
  passingPercentage: number
}

export interface FormStepDefinition {
  id: string
  fieldNames: string[]
}

export interface FormBranchingConfig {
  participantTypeFieldName: string
  internalValue: string
  externalValue: string
  internalOnlyFieldNames: string[]
  steps: FormStepDefinition[]
}

export interface FormSettings {
  workflow: FormWorkflow
  uniqueFields?: string[]
  legacyTarget?: 'attendance'
  branching?: FormBranchingConfig
  quiz?: QuizSettings
  pages?: FormPageDefinition[]
  conditionalRoutes?: FormConditionalRoute[]
  copyRules?: FormFieldCopyRule[]
  fileConfigs?: FileFieldConfig[]
}

export interface PublicFormDefinition {
  id: string
  slug: string
  title: string
  description: string | null
  successMessage: string | null
  submitLabel: string
  fields: FormField[]
  settings: FormSettings
}

export interface AdminFormListItem {
  id: string
  slug: string
  title: string
  description: string | null
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  mode: FormMode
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

export interface AdminEditableFieldOption {
  label: string
  isCorrect: boolean
  points: number
  nextPageId?: string
}

export interface AdminEditableField {
  id: string
  name: string
  label: string
  type: FormFieldType
  required: boolean
  placeholder: string
  pageId: string
  options: AdminEditableFieldOption[]
  copyFromFieldId?: string
  copyFromLabel?: string
  maxSizeMB?: number
  allowedPreset?: FileFieldPreset
  maxFiles?: number
}

export interface AdminFormPage {
  id: string
}

export interface AdminFormDetail {
  id: string
  slug: string
  title: string
  description: string | null
  successMessage: string | null
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  mode: FormMode
  workflow: FormWorkflow
  quizSettings: QuizSettings
  pages: AdminFormPage[]
  fields: AdminEditableField[]
}

export interface AdminSubmissionFileItem {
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

export interface AdminFormSubmissionItem {
  id: string
  createdAt: string
  answers: Record<string, string>
  files?: AdminSubmissionFileItem[]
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

export interface PublicSubmissionSummary {
  submissionId: string
  formTitle: string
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

export interface PublicSubmissionResult {
  id: string
  message: string
}

export interface AdminFormSubmissionsResult {
  form: Pick<AdminFormDetail, 'id' | 'slug' | 'title' | 'status'>
  totalItems: number
  hasParticipantType: boolean
  hasQuiz: boolean
  columns: Array<{
    id: string
    name: string
    label: string
    type: FormFieldType
  }>
  items: AdminFormSubmissionItem[]
  filteredItems: number
  page: number
  pageSize: number
  totalPages: number
}

export interface AdminSubmissionFilters {
  participantType: 'all' | 'internal' | 'external'
  quizStatus: 'all' | 'passed' | 'failed' | 'ungraded'
  sortBy: 'newest' | 'oldest' | 'score-desc' | 'score-asc'
  submissionIds?: string[]
}

export interface AdminSubmissionPagination {
  page: number
  pageSize: number
}

export interface FormAnalyticsOptions {
  range?: string | null
  participantType?: string | null
  search?: string | null
}

export interface FormAnalyticsResult {
  form: {
    id: string
    slug: string
    title: string
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  }
  totalItems: number
  filteredItems: number
  hasParticipantType: boolean
  hasQuiz: boolean
  columns: SubmissionColumn[]
  kpis: {
    totalResponses: number
    totalItems: number
    averageQuizScore: string | null
    quizPassRate: string | null
    latestResponseTime: string
  }
  dailyVolume: Array<{
    day: string
    count: number
    heightPercent: number
    formattedDay: string
  }>
  questionDistributions: Array<{
    column: SubmissionColumn
    totalAnswered: number
    options: Array<{
      label: string
      count: number
      percentage: number
    }>
  }>
}

export class FormSubmissionError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'FormSubmissionError'
    this.status = status
  }
}

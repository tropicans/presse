import type { AdminPreviewField, AdminPreviewPage } from '@/lib/admin-form-preview'

export interface AutoSaveFormCandidate {
  title: string
  pages: AdminPreviewPage[]
  fields: AdminPreviewField[]
}

export interface DeletedFieldUndoState {
  field: AdminPreviewField
  index: number
  wasCollapsed: boolean
}

export function canAutoSaveForm(form: AutoSaveFormCandidate): boolean {
  if (!form.title.trim()) {
    return false
  }

  if (form.pages.length === 0 || form.fields.length === 0) {
    return false
  }

  for (const page of form.pages) {
    if (!form.fields.some((field) => field.pageId === page.id)) {
      return false
    }
  }

  for (const field of form.fields) {
    if (!field.label.trim()) {
      return false
    }

    if (field.type === 'radio' || field.type === 'select' || field.type === 'likert') {
      const hasValidOption = field.options.some((option) => option.label.trim().length > 0)
      if (!hasValidOption) {
        return false
      }
    }
  }

  return true
}

export function countActiveConditionalRoutes(fields: AdminPreviewField[]): number {
  let count = 0

  for (const field of fields) {
    if (field.type !== 'radio' && field.type !== 'select') {
      continue
    }

    for (const option of field.options) {
      if (option.nextPageId && option.nextPageId.trim().length > 0) {
        count += 1
      }
    }
  }

  return count
}

export function restoreDeletedField(
  fields: AdminPreviewField[],
  pages: AdminPreviewPage[],
  undo: DeletedFieldUndoState,
): AdminPreviewField[] {
  if (fields.some((field) => field.id === undo.field.id)) {
    return fields
  }

  const fallbackPageId = pages[0]?.id ?? undo.field.pageId
  const targetPageId = pages.some((page) => page.id === undo.field.pageId)
    ? undo.field.pageId
    : fallbackPageId
  const restoredField: AdminPreviewField = {
    ...undo.field,
    pageId: targetPageId,
  }

  const safeIndex = Math.min(Math.max(undo.index, 0), fields.length)
  const nextFields = [...fields]
  nextFields.splice(safeIndex, 0, restoredField)
  return nextFields
}

export function buildSyncedFieldKeyMap(
  currentKeys: ReadonlyMap<string, string>,
  submittedFields: ReadonlyArray<{ id: string }>,
  persistedFields: ReadonlyArray<{ id: string }>,
): Map<string, string> {
  const nextMap = new Map(currentKeys)

  if (submittedFields.length === persistedFields.length) {
    for (let index = 0; index < persistedFields.length; index += 1) {
      const submittedId = submittedFields[index].id
      const persistedId = persistedFields[index].id
      const stableKey = currentKeys.get(submittedId) ?? submittedId
      nextMap.set(persistedId, stableKey)
    }
    return nextMap
  }

  for (const field of persistedFields) {
    if (!nextMap.has(field.id)) {
      nextMap.set(field.id, field.id)
    }
  }

  return nextMap
}

export interface FormValidationSummary {
  titleError: string | null
  emptyStepIds: string[]
  fieldErrors: Record<string, string>
  firstInvalidFieldId: string | null
  summaryMessage: string | null
}

export function getFormValidationErrors(form: AutoSaveFormCandidate): FormValidationSummary {
  const titleError = !form.title.trim() ? 'Judul form wajib diisi.' : null
  const emptyStepIds = form.pages
    .filter((page) => !form.fields.some((field) => field.pageId === page.id))
    .map((page) => page.id)

  const fieldErrors: Record<string, string> = {}
  let firstInvalidFieldId: string | null = null

  for (const field of form.fields) {
    if (!field.label.trim()) {
      fieldErrors[field.id] = 'Label pertanyaan wajib diisi.'
      firstInvalidFieldId ??= field.id
      continue
    }

    if (field.type === 'radio' || field.type === 'select' || field.type === 'likert') {
      const validOptions = field.options.filter((option) => option.label.trim().length > 0)
      if (validOptions.length === 0) {
        fieldErrors[field.id] = 'Tambahkan minimal satu opsi jawaban.'
        firstInvalidFieldId ??= field.id
        continue
      }

      if (field.type === 'radio' || field.type === 'likert') {
        const correctCount = validOptions.filter((option) => option.isCorrect).length
        if (correctCount > 1) {
          fieldErrors[field.id] = 'Hanya boleh ada satu jawaban benar per pertanyaan.'
          firstInvalidFieldId ??= field.id
        }
      }
    }
  }

  let summaryMessage: string | null = null
  if (titleError) {
    summaryMessage = titleError
  } else if (emptyStepIds.length > 0) {
    summaryMessage = 'Setiap langkah harus memiliki minimal satu field sebelum disimpan.'
  } else if (firstInvalidFieldId) {
    summaryMessage = fieldErrors[firstInvalidFieldId]
  }

  return {
    titleError,
    emptyStepIds,
    fieldErrors,
    firstInvalidFieldId,
    summaryMessage,
  }
}

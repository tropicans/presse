import {
  createField,
  createPage,
  type AdminFormDetail,
  type EditableField,
  type EditablePage,
} from '@/components/form-editor/types'

export function updateFieldInForm(
  form: AdminFormDetail,
  fieldId: string,
  patch: Partial<EditableField>,
): AdminFormDetail {
  return {
    ...form,
    fields: form.fields.map((field) =>
      field.id === fieldId ? { ...field, ...patch } : field
    ),
  }
}

export function duplicateFieldInForm(
  form: AdminFormDetail,
  fieldId: string,
): { form: AdminFormDetail; cloneId: string | null } {
  const index = form.fields.findIndex((f) => f.id === fieldId)
  if (index === -1) return { form, cloneId: null }

  const source = form.fields[index]
  const cloneId = `new-${crypto.randomUUID()}`
  const clonedField: EditableField = {
    ...source,
    id: cloneId,
    label: source.label ? `${source.label} (Salinan)` : 'Salinan Pertanyaan',
    options: source.options.map((opt) => ({ ...opt })),
  }

  const nextFields = [...form.fields]
  nextFields.splice(index + 1, 0, clonedField)
  return {
    form: { ...form, fields: nextFields },
    cloneId,
  }
}

export function moveFieldInForm(
  form: AdminFormDetail,
  fieldId: string,
  direction: 'up' | 'down',
): AdminFormDetail {
  const index = form.fields.findIndex((field) => field.id === fieldId)
  if (index === -1) return form

  const targetIndex = direction === 'up' ? index - 1 : index + 1
  if (targetIndex < 0 || targetIndex >= form.fields.length) return form

  const fields = [...form.fields]
  const [field] = fields.splice(index, 1)
  fields.splice(targetIndex, 0, field)
  return { ...form, fields }
}

export function splitOneQuestionPerStep(form: AdminFormDetail): AdminFormDetail {
  if (form.fields.length === 0) return form
  const newPages: EditablePage[] = form.fields.map((_, index) => ({ id: `page-${index + 1}` }))
  const nextFields = form.fields.map((field, index) => ({ ...field, pageId: newPages[index].id }))
  return { ...form, pages: newPages, fields: nextFields }
}

export function combineAllStepsToOne(form: AdminFormDetail): AdminFormDetail {
  if (form.pages.length <= 1) return form
  const firstPageId = form.pages[0]?.id || 'page-1'
  const nextFields = form.fields.map((field) => ({
    ...field,
    pageId: firstPageId,
    options: field.options.map((opt) => ({ ...opt, nextPageId: undefined })),
  }))
  return { ...form, pages: [{ id: firstPageId }], fields: nextFields }
}

export function addFieldToForm(
  form: AdminFormDetail,
  type: EditableField['type'],
  activeStepTab: string,
  autoNewStepOnAdd: boolean,
): { form: AdminFormDetail; createdFieldId: string } {
  let targetPageId: string
  let nextPages = form.pages

  if (autoNewStepOnAdd) {
    const newPage = createPage()
    nextPages = [...form.pages, newPage]
    targetPageId = newPage.id
  } else {
    targetPageId =
      activeStepTab !== 'all' && form.pages.some((page) => page.id === activeStepTab)
        ? activeStepTab
        : form.pages[form.pages.length - 1]?.id ?? 'page-1'
  }

  const newField = createField(type, targetPageId)
  const lastIndexInPage = form.fields.reduce(
    (lastIdx, field, idx) => (field.pageId === targetPageId ? idx : lastIdx),
    -1,
  )
  const nextFields = [...form.fields]
  if (lastIndexInPage !== -1) nextFields.splice(lastIndexInPage + 1, 0, newField)
  else nextFields.push(newField)

  return {
    form: { ...form, pages: nextPages, fields: nextFields },
    createdFieldId: newField.id,
  }
}

export function removePageFromForm(form: AdminFormDetail, pageId: string): AdminFormDetail {
  if (form.pages.length <= 1) return form
  const nextPages = form.pages.filter((page) => page.id !== pageId)
  const fallbackPageId = nextPages[0]?.id ?? form.pages[0].id
  return {
    ...form,
    pages: nextPages,
    fields: form.fields.map((field) =>
      field.pageId === pageId ? { ...field, pageId: fallbackPageId } : field
    ),
  }
}

export function updateOptionInForm(
  form: AdminFormDetail,
  fieldId: string,
  optionIndex: number,
  patch: Partial<EditableField['options'][number]>,
): AdminFormDetail {
  return {
    ...form,
    fields: form.fields.map((field) => {
      if (field.id !== fieldId) return field
      return {
        ...field,
        options: field.options.map((option, index) => {
          if (index !== optionIndex) return patch.isCorrect ? { ...option, isCorrect: false } : option
          return { ...option, ...patch }
        }),
      }
    }),
  }
}

export function appendOptionInForm(form: AdminFormDetail, fieldId: string): AdminFormDetail {
  return {
    ...form,
    fields: form.fields.map((field) =>
      field.id === fieldId
        ? {
            ...field,
            options: [
              ...field.options,
              { label: `Opsi ${field.options.length + 1}`, isCorrect: false, points: 0, nextPageId: '' },
            ],
          }
        : field
    ),
  }
}

export function insertOptionAfterInForm(
  form: AdminFormDetail,
  fieldId: string,
  optionIndex: number,
): AdminFormDetail {
  return {
    ...form,
    fields: form.fields.map((field) => {
      if (field.id !== fieldId) return field
      const nextOptions = [...field.options]
      nextOptions.splice(optionIndex + 1, 0, { label: '', isCorrect: false, points: 0, nextPageId: '' })
      return { ...field, options: nextOptions }
    }),
  }
}

export function removeOptionInForm(
  form: AdminFormDetail,
  fieldId: string,
  optionIndex: number,
): AdminFormDetail {
  return {
    ...form,
    fields: form.fields.map((field) =>
      field.id === fieldId
        ? { ...field, options: field.options.filter((_, index) => index !== optionIndex) }
        : field
    ),
  }
}

export function applyBulkOptionsInForm(
  form: AdminFormDetail,
  fieldId: string,
  bulkText: string,
  replaceAll: boolean,
): AdminFormDetail | null {
  const lines = bulkText.split('\n').map((line) => line.trim()).filter((line) => line.length > 0)
  if (lines.length === 0) return null

  const newOptions = lines.map((line) => ({ label: line, isCorrect: false, points: 0, nextPageId: '' }))
  return {
    ...form,
    fields: form.fields.map((field) =>
      field.id === fieldId
        ? { ...field, options: replaceAll ? newOptions : [...field.options, ...newOptions] }
        : field
    ),
  }
}

export function remapSavedFieldIds(
  current: AdminFormDetail,
  submittedFields: ReadonlyArray<{ id: string }>,
  persistedFields: ReadonlyArray<{ id: string }>,
): AdminFormDetail {
  if (submittedFields.length !== persistedFields.length) return current

  const idRemap = new Map<string, string>()
  submittedFields.forEach((submitted, idx) => {
    const persistedId = persistedFields[idx].id
    if (submitted.id !== persistedId) idRemap.set(submitted.id, persistedId)
  })
  if (idRemap.size === 0) return current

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
}

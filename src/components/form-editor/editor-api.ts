import type { AdminFormDetail } from '@/components/form-editor/types'

export async function fetchAdminFormDetail(formId: string): Promise<AdminFormDetail> {
  const res = await fetch(`/api/admin/forms/${formId}`)
  const json = await res.json()

  if (!res.ok) {
    throw new Error(json.error || 'Gagal memuat form')
  }

  return json.data as AdminFormDetail
}

export async function patchAdminFormDetail(
  formId: string,
  nextForm: AdminFormDetail,
): Promise<AdminFormDetail> {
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
    throw new Error(json.error || 'Gagal menyimpan perubahan')
  }

  return json.data as AdminFormDetail
}

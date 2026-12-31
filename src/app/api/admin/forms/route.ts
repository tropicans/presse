import { NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/auth'
import { isAllowedOrigin } from '@/lib/csrf'
import { isValidFormTemplateId, type FormTemplateId } from '@/lib/form-templates'
import { createAdminForm, FormSubmissionError, listAdminForms } from '@/lib/forms'

const MAX_FORM_TITLE_LENGTH = 200

export async function GET() {
  const session = await getAdminSession()

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const forms = await listAdminForms()
  return NextResponse.json({ data: forms })
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan' }, { status: 403 })
  }

  const session = await getAdminSession()

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Format data JSON tidak valid' }, { status: 400 })
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Format data JSON tidak valid' }, { status: 400 })
    }

    const rawTitle = (body as Record<string, unknown>).title
    const rawTemplateId = (body as Record<string, unknown>).templateId
    const title = typeof rawTitle === 'string' ? rawTitle : ''
    if (title.length > MAX_FORM_TITLE_LENGTH) {
      return NextResponse.json(
        { error: `Judul form maksimal ${MAX_FORM_TITLE_LENGTH} karakter` },
        { status: 400 },
      )
    }

    let templateId: FormTemplateId | undefined
    if (rawTemplateId !== undefined && rawTemplateId !== null && rawTemplateId !== '') {
      if (!isValidFormTemplateId(rawTemplateId)) {
        return NextResponse.json({ error: 'Template form tidak valid' }, { status: 400 })
      }
      templateId = rawTemplateId
    }

    const form = await createAdminForm(title, templateId)

    return NextResponse.json({ data: form }, { status: 201 })
  } catch (error) {
    if (error instanceof FormSubmissionError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error('Error creating form:', error)
    return NextResponse.json({ error: 'Gagal membuat form' }, { status: 500 })
  }
}

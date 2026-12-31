import { NextRequest, NextResponse } from 'next/server'
import { getAdminSession } from '@/lib/auth'
import { isAllowedOrigin } from '@/lib/csrf'
import { duplicateAdminForm, FormSubmissionError } from '@/lib/forms'

interface RouteContext {
  params: Promise<{
    id: string
  }>
}

export async function POST(request: NextRequest, context: RouteContext) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan' }, { status: 403 })
  }

  const session = await getAdminSession()

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id } = await context.params
    const duplicated = await duplicateAdminForm(id)

    return NextResponse.json({ data: duplicated }, { status: 201 })
  } catch (error) {
    if (error instanceof FormSubmissionError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    console.error('Error duplicating admin form:', error)
    return NextResponse.json({ error: 'Gagal menduplikasi form' }, { status: 500 })
  }
}

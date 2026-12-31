import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { acceptAdminInvitation } from '@/lib/admin-invitations'
import { isAllowedOrigin } from '@/lib/csrf'
import { getClientIp, rateLimitAsync } from '@/lib/rate-limit'

const ACCEPT_RATE_LIMIT = { limit: 10, windowMs: 60_000 } // 10 requests per minute per IP

export async function POST(req: NextRequest) {
  if (!isAllowedOrigin(req)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan' }, { status: 403 })
  }

  const ip = getClientIp(req.headers)
  const rl = await rateLimitAsync(`invite-accept:${ip}`, ACCEPT_RATE_LIMIT)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Terlalu banyak permintaan penerimaan undangan. Silakan coba lagi nanti.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
          'X-RateLimit-Limit': String(ACCEPT_RATE_LIMIT.limit),
          'X-RateLimit-Remaining': '0',
        },
      },
    )
  }

  const session = await getServerSession(authOptions)

  if (!session?.user?.email) {
    return NextResponse.json(
      { error: 'Silakan masuk dengan akun Google terlebih dahulu' },
      { status: 401 },
    )
  }

  let body: { token?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json(
      { error: 'Format data JSON tidak valid' },
      { status: 400 },
    )
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json(
      { error: 'Format data JSON tidak valid' },
      { status: 400 },
    )
  }

  if (!body.token || typeof body.token !== 'string') {
    return NextResponse.json(
      { error: 'Token undangan wajib disertakan' },
      { status: 400 },
    )
  }

  try {
    const result = await acceptAdminInvitation(body.token, {
      email: session.user.email,
      name: session.user.name,
    })

    if (!result.success) {
      return NextResponse.json(
        { error: result.error ?? 'Gagal menerima undangan' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      ok: true,
      role: result.role,
      message: 'Undangan berhasil diterima. Akses admin aktif.',
    })
  } catch (error) {
    console.error('[public/invite/accept] Error:', error)
    return NextResponse.json(
      { error: 'Terjadi kesalahan sistem saat menerima undangan' },
      { status: 500 }
    )
  }
}

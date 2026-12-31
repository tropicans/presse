import { NextRequest, NextResponse } from 'next/server'
import { getAdminInvitationByToken } from '@/lib/admin-invitations'
import { getClientIp, rateLimitAsync } from '@/lib/rate-limit'

const VERIFY_RATE_LIMIT = { limit: 30, windowMs: 60_000 } // 30 requests per minute per IP

export async function GET(req: NextRequest) {
  const ip = getClientIp(req.headers)
  const rl = await rateLimitAsync(`invite-verify:${ip}`, VERIFY_RATE_LIMIT)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Terlalu banyak permintaan verifikasi undangan. Silakan coba lagi nanti.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
          'X-RateLimit-Limit': String(VERIFY_RATE_LIMIT.limit),
          'X-RateLimit-Remaining': '0',
        },
      },
    )
  }

  const token = req.nextUrl.searchParams.get('token')

  if (!token) {
    return NextResponse.json(
      { error: 'Token undangan tidak disertakan' },
      { status: 400 }
    )
  }

  try {
    const invitation = await getAdminInvitationByToken(token)

    if (!invitation) {
      return NextResponse.json(
        { error: 'Tautan undangan tidak valid atau tidak ditemukan' },
        { status: 404 }
      )
    }

    const now = new Date()
    const isExpired = invitation.status === 'EXPIRED' || new Date(invitation.expiresAt) < now

    return NextResponse.json({
      ok: true,
      invitation: {
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        expiresAt: invitation.expiresAt,
        isExpired,
        invitedBy: invitation.invitedBy
          ? {
              email: invitation.invitedBy.email,
              name: invitation.invitedBy.name,
            }
          : null,
      },
    })
  } catch (error) {
    console.error('[public/invite/verify] Error:', error)
    return NextResponse.json(
      { error: 'Gagal memverifikasi token undangan' },
      { status: 500 }
    )
  }
}

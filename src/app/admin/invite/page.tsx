import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getAdminInvitationByToken } from '@/lib/admin-invitations'
import AdminInviteClaim from '@/components/AdminInviteClaim'

export default async function AdminInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const { token } = await searchParams

  if (!token) {
    return (
      <AdminInviteClaim
        inviteInfo={{
          valid: false,
          error: 'Tautan undangan tidak menyertakan token yang valid.',
        }}
      />
    )
  }

  const invitation = await getAdminInvitationByToken(token)

  if (!invitation) {
    return (
      <AdminInviteClaim
        inviteInfo={{
          valid: false,
          error: 'Tautan undangan tidak ditemukan atau sudah kadaluwarsa.',
        }}
      />
    )
  }

  const now = new Date()
  const isExpired = invitation.status === 'EXPIRED' || new Date(invitation.expiresAt) < now

  if (isExpired) {
    return (
      <AdminInviteClaim
        inviteInfo={{
          valid: false,
          isExpired: true,
          error: 'Masa berlaku tautan undangan ini telah habis (melebihi 48 jam).',
        }}
      />
    )
  }

  // Check if user is already logged in (without mutating invitation state during GET render)
  const session = await getServerSession(authOptions)
  const loggedInEmail = session?.user?.email?.trim().toLowerCase() ?? null
  const alreadyAuthenticatedMatching = Boolean(
    loggedInEmail && loggedInEmail === invitation.email.toLowerCase(),
  )
  const authenticatedEmailMismatch =
    loggedInEmail && !alreadyAuthenticatedMatching ? loggedInEmail : undefined

  return (
    <AdminInviteClaim
      inviteInfo={{
        valid: true,
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        expiresAt: invitation.expiresAt.toISOString(),
        isExpired: false,
        invitedBy: invitation.invitedBy
          ? {
              email: invitation.invitedBy.email,
              name: invitation.invitedBy.name,
            }
          : null,
        token: alreadyAuthenticatedMatching ? token : undefined,
        alreadyAuthenticatedMatching,
        authenticatedEmailMismatch,
      }}
    />
  )
}

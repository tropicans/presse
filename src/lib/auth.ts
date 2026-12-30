import { readRequiredEnv, readRequiredEnvList } from './env'
import type { NextAuthOptions } from 'next-auth'
import GoogleProvider from 'next-auth/providers/google'
import { getServerSession } from 'next-auth'
import { getEffectiveAdminUser, acceptAdminInvitationById } from './admin-invitations'
import { prisma } from './prisma'

const googleClientId = readRequiredEnv(process.env, 'GOOGLE_CLIENT_ID')
const googleClientSecret = readRequiredEnv(process.env, 'GOOGLE_CLIENT_SECRET')
const nextAuthSecret = readRequiredEnv(process.env, 'NEXTAUTH_SECRET')

function getAdminEmails() {
  return readRequiredEnvList(process.env, 'ADMIN_EMAILS').map((email) => email.toLowerCase())
}

export const authOptions: NextAuthOptions = {
  secret: nextAuthSecret,
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60,
  },
  providers: [
    GoogleProvider({
      clientId: googleClientId,
      clientSecret: googleClientSecret,
    }),
  ],
  callbacks: {
    async signIn({ user, profile }) {
      const emailVerified = (profile as { email_verified?: boolean } | undefined)?.email_verified
      if (emailVerified !== true) return false
      if (!user?.email) return false
      const normalizedEmail = user.email.trim().toLowerCase()

      // 1. Check if root superadmin (.env) or active admin in DB
      const effective = await getEffectiveAdminUser(normalizedEmail)
      if (effective && effective.isActive) {
        return true
      }

      // 2. Check if user has an unexpired pending invitation to auto-claim
      try {
        const pendingInvite = await prisma.adminInvitation.findFirst({
          where: {
            email: normalizedEmail,
            status: 'PENDING',
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        })

        if (pendingInvite) {
          const claimResult = await acceptAdminInvitationById(pendingInvite.id, {
            email: normalizedEmail,
            name: user.name,
          })
          return claimResult.success
        }
      } catch (error) {
        console.error('[auth] Error checking/claiming admin invitation:', error)
      }

      return false
    },
    async session({ session }) {
      if (session?.user?.email) {
        const effective = await getEffectiveAdminUser(session.user.email)
        if (effective && effective.isActive) {
          session.user.role = effective.role
          session.user.isSuperAdmin = effective.isSuperAdmin
        } else {
          session.user.role = undefined
          session.user.isSuperAdmin = undefined
        }
      }
      return session
    },
  },
  pages: {
    signIn: '/admin/login',
    error: '/admin/login',
  },
}

export async function getAdminSession() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.email) return null
  const effective = await getEffectiveAdminUser(session.user.email)
  if (!effective || !effective.isActive) return null
  session.user.role = effective.role
  session.user.isSuperAdmin = effective.isSuperAdmin
  return session
}

export function isAdminEmail(email: string): boolean {
  return getAdminEmails().includes(email.toLowerCase())
}


'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { signOut } from 'next-auth/react'
import FormLogo from '@/components/FormLogo'

interface SuperadminItem {
  id: string
  email: string
  role: 'SUPERADMIN'
  isRoot: boolean
  isActive: boolean
}

interface AdminUserItem {
  id: string
  email: string
  name: string | null
  role: 'SUPERADMIN' | 'ADMIN'
  isActive: boolean
  createdAt: string
}

interface AdminInvitationItem {
  id: string
  email: string
  role: 'SUPERADMIN' | 'ADMIN'
  token: string
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED'
  expiresAt: string
  createdAt: string
  isExpired?: boolean
  invitedBy?: {
    email: string
    name: string | null
  } | null
}

interface TeamData {
  superadmins: SuperadminItem[]
  users: AdminUserItem[]
  invitations: AdminInvitationItem[]
  baseUrl?: string
}

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

function resolveInviteOrigin(baseUrl?: string): string {
  if (baseUrl && !baseUrl.includes('0.0.0.0')) {
    return baseUrl
  }
  if (typeof window !== 'undefined' && !window.location.origin.includes('0.0.0.0')) {
    return window.location.origin
  }
  return ''
}

export default function AdminUsersManagement({ currentUserEmail }: { currentUserEmail: string }) {
  const [data, setData] = useState<TeamData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'ADMIN' | 'SUPERADMIN'>('ADMIN')
  const [inviting, setInviting] = useState(false)
  const [latestInviteUrl, setLatestInviteUrl] = useState<string | null>(null)
  const [copiedToken, setCopiedToken] = useState<string | null>(null)

  const [pendingRevoke, setPendingRevoke] = useState<{
    type: 'invitation' | 'user'
    id: string
    name: string
  } | null>(null)
  const [revoking, setRevoking] = useState(false)

  const loadTeamData = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await fetch('/api/admin/users')
      const json = await res.json()
      if (!res.ok) {
        setLoadError(json.error || 'Gagal memuat daftar tim')
        return
      }
      setData(json.data)
    } catch {
      setLoadError('Gagal terhubung ke server. Periksa koneksi Anda lalu coba lagi.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadTeamData()
  }, [loadTeamData])

  useEffect(() => {
    if (!pendingRevoke || revoking) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPendingRevoke(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pendingRevoke, revoking])

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteEmail.trim()) return

    setInviting(true)
    setFeedback(null)
    setLatestInviteUrl(null)

    try {
      const res = await fetch('/api/admin/users/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      })

      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', message: json.error || 'Gagal membuat undangan' })
        return
      }

      const effectiveBaseUrl = resolveInviteOrigin(data?.baseUrl)
      const cleanUrl = json.inviteUrl?.includes('0.0.0.0') && effectiveBaseUrl
        ? json.inviteUrl.replace(/https?:\/\/0\.0\.0\.0:\d+/, effectiveBaseUrl)
        : json.inviteUrl

      setLatestInviteUrl(cleanUrl)
      setInviteEmail('')
      setFeedback({ type: 'success', message: 'Tautan undangan 48 jam berhasil dibuat.' })
      await loadTeamData()
    } catch {
      setFeedback({ type: 'error', message: 'Terjadi kesalahan sistem saat membuat undangan.' })
    } finally {
      setInviting(false)
    }
  }

  const handleCopyLink = async (url: string, keyId: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedToken(keyId)
      setTimeout(() => setCopiedToken(null), 2500)
    } catch {
      setFeedback({ type: 'error', message: 'Gagal menyalin tautan ke clipboard.' })
    }
  }

  const executeRevoke = async () => {
    if (!pendingRevoke) return
    setRevoking(true)
    try {
      const res = await fetch('/api/admin/users/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: pendingRevoke.type, id: pendingRevoke.id }),
      })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'error', message: json.error || 'Gagal mencabut akses' })
        return
      }
      setFeedback({ type: 'success', message: json.message || 'Akses berhasil diperbarui.' })
      setPendingRevoke(null)
      await loadTeamData()
    } catch {
      setFeedback({ type: 'error', message: 'Gagal memproses pencabutan akses.' })
    } finally {
      setRevoking(false)
    }
  }

  const allActiveAdmins = [
    ...(data?.superadmins ?? []).map((sa) => ({
      id: sa.id,
      email: sa.email,
      name: 'Super Admin (Env)',
      role: sa.role,
      isRoot: true,
      isActive: true,
      createdAt: null,
    })),
    ...(data?.users ?? []).map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      isRoot: false,
      isActive: u.isActive,
      createdAt: u.createdAt,
    })),
  ]

  const pendingInvitations = data?.invitations ?? []

  return (
    <div className="forms-dashboard-shell">
      <header className="forms-dashboard-topbar">
        <div className="forms-dashboard-brand">
          <FormLogo size="sm" />
          <div>
            <strong>Form</strong>
            <span>Manajemen Akses &amp; Tim</span>
          </div>
        </div>

        <div className="forms-dashboard-topbar-actions">
          <button
            type="button"
            className="forms-dashboard-topbar-icon"
            onClick={() => signOut({ callbackUrl: '/admin/login' })}
            aria-label="Logout"
            title="Keluar dari akun admin"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
          </button>
        </div>
      </header>

      <div className="forms-dashboard-layout">
        <aside className="forms-dashboard-sidebar" aria-label="Sidebar tim">
          <div className="forms-dashboard-sidebar-head">
            <h2>Pengaturan</h2>
            <p>Akses &amp; Pengguna</p>
          </div>

          <nav className="forms-dashboard-sidebar-nav" aria-label="Navigasi admin">
            <Link href="/admin/forms">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
              </svg>
              <span>Formulir</span>
            </Link>

            <Link href="/admin">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 5h16" />
                <path d="M4 12h16" />
                <path d="M4 19h16" />
              </svg>
              <span>Kehadiran</span>
            </Link>

            <Link href="/admin/users" className="active" aria-current="page">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
              <span>Pengguna / Tim</span>
            </Link>
          </nav>

          <div className="forms-dashboard-sidebar-foot">
            <span className="users-sidebar-account">
              Login sebagai: <strong>{currentUserEmail}</strong>
            </span>
          </div>
        </aside>

        <main className="forms-dashboard-main">
          <div className="users-page-head">
            <p className="users-page-overline">Hak Akses &amp; Otorisasi</p>
            <h1 className="users-page-title">Pengguna &amp; Tim Pengelola</h1>
            <p className="users-page-subtitle">
              Undang anggota tim baru menggunakan tautan Google OAuth dan kelola status hak akses secara fleksibel.
            </p>
          </div>

          {feedback && (
            <div className={`mono-alert ${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>
              <span>{feedback.message}</span>
              <button
                type="button"
                className="mono-alert-close"
                onClick={() => setFeedback(null)}
                aria-label="Tutup pesan"
              >
                ×
              </button>
            </div>
          )}

          {loadError && (
            <div className="mono-alert error" role="alert">
              <span>{loadError}</span>
              <button type="button" className="users-btn-secondary" onClick={() => void loadTeamData()}>
                Coba Lagi
              </button>
            </div>
          )}

          <section className="users-kpi-grid" aria-label="Ringkasan tim">
            <div className="users-kpi-card">
              <span className="users-kpi-label">Total Pengguna Aktif</span>
              <p className="users-kpi-value">
                {loading ? '...' : allActiveAdmins.filter((a) => a.isActive).length}
              </p>
            </div>

            <div className="users-kpi-card">
              <span className="users-kpi-label">Undangan Tertunda (Pending)</span>
              <p className="users-kpi-value">
                {loading ? '...' : pendingInvitations.length}
              </p>
            </div>

            <div className="users-kpi-card">
              <span className="users-kpi-label">Superadmin Utama</span>
              <p className="users-kpi-value">
                {loading ? '...' : (data?.superadmins ?? []).length}
              </p>
            </div>
          </section>

          <section className="users-section-card">
            <h2 className="users-section-title">Undang Pengguna Baru</h2>
            <p className="users-section-desc">
              Masukkan alamat email Google calon pengguna. Sistem akan membuat tautan undangan ber-token yang berlaku selama 48 jam.
            </p>

            <form onSubmit={handleCreateInvite} className="users-invite-form invite-alert-spaced">
              <div className="users-field-group">
                <label htmlFor="invite-email-input" className="users-field-label">
                  Email Google
                </label>
                <input
                  id="invite-email-input"
                  type="email"
                  required
                  placeholder="nama@instansi.go.id"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="users-input"
                />
              </div>

              <div className="users-field-group">
                <label htmlFor="invite-role-select" className="users-field-label">
                  Peran
                </label>
                <select
                  id="invite-role-select"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'ADMIN' | 'SUPERADMIN')}
                  className="users-select"
                >
                  <option value="ADMIN">ADMIN (Kelola Form &amp; Data)</option>
                  <option value="SUPERADMIN">SUPERADMIN (Hak Penuh &amp; Tim)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={inviting || !inviteEmail.trim()}
                className="users-btn-primary"
              >
                {inviting ? 'Membuat Tautan...' : 'Buat Tautan Undangan'}
              </button>
            </form>

            {latestInviteUrl && (
              <div className="users-invite-result">
                <div className="users-invite-result-head">
                  <label htmlFor="generated-invite-url" className="users-field-label">
                    Tautan Undangan Siap Dibagikan (Berlaku 48 Jam)
                  </label>
                  <span className="users-count-pill">TTL: 48 Jam</span>
                </div>

                <div className="users-invite-result-row">
                  <input
                    id="generated-invite-url"
                    type="text"
                    readOnly
                    value={latestInviteUrl}
                    className="users-input users-invite-url-input"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyLink(latestInviteUrl, 'latest')}
                    className={`users-btn-secondary${copiedToken === 'latest' ? ' is-copied' : ''}`}
                  >
                    {copiedToken === 'latest' ? 'Tersalin' : 'Salin Tautan'}
                  </button>
                </div>
                <p className="users-invite-hint">
                  Kirim tautan ini via WhatsApp, Telegram, atau Email kepada calon admin. Pengguna akan mengonfirmasi dengan akun Google mereka.
                </p>
              </div>
            )}
          </section>

          {!loading && !loadError && pendingInvitations.length > 0 && (
            <section className="users-section-card">
              <div className="users-section-head">
                <div>
                  <h2 className="users-section-title">Undangan Tertunda (Menunggu Klaim)</h2>
                  <p className="users-section-desc">
                    Tautan yang telah dibagikan dan belum diklaim oleh pengguna yang diundang.
                  </p>
                </div>
                <span className="users-count-pill">{pendingInvitations.length} Pending</span>
              </div>

              <div className="users-table-wrap">
                <table className="users-table">
                  <thead>
                    <tr>
                      <th scope="col">Email Diundang</th>
                      <th scope="col">Peran</th>
                      <th scope="col">Dibuat</th>
                      <th scope="col">Batas Waktu</th>
                      <th scope="col" className="users-text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingInvitations.map((inv) => {
                      const origin = resolveInviteOrigin(data?.baseUrl)
                      const url = `${origin}/admin/invite?token=${inv.token}`
                      return (
                        <tr key={inv.id}>
                          <td><strong>{inv.email}</strong></td>
                          <td>
                            <span className="users-role-badge">{inv.role}</span>
                          </td>
                          <td>{dateTimeFormatter.format(new Date(inv.createdAt))}</td>
                          <td>
                            <span className={inv.isExpired ? 'users-text-error' : ''}>
                              {inv.isExpired ? 'Kadaluwarsa' : dateTimeFormatter.format(new Date(inv.expiresAt))}
                            </span>
                          </td>
                          <td className="users-text-right">
                            <div className="users-table-actions">
                              <button
                                type="button"
                                onClick={() => handleCopyLink(url, inv.id)}
                                className={`users-btn-secondary${copiedToken === inv.id ? ' is-copied' : ''}`}
                              >
                                {copiedToken === inv.id ? 'Tersalin' : 'Salin Link'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingRevoke({ type: 'invitation', id: inv.id, name: inv.email })}
                                className="users-btn-danger"
                              >
                                Batalkan
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="users-section-card">
            <div className="users-section-head">
              <div>
                <h2 className="users-section-title">Daftar Anggota Tim</h2>
                <p className="users-section-desc">
                  Seluruh pengguna yang memiliki akses untuk masuk ke dashboard admin.
                </p>
              </div>
              <span className="users-count-pill">
                {loading ? 'Memuat...' : `${allActiveAdmins.length} Pengguna`}
              </span>
            </div>

            {loading ? (
              <div className="users-table-wrap" aria-busy="true" aria-label="Memuat daftar anggota tim">
                <table className="users-table">
                  <thead>
                    <tr>
                      <th scope="col">Pengguna</th>
                      <th scope="col">Hak Akses</th>
                      <th scope="col">Tipe Akun</th>
                      <th scope="col">Status</th>
                      <th scope="col" className="users-text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: 3 }).map((_, index) => (
                      <tr key={index}>
                        <td><div className="admin-skeleton-line medium" /></td>
                        <td><div className="admin-skeleton-badge" /></td>
                        <td><div className="admin-skeleton-line short" /></td>
                        <td><div className="admin-skeleton-badge" /></td>
                        <td className="users-text-right"><div className="admin-skeleton-line short" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : loadError ? (
              <div className="users-empty-state">
                Daftar anggota tim belum dapat dimuat. Gunakan tombol &ldquo;Coba Lagi&rdquo; di atas untuk memuat ulang.
              </div>
            ) : allActiveAdmins.length === 0 ? (
              <div className="users-empty-state">
                Belum ada anggota tim terdaftar. Undang administrator baru melalui formulir di atas.
              </div>
            ) : (
              <div className="users-table-wrap">
                <table className="users-table">
                  <thead>
                    <tr>
                      <th scope="col">Pengguna</th>
                      <th scope="col">Hak Akses</th>
                      <th scope="col">Tipe Akun</th>
                      <th scope="col">Status</th>
                      <th scope="col" className="users-text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allActiveAdmins.map((user) => {
                      const isSelf = user.email.toLowerCase() === currentUserEmail.toLowerCase()
                      return (
                        <tr key={user.id}>
                          <td>
                            <div><strong>{user.email}</strong></div>
                            {user.name && (
                              <div className="users-sidebar-account">{user.name}</div>
                            )}
                          </td>
                          <td>
                            <span className={`users-role-badge${user.role === 'SUPERADMIN' ? ' superadmin' : ''}`}>
                              {user.role}
                            </span>
                          </td>
                          <td>
                            {user.isRoot ? 'Superadmin Utama (.env)' : 'Admin Undangan (DB)'}
                          </td>
                          <td>
                            <span className={`users-status-badge ${user.isActive ? 'active' : 'inactive'}`}>
                              {user.isActive ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          <td className="users-text-right">
                            {user.isRoot || isSelf ? (
                              <span className="users-self-note">
                                {isSelf ? '(Akun Anda)' : '(Terkunci)'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPendingRevoke({ type: 'user', id: user.id, name: user.email })}
                                className="users-btn-danger"
                              >
                                Cabut Akses
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      </div>

      {pendingRevoke && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !revoking) {
              setPendingRevoke(null)
            }
          }}
        >
          <div
            className="admin-modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="revoke-access-modal-title"
          >
            <div className="admin-modal-head">
              <h3 id="revoke-access-modal-title">
                {pendingRevoke.type === 'invitation' ? 'Batalkan Undangan?' : 'Cabut Akses Pengguna?'}
              </h3>
              <p>
                {pendingRevoke.type === 'invitation' ? (
                  <>
                    Apakah Anda yakin ingin membatalkan tautan undangan untuk <strong>{pendingRevoke.name}</strong>? Tautan tersebut tidak akan dapat digunakan lagi.
                  </>
                ) : (
                  <>
                    Pengguna <strong>{pendingRevoke.name}</strong> tidak akan dapat lagi masuk ke panel admin formulir.
                  </>
                )}
              </p>
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-link-btn"
                onClick={() => setPendingRevoke(null)}
                disabled={revoking}
              >
                Batal
              </button>
              <button
                type="button"
                className="users-btn-danger-solid"
                onClick={executeRevoke}
                disabled={revoking}
              >
                {revoking ? 'Memproses...' : pendingRevoke.type === 'invitation' ? 'Ya, Batalkan' : 'Ya, Cabut Akses'}
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="forms-mobile-nav" aria-label="Navigasi bawah mobile">
        <Link href="/admin" className="forms-mobile-nav-link">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 5h16" />
            <path d="M4 12h16" />
            <path d="M4 19h16" />
          </svg>
          <span>Kehadiran</span>
        </Link>
        <Link href="/admin/forms" className="forms-mobile-nav-link">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
          </svg>
          <span>Formulir</span>
        </Link>
        <Link href="/admin/users" className="forms-mobile-nav-link active" aria-current="page">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span>Tim</span>
        </Link>
      </nav>
    </div>
  )
}

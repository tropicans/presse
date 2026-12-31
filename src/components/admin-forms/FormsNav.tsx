'use client'

import Link from 'next/link'

interface FormsSidebarProps {
  isSuperAdmin: boolean
  onSignOut: () => void
}

export function FormsSidebar({ isSuperAdmin, onSignOut }: FormsSidebarProps) {
  return (
    <aside className="forms-dashboard-sidebar" aria-label="Sidebar dashboard">
      <div className="forms-dashboard-sidebar-head">
        <h2>Formulir</h2>
        <p>Navigasi halaman</p>
      </div>

      <nav className="forms-dashboard-sidebar-nav" aria-label="Navigasi dashboard">
        <Link href="/admin/forms" className="active" aria-current="page">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
          </svg>
          <span>Formulir</span>
        </Link>
        <Link href="/admin/forms#forms-dashboard-table" className="sidebar-sub-nav">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
            <polyline points="10 9 9 9 8 9" />
          </svg>
          <span>Daftar Form</span>
        </Link>
        <Link href="/admin/forms#forms-dashboard-insights" className="sidebar-sub-nav">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
            <polyline points="16 7 22 7 22 13" />
          </svg>
          <span>Insight</span>
        </Link>
        <Link href="/admin">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 5h16" />
            <path d="M4 12h16" />
            <path d="M4 19h16" />
          </svg>
          <span>Kehadiran</span>
        </Link>
        {isSuperAdmin && (
          <Link href="/admin/users">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <span>Pengguna / Tim</span>
          </Link>
        )}
      </nav>

      <div className="forms-dashboard-sidebar-foot">
        <button type="button" className="forms-dashboard-secondary-button" onClick={onSignOut}>
          Keluar
        </button>
      </div>
    </aside>
  )
}

export function FormsMobileNav({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  return (
    <nav className="forms-mobile-nav" aria-label="Navigasi bawah mobile">
      <Link href="/admin" className="forms-mobile-nav-link">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 5h16" />
          <path d="M4 12h16" />
          <path d="M4 19h16" />
        </svg>
        <span>Kehadiran</span>
      </Link>
      <Link href="/admin/forms" className="forms-mobile-nav-link active" aria-current="page">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
        <span>Formulir</span>
      </Link>
      {isSuperAdmin && (
        <Link href="/admin/users" className="forms-mobile-nav-link">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span>Tim</span>
        </Link>
      )}
    </nav>
  )
}

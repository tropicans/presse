import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (relPath: string) =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8')

describe('Milestone v2.5 — UX Audit Reproducing Tests (RED before fixes)', () => {
  it('UX-FIX-02: removes stale navy/cyan dark theme-toggle override and 40px mobile override', () => {
    const css = read('src/app/globals.css')

    // Stale slate-blue override must be gone
    expect(css).not.toContain('rgba(11, 23, 34, 0.94)')
    expect(css).not.toContain('rgba(142, 197, 232, 0.22)')
    expect(css).not.toContain('#EDF6FC')

    // Trailing @media (max-width: 640px) must not shrink .theme-toggle back below 44px
    expect(css).not.toMatch(/\.theme-toggle\s*\{[^}]*min-height:\s*40px/)
    // Mobile toggle clears bottom nav only when .forms-mobile-nav exists
    expect(css).toMatch(/body:has\(\.forms-mobile-nav\)\s+\.theme-toggle/)
  })

  it('UX-FIX-03: renders high-contrast checkmark and form title on /success', () => {
    const css = read('src/app/globals.css')
    const successSrc = read('src/app/success/page.tsx')

    // .success-icon svg must use currentColor so it never renders white stroke on light gray fill
    expect(css).toMatch(/\.public-ledger-success-card\s+\.success-icon\s+svg\s*\{[^}]*stroke:\s*currentColor/)
    // High-contrast light/dark icon surface
    expect(css).toMatch(/\.public-ledger-success-card\s+\.success-icon\s*\{[^}]*background:\s*#09090b/)
    expect(css).toMatch(/html\[data-theme=['"]dark['"]\]\s+\.public-ledger-success-card\s+\.success-icon\s*\{[^}]*background:\s*#fafafa/)
    // Confirmation page displays form title when form is resolved
    expect(successSrc).toContain('form?.title')
    expect(successSrc).toContain('ID Referensi')
  })

  it('UX-FIX-04: moves missing-form recovery CTA out of dark header slab with clear destination copy', () => {
    const publicPage = read('src/components/PublicFormPage.tsx')
    const headerBlockMatch = publicPage.match(/<div className="form-header[\s\S]*?<\/div>/)
    expect(headerBlockMatch).not.toBeNull()
    expect(headerBlockMatch![0]).not.toContain('public-ledger-retry-btn')
    expect(publicPage).toContain('Buka Daftar Hadir')
    expect(publicPage).toContain('public-ledger-body')
  })

  it('UX-FIX-05: fixes /admin/login hydration #418, removes ADMIN_EMAILS leak, stops silent OAuth auto-redirect', () => {
    const loginSrc = read('src/app/admin/login/page.tsx')

    expect(loginSrc).not.toContain('window.location.search')
    expect(loginSrc).toContain('useSearchParams')
    expect(loginSrc).toContain('Suspense')
    expect(loginSrc).not.toContain('ADMIN_EMAILS')
    // Do not auto-redirect silently on mount before user sees login explanation
    expect(loginSrc).not.toContain('attemptedAutoSignInRef')
    expect(loginSrc).toContain('text-wrap')
  })

  it('UX-FIX-06: differentiates missing/invalid invite token from expired 48h invite in AdminInviteClaim', () => {
    const inviteSrc = read('src/components/AdminInviteClaim.tsx')

    // Expiry heading must be gated by inviteInfo.isExpired instead of unconditionally hardcoded
    expect(inviteSrc).toMatch(/inviteInfo\.isExpired\s*\?[\s\S]*?Masa Berlaku Habis/)
    expect(inviteSrc).toContain('Tautan Tidak Valid')
  })

  it('UX-FIX-07: fixes HiDPI typed-signature scaling and adds empty hint in SignaturePad', () => {
    const sigSrc = read('src/components/SignaturePad.tsx')

    // applyTypedSignature must draw using CSS dimensions (not physical canvas.width/canvas.height after ctx.scale)
    const applyFn = sigSrc.match(/const applyTypedSignature[\s\S]*?setTextError\(null\)/)
    expect(applyFn).not.toBeNull()
    expect(applyFn![0]).not.toContain('canvas.width / 2')
    expect(applyFn![0]).not.toContain('canvas.height / 2')
    expect(applyFn![0]).not.toContain('fillRect(0, 0, canvas.width, canvas.height)')
    expect(sigSrc).toContain('Gambar tanda tangan di sini')
  })

  it('UX-FIX-08: uses circular radio indicators and keeps selected radio label high contrast', () => {
    const css = read('src/app/globals.css')

    // Radio indicators must be circular (9999px), never 0px checkbox squares
    expect(css).toMatch(/\.radio-custom\s*\{[^}]*border-radius:\s*9999px/)
    expect(css).toMatch(/\.radio-input:checked\s*\+\s*\.radio-custom::after\s*\{[^}]*border-radius:\s*9999px/)
    // Selected label on public ledger must stay crisp --public-text (not dimmed --ledger-secondary)
    expect(css).not.toMatch(/\.public-ledger-page\s+\.radio-input:checked\s*~\s*\.radio-text\s*\{[^}]*color:\s*var\(--ledger-secondary\)/)
    expect(css).toMatch(/\.public-ledger-page\s+\.radio-input:checked\s*~\s*\.radio-text\s*\{[^}]*color:\s*var\(--public-text\)/)
  })

  it('UX-FIX-09: clears step alert banner immediately when current step field errors resolve', () => {
    const afSrc = read('src/components/AttendanceForm.tsx')

    expect(afSrc).toContain('clearFieldError')
    // Must clear top-level error banner when no field error remains on active step
    expect(afSrc).toMatch(/setError\(null\)/)
    expect(afSrc).toMatch(/clearFieldError\(name\)/)
  })

  it('UX-FIX-10: focuses radio fieldset group on validation error instead of highlighting one unselected option', () => {
    const afSrc = `${read('src/components/AttendanceForm.tsx')}\n${read('src/components/attendance-form/ChoiceField.tsx')}`

    expect(afSrc).toContain('id={`${field.name}-group`}')
    expect(afSrc).toContain('tabIndex={-1}')
    expect(afSrc).toMatch(/getElementById\(`\$\{fieldName\}-group`\)/)
  })

  it('UX-FIX-11: avoids misleading 01/02 -> 01/03 jump before branching and adds participant hints + time cue', () => {
    const afSrc = read('src/components/AttendanceForm.tsx')

    expect(afSrc).toContain('hasUnresolvedBranch')
    expect(afSrc).toContain('Langkah berikutnya menyesuaikan pilihan Anda')
    expect(afSrc).toContain('Perkiraan ±1 menit')
  })

  it('UX-FIX-12: removes leftover 0 1px 3px card shadows, unifies editorial radii, brightens crest, adds monochrome FormLogo prop', () => {
    const css = read('src/app/globals.css')
    const logoSrc = read('src/components/FormLogo.tsx')
    const shellSrc = read('src/components/PublicFormShell.tsx')

    expect(css).not.toMatch(/box-shadow:\s*0\s+1px\s+3px\s+rgba\(0,\s*0,\s*0,\s*0\.1\)/)
    expect(css).not.toMatch(/box-shadow:\s*0\s+1px\s+3px\s+rgba\(0,\s*0,\s*0,\s*0\.08\)/)
    expect(css).not.toMatch(/\.public-ledger-page\s+\.submit-btn[\s\S]*?border-radius:\s*12px\s*!important/)
    expect(css).toMatch(/\.public-ledger-logo\s*\{[^}]*filter:\s*brightness/)
    expect(logoSrc).toContain('monochrome?: boolean')
    expect(shellSrc).toContain('monochrome')
  })

  it('UX-FIX-13: replaces native window.confirm in AdminFormEditor with styled dialog modal', () => {
    const editorSrc = read('src/components/AdminFormEditor.tsx')

    expect(editorSrc).not.toContain('window.confirm(')
    expect(editorSrc).toContain('pendingNavigationHref')
    expect(editorSrc).toContain('role="dialog"')
  })

  it('UX-FIX-14: cleans AdminTable console.error, removes inline styles in analytics/preview, adds analytics mobile nav & aria-pressed', () => {
    const tableSrc = read('src/components/AdminTable.tsx')
    const analyticsSrc = read('src/components/FormAnalyticsView.tsx')
    const previewPageSrc = read('src/components/AdminFormPreviewPage.tsx')

    expect(tableSrc).not.toContain("console.error('Error fetching attendance:'")
    expect(analyticsSrc).toContain('forms-mobile-nav')
    expect(analyticsSrc).not.toContain("style={{ height: '36px'")
    expect(analyticsSrc).not.toContain("style={{ height: '120px'")
    expect(analyticsSrc).not.toContain("style={{ marginTop: '16px'")
    expect(previewPageSrc).toContain('aria-pressed=')
    expect(previewPageSrc).not.toContain("style={{ display: 'flex', alignItems: 'center'")
  })
})

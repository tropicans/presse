import fs from 'fs'
import path from 'path'
import { describe, it, expect } from 'vitest'

describe('CSS layout constraints', () => {
  it('form-card should not clip its children (overflow should be visible) to prevent dropdown clipping', () => {
    const cssPath = path.resolve(process.cwd(), 'src/app/globals.css')
    const cssContent = fs.readFileSync(cssPath, 'utf8')

    // Find the definition of .form-card in css
    // Check if it contains overflow: hidden
    const formCardMatch = cssContent.match(/\.form-card\s*\{[^}]*\}/)
    expect(formCardMatch).not.toBeNull()

    const formCardBody = formCardMatch![0]
    expect(formCardBody).not.toContain('overflow: hidden')
  })

  it('defines hybrid typography and spacing design tokens in :root', () => {
    const cssPath = path.resolve(process.cwd(), 'src/app/globals.css')
    const cssContent = fs.readFileSync(cssPath, 'utf8')

    expect(cssContent).toContain('--primary-900: #000000')
    expect(cssContent).toContain("--font-family: var(--font-inter, 'Inter')")
    expect(cssContent).toContain("--font-family-display: var(--font-playfair-display, 'Playfair Display')")
    expect(cssContent).toContain("--font-family-mono: var(--font-jetbrains-mono, 'JetBrains Mono')")
    expect(cssContent).not.toContain("@import url('https://fonts.googleapis.com")
    expect(cssContent).toContain('--radius-sm: 4px')
    expect(cssContent).toContain('--radius-md: 6px')
    expect(cssContent).toContain('--radius-lg: 8px')
    expect(cssContent).toContain('--radius-pill: 9999px')
    expect(cssContent).toContain('--space-1: 4px')
    expect(cssContent).toContain('--space-2: 8px')
    expect(cssContent).toContain('--space-4: 16px')
    expect(cssContent).toContain('--space-6: 24px')
    expect(cssContent).toContain('--space-8: 32px')
    expect(cssContent).toContain('--control-height-sm: 32px')
    expect(cssContent).toContain('--control-height-md: 36px')
    expect(cssContent).toContain('--sidebar-width: 230px')
    expect(cssContent).toContain('--header-height: 56px')
  })

  it('guarantees zero residual teal or cyan color remnants in globals.css', () => {
    const cssPath = path.resolve(process.cwd(), 'src/app/globals.css')
    const cssContent = fs.readFileSync(cssPath, 'utf8')

    expect(cssContent).not.toContain('#00796b')
    expect(cssContent).not.toContain('#80cbc4')
    expect(cssContent).not.toContain('rgba(0, 121, 107')
  })

  it('verifies public form and success screen editorial styles', () => {
    const cssPath = path.resolve(process.cwd(), 'src/app/globals.css')
    const cssContent = fs.readFileSync(cssPath, 'utf8')

    expect(cssContent).toContain('.form-card {')
    expect(cssContent).toContain('border: 2px solid var(--primary-900)')
    expect(cssContent).toContain('.radio-label:has(.radio-input:checked)')
    expect(cssContent).toContain('.submit-btn {')
    expect(cssContent).toContain('.success-card {')
    expect(cssContent).toContain('.success-title {')
    expect(cssContent).toContain('border-bottom: 4px solid var(--primary-900)')
  })

  it('verifies admin suite and form builder editorial minimalist styles (EDIT-08)', () => {
    const cssPath = path.resolve(process.cwd(), 'src/app/globals.css')
    const cssContent = fs.readFileSync(cssPath, 'utf8')

    // Admin table header and monospace count badge
    expect(cssContent).toContain('.admin-count-badge {')
    expect(cssContent).toContain('.forms-dashboard-table thead th {')
    expect(cssContent).toContain('.editorial-form-editor-panel {')
    expect(cssContent).toContain('.admin-step-tab {')
    expect(cssContent).toContain('.submissions-dashboard-card {')
    expect(cssContent).toContain('.submissions-dashboard-participant-chip {')
  })

  it('verifies dual-theme parity and dark mode contrast tokens (EDIT-09)', () => {
    const cssPath = path.resolve(process.cwd(), 'src/app/globals.css')
    const cssContent = fs.readFileSync(cssPath, 'utf8')

    // Dark mode tonal surface root overrides
    expect(cssContent).toContain("html[data-theme='dark'] {")
    expect(cssContent).toContain('--ledger-bg: #0b0d0e')
    expect(cssContent).toContain('--ledger-ink: #f4f4f6')
    expect(cssContent).toContain('--bg-app: #0b0d0e')
    expect(cssContent).toContain('--bg-surface: #13161a')
    expect(cssContent).toContain('--text-primary: #f4f4f6')
    expect(cssContent).toContain('--border-default: #272c35')

    // Dark mode body texture
    expect(cssContent).toContain("html[data-theme='dark'] body {")
    expect(cssContent).toContain('background-color: #0b0d0e')
  })

  it('verifies analytics dashboard design system classes (ANLY-01 to ANLY-04)', () => {
    const cssPath = path.resolve(process.cwd(), 'src/app/globals.css')
    const cssContent = fs.readFileSync(cssPath, 'utf8')

    expect(cssContent).toContain('.analytics-shell {')
    expect(cssContent).toContain('.analytics-metric-card {')
    expect(cssContent).toContain('.analytics-chart-panel {')
    expect(cssContent).toContain('.analytics-question-card {')
    expect(cssContent).toContain('.analytics-option-meter {')
  })

  it('verifies standalone form preview and device stage dark mode parity', () => {
    const cssPath = path.resolve(process.cwd(), 'src/app/globals.css')
    const cssContent = fs.readFileSync(cssPath, 'utf8')

    expect(cssContent).toContain("html[data-theme='dark'] .editorial-preview-page-topbar {")
    expect(cssContent).toContain('.editorial-preview-device-stage .admin-preview-shell')
    expect(cssContent).toContain('.editorial-preview-device-stage .admin-preview-submit')
    expect(cssContent).toContain("html[data-theme='dark'] .editorial-preview-device-stage .admin-preview-submit")
    expect(cssContent).toContain('.admin-preview-note {')
    expect(cssContent).not.toContain('background: linear-gradient(180deg, #eef2ff')
  })

  it('verifies admin login portal architectural monochrome styling', () => {
    const cssPath = path.resolve(process.cwd(), 'src/app/globals.css')
    const cssContent = fs.readFileSync(cssPath, 'utf8')

    expect(cssContent).toContain('.admin-login-layout {')
    expect(cssContent).toContain('.admin-login-card {')
    expect(cssContent).toContain('.admin-login-google-btn {')
    expect(cssContent).toContain('.admin-login-trust-chips {')
    expect(cssContent).toContain("html[data-theme='dark'] .admin-login-google-btn {")
  })

  it('verifies Form application branding and web app icon assets', () => {
    const publicDir = path.resolve(process.cwd(), 'public')
    const appDir = path.resolve(process.cwd(), 'src/app')

    // Manifest verification
    const manifestPath = path.join(publicDir, 'manifest.json')
    expect(fs.existsSync(manifestPath)).toBe(true)
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    expect(manifest.name).toBe('Form')
    expect(manifest.short_name).toBe('Form')

    // Public icon assets verification
    expect(fs.existsSync(path.join(publicDir, 'icon.png'))).toBe(true)
    expect(fs.statSync(path.join(publicDir, 'icon.png')).size).toBeGreaterThan(1000)
    expect(fs.existsSync(path.join(publicDir, 'icon-192.png'))).toBe(true)
    expect(fs.existsSync(path.join(publicDir, 'icon-512.png'))).toBe(true)
    expect(fs.existsSync(path.join(publicDir, 'apple-touch-icon.png'))).toBe(true)
    expect(fs.existsSync(path.join(publicDir, 'favicon.ico'))).toBe(true)

    // App router icon assets verification
    expect(fs.existsSync(path.join(appDir, 'icon.png'))).toBe(true)
    expect(fs.existsSync(path.join(appDir, 'apple-icon.png'))).toBe(true)
    expect(fs.existsSync(path.join(appDir, 'favicon.ico'))).toBe(true)
    expect(manifest.theme_color).toBe('#000000')
  })

  it('enforces antislop-ui Editorial Monochrome invariants (Milestone v2.4)', () => {
    const cssPath = path.resolve(process.cwd(), 'src/app/globals.css')
    const cssContent = fs.readFileSync(cssPath, 'utf8')
    const analyticsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FormAnalyticsView.tsx'), 'utf8')
    const inviteSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminInviteClaim.tsx'), 'utf8')
    const submissionsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminFormSubmissions.tsx'), 'utf8')
    const previewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminFormPreview.tsx'), 'utf8')

    // Zero endless pulseDirty loop & zero neon cyan bullets
    expect(cssContent).not.toContain('animation: pulseDirty')
    expect(cssContent).not.toContain('#67e8f9')
    // Base cursor: pointer affordance present
    expect(cssContent).toContain('cursor: pointer')
    // No dead /edit route in analytics
    expect(analyticsSrc).not.toContain('/edit`')
    // Valid button class on invite claim page
    expect(inviteSrc).toContain('admin-login-google-btn')
    expect(inviteSrc).not.toContain('admin-login-button')
    // No AI blue-purple gradient or fake macOS dots
    expect(submissionsSrc).not.toContain('#4f46e5')
    expect(submissionsSrc).not.toContain('#7c3aed')
    expect(previewSrc).not.toContain('editorial-preview-windowdots')
    // Missing legacy tokens are now defined
    for (const token of ['--bg-canvas:', '--bg-elevated:', '--ledger-border:', '--ledger-primary-text:', '--ledger-secondary-text:', '--ledger-bg-card:']) {
      expect(cssContent).toContain(token)
    }
    // Root DESIGN.md exists
    expect(fs.existsSync(path.resolve(process.cwd(), 'DESIGN.md'))).toBe(true)
  })
})


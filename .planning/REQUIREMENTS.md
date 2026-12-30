# Requirements — Milestone v2.4: Editorial Monochrome Unification & antislop-ui Remediation

**Goal:** Menyatukan seluruh 12 halaman dan komponen Form ke satu arah **Editorial Minimalist Monochrome** melalui root `DESIGN.md`, sekaligus memperbaiki seluruh temuan audit `antislop-ui` (HIGH, MEDIUM, LOW) di kode sumber tanpa mematahkan test suite maupun fitur existing.

## Active Requirements

### Foundation & Direction
- **MONO-UI-01**: Root `DESIGN.md` menetapkan Editorial Minimalist Monochrome (`ENERGY 1 / RHYTHM 2 / MOTION 1`) beserta alasan satu baris untuk palet, tipografi, garis, radius, bayangan, ikon, dan motion.
- **MONO-UI-02**: Migrasi Google Fonts dari `@import url(...)` render-blocking di `globals.css` ke `next/font/google` di `src/app/layout.tsx`, plus hapus `src/app/page.module.css` mati dan SVG starter Next.js tak terpakai di `public/`.
- **MONO-UI-03**: Perbarui `public/manifest.json` `theme_color` dari `#1877F2` menjadi `#000000`.

### Navigation & Broken Controls
- **MONO-UI-04**: Perbaiki dead 404 link `/admin/forms/[id]/edit` di `FormAnalyticsView.tsx` menjadi `/admin/forms/[id]`, tambahkan tautan langsung ke `/admin/forms/[id]/analytics` di `AdminFormsList.tsx`, dan perbaiki class tombol CTA `/admin/invite` (`admin-login-google-btn`).
- **MONO-UI-05**: Hapus navigasi circular (`/` di `admin/login`, `/admin/login` di footer sidebar `AdminFormsList`/`AdminTable`), sembunyikan link `/admin/users` untuk non-superadmin, tambahkan `.forms-mobile-nav` pada `/admin/users`, dan posisikan `ThemeToggle` di atas `.forms-mobile-nav` pada layar `<= 960px`.
- **MONO-UI-06**: Tambahkan `noopener` pada seluruh link `target="_blank"` (`rel="noopener noreferrer"`).

### Design Tokens, Contrast & CSS Hygiene
- **MONO-UI-07**: Definisikan seluruh CSS custom property yang sebelumnya undefined (`--bg-canvas`, `--bg-elevated`, `--bg-surface-subtle`, `--border-hover`, `--border-line`, `--border-color`, `--ledger-border`, `--ledger-primary`, `--ledger-primary-text`, `--ledger-secondary-text`, `--ledger-bg-card`, `--ledger-danger`, `--danger-color`, `--gray-800`, `--error-50`, `--error-700`) dengan kontras WCAG AA di light & dark mode.
- **MONO-UI-08**: Perbaiki tabrakan `body` background light/dark (L133 vs L553), hapus gradien mati `.public-ledger-header` biru, pangkas `backdrop-filter: blur(...)` agar sesuai batas dosis (modal backdrop saja), hilangkan ambient `box-shadow` berlebih, dan hentikan animasi loop `pulseDirty`.
- **MONO-UI-09**: Tambahkan aturan basis `cursor: pointer` / `cursor: not-allowed`, pastikan seluruh `:focus-visible` memiliki indikator fokus 2px tegas, dan penuhi target sentuh `min-height: 44px` di layar mobile (`<= 640px`).
- **MONO-UI-10**: Perbaiki duplikasi definisi `.admin-skeleton-line` / `.admin-skeleton-badge` dan tingkatkan kontras `--text-muted`, teks status sukses/error/warning, placeholder dark mode, dan footer `success/page.tsx`.

### Component Remediation & Accessibility
- **MONO-UI-11**: Refactor `AdminFormSubmissions.tsx` — hapus gradien AI `#4f46e5 -> #7c3aed`, ikon Sparkles, badge `"Baru"`, warna hardcoded `#fff`/`#fef2f2`/`#991b1b`/teal/sky/purple, pindahkan inline style ke CSS classes, turunkan heading `<h1>` di `MarkdownRenderer` menjadi `<h2>`, tambahkan `role="tablist"`/`role="tab"`/`aria-selected`/`role="tabpanel"`, tampilkan error refetch saat `data` sudah ada, tambahkan `Escape` pada modal, dan bungkus `<main>`.
- **MONO-UI-12**: Refactor `AdminUsersManagement.tsx` — pindahkan inline style ke CSS classes, tambahkan `<label>` terlihat untuk semua input, tambahkan `role="dialog"`/`aria-modal`/`aria-labelledby`/`Escape` pada modal, tambahkan loading skeleton & empty state, hapus fallback URL hardcoded `https://form.ppkasn.id`, dan tambahkan `.forms-mobile-nav`.
- **MONO-UI-13**: Refactor `AdminFormsList.tsx` & `AdminTable.tsx` — tambahkan `catch` pada `loadForms()`, pisahkan error state dari empty state, tambahkan `Escape` pada modal, ganti subtitle `"Seminar Evaluasi CPNS"` dengan label umum, bersihkan panah dekoratif & tambahkan `aria-hidden="true"` pada SVG dekoratif.
- **MONO-UI-14**: Refactor `AdminFormEditor.tsx`, `AdminFormPreviewPage.tsx`, `AdminFormPreview.tsx`, dan `FormAnalyticsView.tsx` — tambahkan `<main>` & `<h1>` di editor, hapus emoji `⚡` & fake macOS traffic-light dots + `↗`, perbaiki state loading/error editor, tambahkan `aria-controls` & arrow-key pada step tabs, dan pindahkan inline style `FormAnalyticsView` ke CSS classes dengan paritas dark mode.
- **MONO-UI-15**: Perbaiki `PublicFormPage.tsx`, `PublicFormShell.tsx`, `src/app/success/page.tsx`, `SearchableSelect.tsx`, dan `ThemeToggle.tsx` — bungkus `<main>`, perbaiki kontras footer `/success`, tambahkan `aria-controls` & `aria-activedescendant` di `SearchableSelect`, serta hindari mismatch state awal `ThemeToggle`.

### Verification
- **MONO-UI-16**: Perbarui test regresi di `src/app/globals.test.ts` (dan tambahkan asersi antislop-ui), lulus `npm test`, `npm run lint`, `npx tsc --noEmit --pretty false`, `npm run build`, serta jalankan Smart Container Rebuild Protocol bila Docker aktif.

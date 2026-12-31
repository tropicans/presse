# isian - Form Builder & Administration

## What This Is
Platform pengelolaan formulir publik, kiriman (submissions), dan dashboard admin untuk kebutuhan survei, webinar, kuis, dan kehadiran instansi/pemerintah.

## Core Value
Memungkinkan pembuatan dan pengisian formulir publik secara dinamis, andal, cepat, dan aman dengan dukungan visual yang premium.

## Current State
Milestone **v2.9 Form Builder P1 — Templates & 3-Tab Editor** in progress (Phases 79-82).
Milestone **v2.8 Form Builder P0 UX Quick Wins** shipped (2026-12-31, commit `35db6d4`).
Milestone **v2.7 Deep Security Debt Remediation** shipped (2026-12-30, commit `11802ba`, rate-limit/k6 `4c8824d`, quick ops/CSP/Redis/forms split `9cabcc9`..`42c8402`).
Milestone **v2.6 Comprehensive Security Hardening** shipped (2026-12-30, commit `5fd5c13`, ops cleanup `21e8d5a`).
Milestone **v2.5 UX Audit Remediation & Interaction Polish** shipped (2026-12-30, commit `d0cc229`).
Milestone **v2.4 Editorial Monochrome Unification & antislop-ui Remediation** shipped (2026-12-30, commit `7a2b809`).
Milestone **v2.3 File Upload & MinIO Object Storage** shipped (2026-11-16).
Phases 1-74 completed across milestones v1.1 - v2.7.

## Next Milestone Goals
Complete Milestone v2.9 (P1 UX improvements): Template Picker in `"Buat form baru"` (`AdminFormsList.tsx` + `POST /api/admin/forms` + `src/lib/form-templates.ts`), 3-tab simplified editor (`Pertanyaan` | `Langkah & Alur` | `Pengaturan & Bagikan`), explicit topbar `Publikasikan` button, `Ctrl+S` save shortcut, `Enter`-to-add-option shortcut, and inline per-card validation errors with auto-scroll/focus.

<details>
<summary>Archived Milestone v2.3: File Upload & MinIO Object Storage (Shipped: 2026-11-16)</summary>

**Goal:** Memungkinkan peserta form publik dan admin mengunggah file (gambar/PDF, maks 10 MB) yang tersimpan di object storage S3-compatible (MinIO self-hosted di compose yang sama), dengan antrian lokal + sinkronisasi otomatis ketika storage gagal, dan akses file private melalui aplikasi.

- **Foundation & Storage Core:** FieldType `FILE` pada PostgreSQL enum & TypeScript unions, migrasi tabel `submission_files` & `file_upload_jobs`, klien storage S3 MinIO terisolasi, env configuration & non-fatal degraded probe.
- **Form Builder & Renderers:** Konfigurasi field File Upload di `AdminFormEditor` (label, wajib, batas 10MB, format preset, max files) serta dropzone monokrom di form publik (`AttendanceForm.tsx`) dan live preview.
- **Public Upload Flow & Offline Spool:** Drag-and-drop uploader interaktif dengan progres, validasi magic-byte (`file-type`), lossless EXIF/GPS stripping, rate limiting, dan absorpsi ke spool PostgreSQL `bytea` (HTTP 200) bila MinIO downtime.
- **Sync Worker Engine & GC:** Asynchronous processing via `scripts/submission-worker.mjs` menggunakan `FOR UPDATE SKIP LOCKED`, deterministic object keys, idempotent PUTs, exponential backoff (hingga 5 attempts), auto-nulling `bytea` payload upon `SYNCED`, dan orphan TTL cleaner (24h).
- **Private File Serving & Admin Surfaces:** Rute `GET /api/files/[id]` terproteksi sesi admin dengan dual-source streaming (MinIO vs spool) dan RFC 5987 `Content-Disposition`; panel lampiran submissions admin dengan sync/origin badges dan unggah berkas susulan tanpa merusak jawaban peserta.
- **Export & Deletion Lifecycle:** Ekspor Excel (.xlsx) dengan tautan aplikasi internal dan mitigasi formula injection (`=`, `+`, `-`, `@`); cascading deletion saat submission/form dihapus (MinIO objects, jobs, dan database records).
- **Hardening & QA:** Batas body size 12MB di route handlers dan Nginx (mencegah OOM), 246 unit tests passing across 28 test suites, clean lint/typecheck, dan production Docker containers verified healthy.

</details>

<details>
<summary>Archived Milestone v2.2: Agreement & Terms Checkbox Field Support (Shipped: 2026-10-01)</summary>

**Goal:** Menambahkan tipe field khusus Checkbox Persetujuan (Agreement / Terms & Conditions) end-to-end mulai dari skema database, form editor builder, public form & live preview renderer, validasi wajib centang, hingga ekspor & analitik respon.

- **Database & Domain Core:** Menambahkan nilai `'CHECKBOX'` pada enum PostgreSQL `FieldType` dan `FormFieldType`, validasi server-side wajib centang (`required`) mengembalikan HTTP 400.
- **Admin Form Editor:** Menambahkan pilihan tipe field `Persetujuan (Checkbox)` di `AdminFormEditor`, konfigurasi textarea disclaimer (`placeholder`), toggle persetujuan wajib diisi, dan visual compact card summary.
- **Public Form & Live Preview:** Merender elemen checkbox persetujuan interaktif dengan estetika monokrom arsitektural di `AttendanceForm` dan `AdminFormPreview`, SVG checkmark kustom, keyboard navigation, dan auto-clear error seketika saat diklik.
- **Submissions, Export & Analytics:** Format tampilan jawaban persetujuan dengan badge ergonomis `✓ Disetujui`, ekspor `.xlsx` sebagai `'Disetujui'`, dan distribusi persetujuan terkelompok rapi pada analitik.
- **Multi-tier QA:** 115 unit tests passing, zero TypeScript/ESLint errors, Next.js standalone production build sukses, dan Docker containers (`app` & `worker`) sehat di port 3456 (`/api/health` ok).

</details>

<details>
<summary>Archived Milestone v2.1: Admin Invitation System & Google OAuth Access Delegation (Shipped: 2026-09-28)</summary>

**Goal:** Memungkinkan pendelegasian akses administratif melalui tautan undangan aman (tokenized link, TTL 48 jam) dengan tetap mempertahankan login Google OAuth tanpa penyimpanan password lokal (zero password):
- **Database Schema & Domain Engine:** Tabel `admin_users` dan `admin_invitations` via migrasi Prisma; generator token kriptografis 64-hex dengan TTL 48 jam; transaksi atomik penerimaan dan proteksi pencabutan root superadmin (`ADMIN_EMAILS`).
- **NextAuth Integration & Admin APIs:** Pengecekan dinamis akses admin di callback NextAuth; auto-claim undangan aktif saat Google Sign-In; API routes terproteksi role SUPERADMIN (`GET /api/admin/users`, `POST /invite`, `POST /revoke`) dan API verifikasi publik.
- **Admin Team UI & Public Claim Experience:** Dashboard manajemen tim `/admin/users` dengan kartu metrik KPI, form invite dengan salin tautan 1-klik, tabel admin aktif/undangan tertunda, dan dialog konfirmasi; halaman klaim `/admin/invite` berpenghitung mundur masa berlaku token.
- **Multi-Tier Quality Assurance:** 95 unit tests passing, zero ESLint/TypeScript errors, build Next.js 16 standalone sukses, dan rebuild Docker containers (`isian-app`, `isian-worker`) sehat dan aktif di port 3456.

</details>

<details>
<summary>Archived Milestone v2.0: UI/UX Density & Information Hierarchy Refactor (Shipped: 2026-09-27)</summary>

**Goal:** Refaktor menyeluruh terhadap densitas, skala tipografi, dan hierarki visual di seluruh antarmuka Form (ISIAN) untuk menghilangkan elemen yang terlalu besar dan boros ruang vertikal, dengan tetap mempertahankan karakter editorial monokrom:
- **Design Tokens Refactor:** Mengintegrasikan Inter untuk kontrol UI, tabel, input, dan body copy; menyelaraskan Playfair Display khusus judul display; menghapus `border-radius: 0px !important` dan menggantinya dengan radius arsitektural halus (4px, 6px, 8px).
- **Control & Spacing Standardization:** Menstandarkan tinggi kontrol (32px, 36px, 40px) dan skala spasi 4/8/12/16/20/24/32/40/48px.
- **Admin Dashboard & Form Editor Density Overhaul:** Memadatkan kartu metrik KPI, merampingkan tabel formulir, menyederhanakan kartu pertanyaan builder menjadi ringkasan satu baris yang collapsible.
- **Multi-Tier Quality Assurance:** 68 unit tests passing, zero TypeScript/ESLint error, build standalone berhasil, dan Docker containers sehat.

</details>

<details>
<summary>Archived Milestone v1.9: Interactive Analytics & Submission Data Visualization (Shipped: 2026-09-27)</summary>

**Goal:** Membangun antarmuka analitik interaktif yang menyajikan ringkasan KPI data respon formulir/kuis, visualisasi tren harian menggunakan grafik arsitektural, diagram distribusi jawaban per pertanyaan (pilihan, Likert, kuis), serta filter lanjutan dalam estetika Editorial Minimalist Monochrome:
- **Editorial Analytics Dashboard (`/admin/forms/[id]/analytics`):** Header Playfair Display, kartu ringkasan KPI (Total Respon, Skor Kuis, Kelulusan, Respon Terakhir), bar chart harian arsitektural, dan distribusi pilihan jawaban per pertanyaan dengan horizontal meter bars monokrom.
- **Dynamic Aggregation API (`GET /api/admin/forms/[id]/analytics`):** Aggregation service di `src/lib/forms.ts` (`getFormAnalytics`) dan route handler terproteksi sesi admin yang menangani kalkulasi server-side langsung di PostgreSQL.
- **Advanced Interactive Filtering:** Filter rentang waktu (7d, 30d, month, all), filter tipe partisipan (all, internal, external), dan pencarian teks reaktif dengan debounced input.
- **Multi-Tier Quality Assurance:** 69 tests passing di Vitest, clean ESLint, zero TypeScript errors, clean Next.js 16 standalone build, dan Docker containers (`isian-app`, `isian-worker`, `isian-postgres`) sehat dan aktif di port 3456.

</details>

<details>
<summary>Archived Milestone v1.8: Editorial Minimalist Monochrome Transformation (Shipped: 2026-09-27)</summary>

**Goal:** Transformasi visual radikal ke gaya **Minimalist Monochrome (Editorial Luxury & Architectural Precision)**:
- **Serif Typography as Hero:** Mengadopsi `Playfair Display` (Headlines/Display), `Source Serif 4` (Body/Questions), dan `JetBrains Mono` (Metadata/Labels/Code) dengan skala editorial dramatis.
- **Pure Black & White Palette:** Menghilangkan palet abu-abu lunak; menerapkan kontras murni `#000000` dan `#FFFFFF`, dengan abu-abu gelap `#525252` hanya untuk teks sekunder dan `#E5E5E5` untuk divider hairline.
- **Strict Zero Border-Radius (0px Everywhere):** Seluruh sudut kartu, tombol, pill, modal, input, dan badge menggunakan sudut siku 90 derajat tajam tanpa radius (`*, *::before, *::after { border-radius: 0px !important; }`).
- **Zero Drop Shadows & Line-Based Architecture:** Menghilangkan seluruh ambient shadows, membangun kedalaman melalui variasi ketebalan garis (1px, 2px, 4px, 8px) dan inversi warna (black/white swap).
- **Subtle Layered Textures:** Menerapkan repeating line grid texture (32px) pada body canvas untuk memberikan sensasi cetak majalah editorial/katalog museum.
- **Instant Binary Interactions:** Transisi biner instan (<100ms) dengan efek inversi hover pada tombol, kartu, dan item formulir.
- **Light & Dark Mode Parity:** Menjaga sinkronisasi penuh pada Mode Terang (kanvas #FFFFFF) dan Mode Gelap (kanvas #000000 dengan garis dan teks #FFFFFF).
- **Public & Admin Overhaul:** Perombakan menyeluruh pada `/f/[slug]`, `AttendanceForm.tsx`, `/success`, `/admin/forms`, editor form builder, dan dasbor submissions.
- **Quality Verification:** 61 tests passing di Vitest, clean ESLint, zero TypeScript errors, clean Next.js 16 standalone build, dan Docker stack sehat.

</details>

<details>
<summary>Archived Milestone v1.7: Monochrome Design System Overhaul (Shipped: 2026-09-27)</summary>

**Goal:** Transformasi total sistem desain visual aplikasi isian dari palet teal/deep blue ke gaya **Monochrome Minimalist & High-Contrast (Swiss / Tech Luxury Style)** yang bersih, presisi, dan konsisten pada seluruh antarmuka publik dan dashboard admin di kedua mode (Light & Dark).

**Delivered features:**
- **Global Design Tokens & Palette Refactor:** Skala warna monokromatis terstandarisasi (Obsidian, Deep Charcoal, Zinc/Grayscale, Stark White) di `src/app/globals.css` dan `new_design/dashboard/DESIGN.md`.
- **Light & Dark Theme Harmonization:** Kontras tinggi teruji, radial ambient sheen lembut, dan transisi mulus pada kedua tema.
- **Precision Hairline Borders & Restrained Elevation:** Border presisi 1px (`rgba(0,0,0,0.08)` / `rgba(255,255,255,0.08)`) dan ambient shadows halus.
- **Monochrome Public Form Interface:** Pembaruan menyeluruh `AttendanceForm.tsx`, kartu form, multi-step stepper, tombol navigasi, pill inputs, dan checkbox.
- **High-Contrast Digital Signature & Likert:** Tinta tanda tangan kontras pekat dan kisi Likert yang tajam.
- **Monochrome Feedback & Confirmation UX:** Halaman `/success` dan indikator status pengiriman dengan badge monokrom presisi.
- **Admin Dashboard & Form Builder Overhaul:** Pembaruan `/admin/login`, `/admin/forms`, `/admin/forms/[id]/edit`, tab langkah, kartu accordion, peta outline, floating toolbar, dan submissions table.
- **Quality Assurance & Container Health:** 56 tests passing, clean ESLint, zero TypeScript errors, successful standalone production build, dan Docker Compose stack sehat.

</details>
<summary>Archived Milestone v1.6: Form Input Validation & Submission Integrity (Shipped: 2026-09-27)</summary>

**Goal:** Mengaudit, memperketat, dan menyelaraskan seluruh validasi isian form (Nama Lengkap, NIP/NRP, Nomor WhatsApp/Telepon, Email, Teks Bebas, Pilihan, dan Tanda Tangan) pada form publik dan endpoint pengiriman server-side dengan feedback pengguna yang ramah dan konsisten.

**Delivered features:**
- **Zero-Dependency Validation Module:** `src/lib/form-validation.ts` memisahkan fungsi validasi murni dari driver database agar aman dipakai di client-side.
- **Format Validators & Normalizers:** Validasi NIP (18 digit) dan NRP (5-8 digit), Email RFC, Phone/WhatsApp (+62 normalization, 10-15 digit), Nama Lengkap (min 2 karakter, sanitasi XSS), Tanda Tangan (valid PNG data URL).
- **Hybrid Error Clearance UX:** Error muncul saat tombol lanjut/kirim ditekan, dan otomatis terhapus saat user mulai mengetik ulang.
- **Accessibility & Focus Ergonomics:** Auto-scroll halus dan auto-focus ke elemen input pertama yang bermasalah.
- **Mobile Input Optimization:** Bantuan teks format hint dan konfigurasi `inputMode` (`numeric`, `email`, `tel`).
- **Server-Side Enforcement:** Pipeline `validateFormSubmission` menyimpan data tersanitasi dan menolak payload bypass.
- **Automated Test Coverage:** 55 unit & integration tests di `src/lib/forms.test.ts` dengan 100% pass rate.

</details>

<details>
<summary>Archived Milestone v1.5: Admin Form Builder UX & Scalability Enhancement</summary>

**Goal:** Memodernisasi UI & UX Admin Form Editor agar pengelolaan formulir dengan puluhan field menjadi ringkas, terstruktur per langkah, cepat dinavigasi, dan nyaman disunting tanpa scroll vertikal tanpa akhir.

**Delivered features:**
- **Step Tabs Navigation:** Pengelompokan dan penyaringan field berdasarkan langkah aktif (Step Tabs) dengan opsi "Semua Langkah".
- **Collapsible Field Cards & Compact View:** Kartu field dapat dilipat/dibuka secara individual maupun massal (Expand All / Collapse All) dengan ringkasan header (tipe, status wajib, opsi).
- **Field Outline & Quick Jump Panel:** Panel samping navigasi hierarki untuk melompat langsung ke pertanyaan dan melakukan reorder cepat.
- **Fast Field Manipulation:** Aksi duplikasi field, penambahan field langsung ke langkah yang sedang aktif, dan pemindahan antar langkah.
- **Workspace Layout Polish:** Sticky action bar, visual density seimbang, status auto-save jelas, dan pengurangan visual clutter pada form panjang.

</details>

## Requirements

### Validated
- ✓ **MONO-01** - **MONO-09**: Monochrome Design System Overhaul (v1.7 - Standardized monochrome palette, Light/Dark harmonization, hairline borders, public form UI, signature/Likert contrast, success/error UX, admin dashboard & form editor overhaul, submissions alignment, comprehensive testing & Docker container validation)
- ✓ **VALID-01** - **VALID-11**: Form Input Validation & Submission Integrity (v1.6 - Pure format validators, hybrid auto-clear error UX, auto-scroll focus, hints, inputModes, server validation pipeline, 55 automated tests)
- ✓ Pembuatan dan pengeditan form dasar (teks, area teks, radio, dropdown, tanda tangan)
- ✓ Alur validasi server-side dan client-side dasar
- ✓ Pratinjau draf form admin
- ✓ Ekspor kiriman data ke Excel (XLSX) dengan pembagian file per 500 baris
- ✓ **LIKERT-01**: Dukungan custom jumlah opsi/tingkat pada field Likert di editor admin form
- ✓ **LIKERT-02**: Penyesuaian tata letak grid dan teks bantuan skala Likert di form publik secara dinamis
- ✓ **LIKERT-03**: Penyelarasan meta label ekstrem/tengah skala Likert untuk jumlah opsi ganjil (neutral) dan genap (non-neutral)
- ✓ **AUDIT-01** - **AUDIT-06**: Audit Frontend Admin (v1.1)
- ✓ **UX-AUDIT-01** - **UX-AUDIT-09**: UX Audit & Perbaikan Phase 1-3 (v1.2 - Auto-save, Bulk actions Kehadiran & Submissions, Toggle Preview responsif mobile, Visual disabled button safety)
- ✓ **LLM-ANALYSIS-01** - **LLM-ANALYSIS-04**: OpenAI-compatible LLM connectivity configuration, Prisma schema updates, and endpoint handlers for ai-analysis (Validated in Phase 10)
- ✓ **LLM-ANALYSIS-05**: Tabbed UI panel, custom Markdown renderer, manual regenerate triggers, and sample metadata display (Validated in Phase 11)
- ✓ **TABLE-01**: Sticky column headers with light/dark adaptive solid background on `/admin/forms/[id]/submissions` (Validated in Phase 12)
- ✓ **LOAD-01**: Skeleton shimmer loading animation on `/admin/forms` (Validated in Phase 12)
- ✓ **LOAD-02**: Skeleton shimmer loading animation on `/admin/forms/[id]/submissions` (Validated in Phase 12)
- ✓ **EMPTY-01**: Minimalist SVG illustration & "Buat Formulir Baru" CTA button on `/admin/forms` (Validated in Phase 13)
- ✓ **EMPTY-02**: Minimalist SVG illustration & contextual guidance on `/admin/forms/[id]/submissions` (Validated in Phase 13)
- ✓ **BUILDER-01**: Step Tabs Navigation — Navigasi tab langkah (Langkah 1, 2, ..., n, dan "Semua Langkah") untuk menyaring tampilan field sesuai langkah aktif di editor form (Validated in Phase 14)
- ✓ **BUILDER-02**: Step Field Count & Empty Indicator — Bilah tab langkah menampilkan indikator jumlah field pada setiap tab dan indikasi visual jika suatu langkah masih kosong (Validated in Phase 14)
- ✓ **BUILDER-03**: Collapsible Field Cards — Kartu field dapat dilipat dan dibuka secara individual dengan isolasi event klik (Validated in Phase 15)
- ✓ **BUILDER-04**: Informative Collapsed Headers — Header kartu field yang tertutup menyajikan nomor urut, label pertanyaan, pill tipe field, badge wajib, dan jumlah opsi/poin kuis (Validated in Phase 15)
- ✓ **BUILDER-05**: Mass Accordion Controls — Tombol "Buka Semua" dan "Tutup Semua" untuk audit makro formulir (Validated in Phase 15)
- ✓ **BUILDER-06**: Outline Navigation Panel — Panel samping navigasi hierarki langkah dan daftar pertanyaan ("Peta Formulir") (Validated in Phase 16)
- ✓ **BUILDER-07**: Smooth Quick Jump with Auto-Expand — Lompat langsung ke field target, auto-switch tab, auto-buka kartu, dan animasi sorotan glowing (Validated in Phase 16)
- ✓ **BUILDER-08**: 1-Click Field Duplicate — Duplikasi field instan beserta konfigurasi dan opsi pada langkah yang sama (Validated in Phase 16)
- ✓ **BUILDER-09**: Active Step Field Insertion — Field baru otomatis ditambahkan ke langkah yang sedang aktif (Validated in Phase 14)
- ✓ **BUILDER-10**: Sticky Workspace Header & Toolbar — Sticky action header dan toolbar yang menjaga tombol kontrol tetap dalam jangkauan (Validated in Phase 16)

### Active
- [ ] **FILE-01** s/d **FILE-07**: File Upload & MinIO Object Storage (v2.3 - dirumuskan di REQUIREMENTS.md)
- [ ] **AGREE-01**: Skema DB dan model domain untuk tipe field `CHECKBOX` / persetujuan, termasuk validasi server-side wajib centang saat `required: true`.
- [ ] **AGREE-02**: Antarmuka konfigurasi tipe field Checkbox Persetujuan pada Form Editor (`AdminFormEditor.tsx`) dengan teks klausul dan toggle wajib.
- [ ] **AGREE-03**: Rendering elemen checkbox persetujuan interaktif pada `AttendanceForm.tsx` dan `AdminFormPreview.tsx` dengan validasi client-side auto-scroll/focus saat belum dicentang.
- [ ] **AGREE-04**: Integrasi tampilan jawaban di dashboard kiriman (`AdminFormSubmissions.tsx`), ekspor data Excel/CSV, dan analitik distribusi.
- [ ] **AGREE-05**: Multi-tier QA: automated tests di `forms.test.ts`, lint, tsc, Next.js standalone build, dan Docker verification.

### Out of Scope
- Perubahan arsitektur basis data atau skema SQL publik (struktur `pages` dan `fields` JSON sudah mendukung multi-step).
- Pustaka drag-and-drop eksternal yang berat (menggunakan navigasi keyboard/tombol aksi instan dan HTML5 reorder ringan atau action-based move).

## Context
- Tech Stack: Next.js 16 (App Router), React 19, Vanilla CSS Design System (`globals.css`), Prisma, PostgreSQL.
- Form editor utama berada di `src/components/AdminFormEditor.tsx`.
- Styling mengacu pada token tema institusional di `src/app/globals.css`.

## Key Decisions
| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Dukungan opsi dinamis | Memungkinkan skala Likert 4 opsi (force-choice tanpa netral) dan ukuran lainnya | ✓ Selesai |
| Audit Saja | Memetakan semua masalah frontend admin sebelum merusak alur kode yang sudah stabil | ✓ Selesai |
| Eksekusi Perbaikan Langsung (v1.1) | Menyelesaikan temuan audit (quick wins & high impact) demi memulihkan aksesibilitas dan responsivitas admin | ✓ Selesai |
| UX Audit Mendalam (v1.2) | Melakukan evaluasi pengalaman pengguna komprehensif tingkat enterprise untuk menentukan roadmap produk jangka panjang | ✓ Selesai |
| Tombol Hapus Nonaktif untuk Template | Mencegah admin berasumsi tombol aktif bisa digunakan untuk menghapus template default | ✓ Selesai |
| Analisis Manual Ter-cache | Menggunakan pemicu tombol manual dan menyimpan hasil analisis di DB untuk mengoptimalkan kuota dan biaya API | ✓ Selesai |
| Pure CSS Animations | Menjaga performa render 60fps tanpa membebani bundle JS runtime | ✓ Selesai |
| Sticky Table Headers & Skeleton Loaders | Meningkatkan kenyamanan visual dan persepsi performa saat navigasi data besar | ✓ Selesai |
| Actionable SVG Empty States | Memberikan instruksi onboarding yang jelas dan langsung dapat ditindaklanjuti saat data kosong | ✓ Selesai |
| Step-Centric Builder Architecture (v1.5) | Memecah tumpukan kartu field menjadi per langkah dan mode ringkas agar form besar tetap ringan dan mudah dikelola | ✓ Selesai |
| Zero External DND/Animation Libs | Menghindari beban bundle JS dan konflik sentuh di tablet/mobile dengan mengandalkan tombol aksi instan & native CSS | ✓ Selesai |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-11-16 for Milestone v2.3*

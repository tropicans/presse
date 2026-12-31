# Requirements — Milestone v3.0: Form Builder P2 (Duplication, Tab Badges & Modular Split)

**Goal:** Menambahkan duplikasi form 1-klik di dashboard admin, badge jumlah error di tab editor saat validasi gagal, serta memecah `AdminFormEditor.tsx` menjadi sub-komponen kecil yang mudah dirawat tanpa mengubah skema database atau perilaku runtime.

## Validated Requirements

- **P2-01 (Form Duplication API & UI):**
  - Endpoint `POST /api/admin/forms/[id]/duplicate` terproteksi CSRF (`isAllowedOrigin`) dan sesi admin (`getAdminSession`).
  - `buildDuplicatedFormPlan` & `duplicateAdminFormRecord` di `src/lib/form-admin.ts` menduplikasi form sebagai `DRAFT` dengan `workflow: 'STANDARD'`, memetakan ulang seluruh `fieldId` pada `pages`, `conditionalRoutes`, `copyRules`, dan `fileConfigs`.
  - Tombol `Duplikat` pada menu `Lainnya` di `AdminFormsList.tsx` lengkap dengan status `Menduplikasi...` dan refresh daftar.
- **P2-02 (Tab Error-Count Badges):**
  - Tab `Pertanyaan` dan `Langkah & Alur` menampilkan badge `.admin-step-tab-badge.error` (kontras aman light/dark mode) berisi jumlah masalah saat validasi gagal, dan otomatis hilang ketika diperbaiki.
- **P2-03 (Modular Split `AdminFormEditor.tsx`):**
  - Memecah `AdminFormEditor.tsx` ke `src/components/form-editor/` (`types.ts`, `DescriptionEditor.tsx`, `FieldCard.tsx`, `StepsTab.tsx`, `SettingsTab.tsx`) hingga file orkestrator `< 1.000` baris dengan seluruh kontrak v2.8 & v2.9 tetap hijau.

## Previously Shipped

- Milestone v2.9 (`FORM-01..04`, commit `1018c8f`): Template picker, editor 3 tab, `Publikasikan`, `Ctrl+S`, `Enter` tambah opsi, dan validasi inline per kartu.
- Milestone v2.8 (`EDIT-01..04`, commit `35db6d4`): Auto-save guard + stable keys, progressive disclosure, bottom add toolbar + auto-focus, konfirmasi merge & undo hapus field.

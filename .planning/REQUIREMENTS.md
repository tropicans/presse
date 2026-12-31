# Requirements — Milestone v2.9: Form Builder P1 — Templates & 3-Tab Editor

**Goal:** Mengubah pengalaman membuat form dari "rumit & penuh kontrol sekaligus" menjadi alur cepat berbasis template dan 3 tab fokus tanpa mengubah skema database.

## Active Requirements

- **FORM-01 (Template Picker pada "Buat form baru"):**
  - Tambahkan katalog murni `src/lib/form-templates.ts` berisi 5 template siap pakai: `blank` (Kosong), `event_registration` (Pendaftaran Event), `attendance_signature` (Presensi + Tanda Tangan), `evaluation_survey` (Survei Evaluasi), dan `quiz` (Kuis).
  - `POST /api/admin/forms` & `createAdminForm(title, templateId?)` menerima `templateId` opsional tervalidasi ketat (backward-compatible bila tidak dikirim).
  - Modal `"Buat form baru"` di `AdminFormsList.tsx` mengosongkan default judul dengan placeholder jelas dan menampilkan kartu pilihan template monokrom.
- **FORM-02 (Editor 3 Tab + Topbar Publikasikan & `Ctrl+S`):**
  - Tata ulang workspace `AdminFormEditor.tsx` menjadi 3 tab fokus dengan `role="tablist"` & navigasi keyboard panah kiri/kanan:
    - **`Pertanyaan`** (default, 1 kolom fokus lega: Judul + Deskripsi ringkas → Filter langkah hanya saat multi-langkah → Kartu pertanyaan → Toolbar tambah bawah).
    - **`Langkah & Alur`** (panel `Langkah Form` + `Peta Navigasi Formulir (Outline)` terbuka default dengan klik lompat otomatis pindah ke tab `Pertanyaan`).
    - **`Pengaturan & Bagikan`** (`Pesan sukses`, `Status`, `Mode`, `Nilai lulus (%)`, dan `Bagikan form`).
  - Tambahkan tombol eksplisit **`Publikasikan`** di topbar saat `form.status !== 'PUBLISHED'` dan pintasan **`Ctrl+S` / `Cmd+S`** untuk menyimpan.
- **FORM-03 (Fast Option Entry):**
  - Menekan `Enter` di dalam input label opsi (`radio`/`select`/`likert`) menambahkan opsi baru tepat di bawahnya dan langsung memfokuskan input opsi baru tersebut.
- **FORM-04 (Inline Validation per Kartu & Auto-Scroll):**
  - Sebelum menyimpan (manual `Simpan` maupun `Publikasikan`), jalankan `getFormValidationErrors(form)` di `admin-form-editor-utils.ts`.
  - Tampilkan pesan error inline langsung di kartu pertanyaan yang bermasalah (dan judul kosong di header), otomatis pindah ke tab `Pertanyaan`, buka kartu bermasalah, scroll halus, dan arahkan fokus ke input tersebut.

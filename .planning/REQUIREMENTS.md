# Requirements — Milestone v2.8: Form Builder P0 UX Quick Wins

**Goal:** Mengurangi friksi paling menyakitkan saat menyusun formulir di `AdminFormEditor.tsx` (P0 dari audit `/uxaudit` 2026-12-31) tanpa mengubah skema database maupun API backend.

## Active Requirements

- **EDIT-01 (Auto-Save Focus & Validation Safety):**
  - Tahan auto-save 3 detik ketika ada langkah kosong, field berlabel kosong, atau field pilihan (`radio`/`select`/`likert`) tanpa opsi terisi agar tidak memicu error validasi prematur saat user baru menambah pertanyaan.
  - Pertahankan React `key` stabil per field (melalui client key map dari `new-...` → `field_...` saat respons `PATCH` kembali) sehingga `setForm(json.data)` tidak me-remount kartu pertanyaan atau memutus fokus kursor saat mengetik.
- **EDIT-02 (Progressive Disclosure pada Kartu Field):**
  - Sembunyikan blok `Navigasi Setelah Opsi Ini Dipilih` (branching) bila form hanya memiliki `1` langkah, dan bungkus di balik toggle ringkas (`Atur alur lompat`) saat multi-langkah jika opsi tersebut belum memiliki rute khusus (`nextPageId`).
  - Sembunyikan checkbox `Benar` (kunci jawaban kuis) pada field `radio` ketika `form.mode === 'STANDARD'`.
  - Bungkus konfigurasi `Salin dari Pertanyaan Lain (Opsional)` pada field `text`/`textarea` di balik disclosure ringkas (`Opsi lanjutan`) — otomatis terbuka bila `copyFromFieldId` sudah diisi.
- **EDIT-03 (Contextual Add, Auto-Scroll & Auto-Focus):**
  - Tambahkan bar `+ Tambah Pertanyaan` kontekstual di bawah daftar kartu pertanyaan (selaras dengan target langkah aktif/auto-step).
  - Saat pertanyaan baru ditambahkan, otomatis buka kartunya, scroll halus ke kartu baru, dan arahkan fokus ke input label pertanyaan baru.
- **EDIT-04 (Destructive Guard & Undo Hapus Field):**
  - Minta konfirmasi eksplisit (modal monokrom, bukan `window.confirm`) sebelum menjalankan `Gabungkan ke 1 Langkah` apabila ada rute branching `nextPageId` yang akan terhapus.
  - Saat pertanyaan dihapus, tampilkan notifikasi/toast dengan tombol **`Urungkan`** (durasi 5 detik) yang mengembalikan pertanyaan pada posisi aslinya beserta `pageId` dan status collapse-nya.
  - Selaraskan dukungan tombol keyboard `Escape` pada modal konfirmasi gabung langkah.

## Out of Scope (Deferred to P1 / P2)
- Template picker di modal `"Buat form baru"` (`AdminFormsList.tsx`).
- Redesign editor 3 tab (`Pertanyaan` / `Langkah & Alur` / `Pengaturan & Bagikan`).
- Drag-and-drop reorder dan duplikat form.
- Pemecahan penuh `AdminFormEditor.tsx`.

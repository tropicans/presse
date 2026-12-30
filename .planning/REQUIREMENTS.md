# Requirements — Milestone v2.5: UX Audit Remediation & Interaction Polish

**Goal:** Menyelesaikan seluruh temuan live `/uxaudit` dan audit UX kode pada rute publik maupun admin tanpa merusak test existing, keamanan OAuth, atau skema DB.

## Active Requirements

### Phase 59 — Reproducing Tests First (RED Phase)
- **UX-FIX-01**: Tambahkan test otomatis yang mereproduksi seluruh bug utama (kontras `.success-icon svg`, override dark `.theme-toggle`, override mobile `40px`, radio kotak `0px`, label terpilih meredup, `box-shadow: 0 1px 3px`, error hidrasi `/admin/login` + kebocoran `ADMIN_EMAILS`, copy `/admin/invite`, konfirmasi `/success`, kontras tombol `Buka Form`, HiDPI `SignaturePad`, stale error banner + step jump + focus `AttendanceForm`, serta `window.confirm` di `AdminFormEditor`).

### Phase 60 — Dark Mode, Status Pages, Auth Hydration & Signature HiDPI
- **UX-FIX-02**: Hapus aturan lama `html[data-theme='dark'] .theme-toggle` (navy/slate) dan override media akhir `min-height: 40px; bottom: 12px`; pastikan target sentuh mobile `>= 44px`, kontras tinggi di light/dark, serta posisi `bottom: 82px` hanya saat `.forms-mobile-nav` aktif (atau `bottom: 16px` pada rute publik tanpa bottom nav).
- **UX-FIX-03**: Perbaiki ikon centang `/success` agar kontras tinggi di light & dark mode, tampilkan judul form (jika tersedia) dan label referensi ID kiriman yang jelas.
- **UX-FIX-04**: Pindahkan tombol recovery `Buka Form` di `PublicFormPage.tsx` keluar dari blok header hitam (atau beri kontras penuh) dengan label jelas (`Buka Daftar Hadir`), agar tidak menyatu hitam-di-atas-hitam.
- **UX-FIX-05**: Perbaiki `src/app/admin/login/page.tsx`: ganti `window.location.search` di `useMemo` menjadi `useSearchParams` dalam `<Suspense>` (hapus React hydration error `#418`), hilangkan kebocoran nama env internal `ADMIN_EMAILS` dari copy pengguna, cegah orphan wrap `"ini"`, dan tampilkan halaman portal login dengan CTA jelas tanpa menendang pengunjung langsung ke `accounts.google.com` sebelum mereka membaca konteks.
- **UX-FIX-06**: Perbaiki `src/components/AdminInviteClaim.tsx`: bedakan judul alert antara token kedaluwarsa (`isExpired`) vs token hilang/tidak valid/sudah digunakan, dan rapikan copy pemulihan.
- **UX-FIX-07**: Perbaiki bug HiDPI di `src/components/SignaturePad.tsx` (`applyTypedSignature` memakai dimensi CSS `clientWidth`/`140`, bukan `canvas.width`/`canvas.height` fisik) serta tambahkan hint visual monokrom *"Gambar tanda tangan di sini"* saat kanvas kosong.

### Phase 61 — Public Form Branching, Circular Radio Controls & Real-Time Feedback
- **UX-FIX-08**: Ubah indikator `.radio-custom` dan `::after` menjadi lingkaran penuh (`border-radius: 9999px`) agar sesuai teks `"Pilih salah satu opsi yang sesuai."` (checkbox tetap kotak), dan pastikan label radio terpilih tetap kontras penuh (`var(--public-text)`), tidak meredup abu-abu.
- **UX-FIX-09**: Pada `AttendanceForm.tsx`, bersihkan banner alert atas (`error`) seketika begitu seluruh error pada langkah aktif sudah teratasi saat pengguna mengubah jawaban.
- **UX-FIX-10**: Perbaiki target fokus saat validasi gagal agar fokus diarahkan ke `<fieldset>` pertanyaan (`tabIndex={-1}`), bukan ke salah satu kartu radio yang belum dipilih sehingga tidak memberi kesan seolah `Eksternal` tersorot.
- **UX-FIX-11**: Hindari lompatan mundur progress `LANGKAH 01 / 02` (50%) → `LANGKAH 01 / 03` (33%): tampilkan indikator jujur saat cabang bersyarat berikutnya belum ditentukan (`Langkah 01 · Bersyarat` + catatan singkat), tampilkan rasio pasti setelah pilihan cabang dibuat, tambahkan deskripsi bantu ringkas di kartu `Internal`/`Eksternal` untuk form presensi, dan isi ruang kosong kiri footer navigasi dengan reassurance tenang (`Perkiraan ±1 menit`).

### Phase 62 — Editorial Hierarchy, Brand Cohesion & Admin UX Polish
- **UX-FIX-12**: Satukan hierarki visual editorial di `globals.css`: simpan bobot hitam pekat utama untuk CTA (`LANJUT` / `KIRIM`), redam badge `LANGKAH` menjadi chip netral, padatkan header publik sedikit & tingkatkan keterbacaan `garuda.png`, satukan radius tombol/badge/track, hapus kotak abu-abu bersarang berlebih serta `box-shadow: 0 1px 3px` tersisa (L9666 & L9695), dan beri varian `monochrome` pada `FormLogo` untuk footer publik/auth.
- **UX-FIX-13**: Ganti `window.confirm(...)` native di `AdminFormEditor.tsx` dengan dialog konfirmasi Editorial Monochrome (`role="dialog"`, `aria-modal`, `Escape`).
- **UX-FIX-14**: Hapus `console.error` tersisa di `AdminTable.tsx`, pindahkan inline style di `FormAnalyticsView.tsx` dan `AdminFormPreviewPage.tsx` ke CSS classes, tambahkan `.forms-mobile-nav` pada `FormAnalyticsView.tsx`, dan tambahkan `aria-pressed` pada toggle mode preview/device.

### Phase 63 — Verification, Container Rebuild & Live Re-Audit
- **UX-FIX-15**: Lulus `npm test`, `npm run lint`, `npx tsc --noEmit --pretty false`, `npm run build`, jalankan Smart Container Rebuild Protocol (`app` & `worker` -> `GET /api/health` ok), lalu jalankan ulang Playwright live probe + tangkapan layar pada desktop, mobile, dan dark mode untuk membuktikan semua bug telah hilang.

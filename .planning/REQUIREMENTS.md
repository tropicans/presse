# Requirements — Milestone v2.7: Deep Security Debt Remediation

**Goal:** Menutup debt keamanan lanjutan yang terukur tanpa menambah dependensi npm baru dan tanpa merusak data produksi maupun kompatibilitas mundur.

## Active Requirements

- **DEBT-01**: Tambahkan `src/lib/stream-limit.ts` (`readLimitedFormData` + `PayloadTooLargeError`) yang menghitung byte `request.body` secara streaming dan membatalkan stream segera bila melebihi batas (menutup spoofed `Content-Length` & chunked transfer encoding DoS pada `public/files/upload` dan `admin/files/upload`).
- **DEBT-02**: Tambahkan kolom nullable `form_id` pada `submission_files` (`prisma/schema.prisma` + SQL migration idempoten `IF NOT EXISTS`), simpan `form_id` dan `field_id` saat upload publik, validasi UUID pada `validateFormSubmission`, jalankan `verifyFilesEligibleForSubmission` sebelum insert submit/attendance, dan batasi `linkFilesToSubmission` pada `form_id` + `field_id` cocok (backward-compatible `IS NULL OR =` untuk upload lama in-flight).
- **DEBT-03**: Ubah `/admin/invite` menjadi `POST`-only claim (hapus mutasi `acceptAdminInvitation` dari render `GET`), dan tampilkan tombol konfirmasi eksplisit di `AdminInviteClaim.tsx` yang mengirim `POST /api/public/invite/accept` dengan penanganan error yang jelas; gunakan `getServerSession(authOptions)` di `POST /api/public/invite/accept` agar user baru terautentikasi yang belum aktif sebagai admin tetap dapat mengklaim undangan valid.
- **DEBT-04**: Tambahkan helper CSRF `src/lib/csrf.ts` (`isAllowedOrigin(request)`) yang menolak `Origin` lintas domain dan `Sec-Fetch-Site: cross-site`, pasang di seluruh route mutasi admin & `invite/accept`, plus tambahkan `MAX_FORM_TITLE_LENGTH` & cek plain-object di `POST /api/admin/forms`, cek plain-object di `PATCH /api/admin/forms/[id]`, dan batas `MAX_BATCH_DELETE_IDS` di `DELETE /api/admin/forms/[id]/submissions`.
- **DEBT-05**: Pisahkan env `MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD` dari `MINIO_ACCESS_KEY`/`MINIO_SECRET_KEY` di `docker-compose.yml` dengan fallback kompatibel mundur, dan dokumentasikan perintah `mc admin user svcacct add` + policy least-privilege di `.env.production.example`.

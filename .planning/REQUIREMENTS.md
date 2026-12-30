# Requirements — Milestone v2.6: Comprehensive Security Hardening

**Goal:** Menutup seluruh temuan audit keamanan defensif (`SECURITY-AUDIT.md`) secara bertahap dengan mempertahankan kompatibilitas API, keamanan data, dan seluruh test suite existing.

## Active Requirements

### Phase 64 — Reproducing Security Tests First
- **SEC-01**: Tulis test otomatis (`src/lib/security-v26.test.ts`) yang mereproduksi seluruh bug keamanan utama (sesi revoked admin, `getClientIp` XFF spoofing & bounded Map, `sha256` token hashing + atomic accept, `getAppBaseUrl` host header injection, `timingSafeEqual` + `NaN` batch, `escapeExcelFormula` tab/CR/LF + attendance export, LLM PII exclusion & delimiters, EXIF WebP & fail-closed, MIME vs ekstensi, `claimUploadJobs` `sf.status = 'QUEUED'`, `publicFormCache` bound, header keamanan `next.config.ts`, `Object.prototype` collisions, `buildObjectKey` validation, `worker` minimal env, `postgres` localhost bind, Nginx deny `/api/internal/`).

### Phase 65 — Dependency Security Upgrades
- **SEC-02**: Jalankan `npm audit fix` (non-breaking; tidak menjalankan `--force` downgrade `exceljs`/`archiver`) untuk menutup CVE kritis (`next-auth`, `next`, `cross-spawn`, dll.) dan verifikasi tidak ada regresi.

### Phase 66 — Auth, Invitations, Worker Token & HTTP Headers
- **SEC-03**: Tutup **H1** di `src/lib/auth.ts`: cek `profile.email_verified === true` saat signIn Google, perpendek `session.maxAge` (mis. 7 hari), dan pastikan `getAdminSession()` mengembalikan `null` apabila user sudah dicabut / tidak aktif di DB & env (`isActive: false` atau `effective === null`).
- **SEC-04**: Tutup **M1/M2** di `src/lib/admin-invitations.ts` dan `src/app/api/admin/users/route.ts`: simpan `sha256(token)` di DB (tampilkan plaintext hanya saat create), hilangkan `token` dari `listAdminTeam()`, bungkus `acceptAdminInvitation` dengan `updateMany` bersyarat `status: 'PENDING', expiresAt: { gt: now }` dalam `$transaction` (`count === 1`), bungkus `createAdminInvitation`/`revokeAdminUser` dalam `$transaction`, validasi enum `role`, dan hindari mutasi DB pada `GET /api/public/invite/verify`.
- **SEC-05**: Tutup **M3** di `src/lib/env.ts`: `getAppBaseUrl()` fail-closed / tidak mempercayai header `x-forwarded-host`/`host` liar di production.
- **SEC-06**: Tutup **M4** di `/api/internal/*/process/route.ts`: `crypto.timingSafeEqual` pada SHA-256 digest token, validasi integer `batch` (tolak `NaN`), dan blokir `/api/internal/` di Nginx.
- **SEC-07**: Tutup **M10** di `next.config.ts` & file/export routes: `poweredByHeader: false`, header global (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Strict-Transport-Security`), plus CSP `default-src 'none'; sandbox` & `Cross-Origin-Resource-Policy: same-origin` pada `/api/files/[id]`, dan `nosniff` + `private, no-store` pada seluruh ekspor Excel/ZIP.

### Phase 67 — Rate Limit, Uploads, EXIF, Cache & ZIP Streaming
- **SEC-08**: Tutup **H2** di `src/lib/rate-limit.ts` & upload routes: prioritaskan `x-real-ip` / hop kanan `x-forwarded-for`, batasi ukuran `store` Map (eviction), cek `fileEntry.size` sebelum `arrayBuffer()`, validasi `Number.isFinite(contentLength)`.
- **SEC-09**: Tutup **H2/M5/M9/L4** di `src/lib/file-storage.ts`, `src/lib/storage.ts`, `src/app/api/files/[id]/route.ts`: filter `claimUploadJobs` dengan `sf.status = 'QUEUED' AND sf.submission_id IS NOT NULL`, `markFileJobSynced` dengan `WHERE status = 'QUEUED'`, reklamasi job `CLAIMED` macet (>10 menit), validasi `fileId` di `buildObjectKey()` & cek `file.objectKey === buildObjectKey(file.fileId)`, cek auth sebelum validasi ID di `/api/files/[id]`, dan hapus objek MinIO yatim pada `cleanupOrphanedFiles()`.
- **SEC-10**: Tutup **M7/M8** di `src/lib/image-exif.ts` & `src/lib/file-upload-validation.ts`: validasi ekstensi terhadap MIME terdeteksi, strip metadata WebP/JPEG `APP2..APP15`/trailing bytes/PNG `tIME`/`iCCP`, *fail closed* pada gambar korup, dan batasi dimensi piksel (anti decompression bomb).
- **SEC-11**: Tutup **M6** di `src/lib/forms.ts`: LRU/batas entri `publicFormCache` (mis. maks 500 entri) dan validasi format slug.
- **SEC-12**: Tutup **H5** di `src/lib/file-export.ts` & `export/files/route.ts`: stream objek S3 ke `archiver` (tanpa full-buffer), perbaiki `pageSize` clamp `1000`, listener `request.signal`, rate limit/batas total byte arsip, `slugify()` nama file, dan dedupe case-insensitive tanpa pertumbuhan `O(n²)`.

### Phase 68 — LLM Safety, Excel Formulas & API Bounds
- **SEC-13**: Tutup **H3/M9** di `src/lib/ai-analysis.ts` & `ai-analysis/route.ts`: kecualikan PII (`namaLengkap`, `nipNrp`, email, telepon, unit kerja, `file`, `signature`) sebelum dikirim ke LLM, bungkus jawaban bebas dalam blok JSON/data tak tepercaya dengan instruksi `system`, tambahkan `AbortSignal.timeout`, `max_tokens`, batas panjang prompt, validasi `typeof content === 'string'`, rate limit/cooldown per form, sanitasi error ke klien, dan perbaiki pembagi skor kuis.
- **SEC-14**: Tutup **H4** di `src/lib/forms.ts` & `src/app/api/attendance/export/route.ts`: perketat `escapeExcelFormula()` (`/^[=+\-@\t\r\n]/` pada string mentah & trimmed), terapkan ke seluruh sel data + header kolom + ekspor legacy `/api/attendance/export`.
- **SEC-15**: Tutup **M11** & **Low**: validasi numeric query params (`Number.isSafeInteger`, tolak `400` untuk `ids=abc` alih-alih dump semua baris), batas jumlah batch delete ID, cek plain-object pada body JSON, ganti `{}` menjadi `new Map()` di `form-analytics.ts`/`ai-analysis.ts` (anti `Object.prototype` collision), perketat `isSignatureImage()` & `validateSignatureValue()` PNG magic bytes, sanitasi error di `invite`/`revoke`, dan rapikan `GET /api/health` + `submissionJobDelaySeconds` guard `NaN`.
- **SEC-16**: Perketat `admin/files/upload` (rate limit, kembalikan `cleanBuffer.byteLength`), rate limit `invite/verify` & `invite/accept`, dan `encodeURIComponent` pada link klien di `AdminFormSubmissions.tsx`.

### Phase 69 — Container, Worker & Nginx Hardening
- **SEC-17**: Persempit `environment:` service `worker` di `docker-compose.yml` (hanya `WORKER_*` dan `INTERNAL_WORKER_TOKEN`), ikat port Postgres ke `127.0.0.1:5443:5432`, tambahkan `AbortSignal.timeout` + handler `SIGTERM`/`SIGINT` + sanitasi log body pada `scripts/submission-worker.mjs`, hardening `/app` read-only (`root:root` kecuali cache writable) di `Dockerfile`, serta tambahkan `deny all` untuk `/api/internal/`, `server_tokens off`, dan header keamanan dasar di `infra/nginx/benchmark.conf`.

### Phase 70 — Validation, Rebuild & Live Verification
- **SEC-18**: Lulus `npm test`, `npm run lint`, `npx tsc --noEmit --pretty false`, `npm run build`, jalankan Smart Container Rebuild Protocol (`app` & `worker`), cek header HTTP live & `/api/health` & `/api/internal/*` & `/api/files/[id]` unauthenticated & `npm audit --omit=dev`.

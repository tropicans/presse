---
quick_id: 261124-ay0
slug: buat-maksimal-50mb
date: 2026-11-24
status: complete
tasks_completed: 2
tasks_total: 2
commit_hash: 9874949
---

# Quick Task 261124-ay0 Summary: Tingkatkan Batas Maksimal Upload Berkas ke 50 MB

## Ringkasan Pekerjaan

1. **Core Validation & API Route Handler Guard:**
   - `src/lib/file-upload-validation.ts`: `MAX_GLOBAL_FILE_SIZE_MB` dinaikkan dari `10` menjadi `50`.
   - `src/app/api/public/files/upload/route.ts` & `src/app/api/admin/files/upload/route.ts`: Proteksi `content-length` dinaikkan dari 12 MB ke 55 MB (`55 * 1024 * 1024`) untuk memberi toleransi multipart/form-data boundary di atas berkas 50 MB dengan pesan error `'Ukuran payload melebihi batas 50 MB'`.
   - `infra/nginx/benchmark.conf`: `client_max_body_size` disesuaikan dari `12M` menjadi `55M`.

2. **Forms Engine & Normalisasi:**
   - `src/lib/forms.ts`: Normalisasi clamp batas ukuran `maxSizeMB` di `readFormFileConfigs` dan `updateAdminForm` diperluas dari `[1..10]` menjadi `[1..50]`.

3. **Form Builder & Visual UI Helper:**
   - `src/lib/admin-form-preview.ts`: Label preset format `all` diperbarui menjadi `'Semua format didukung (Maks 50 MB)'`.
   - `src/components/AdminFormEditor.tsx`: Opsi pilihan ukuran maksimal berkas ditambahkan pilihan `25 MB` dan `50 MB (Maksimal)`, label preset `all` diperbarui, serta catatan pembantu sistem diperbarui ke 50 MB.

4. **Testing, Build & Container Rebuild Protocol:**
   - Seluruh unit test suite (`forms.test.ts`, `file-field-renderer.test.ts`, `admin-upload.test.ts`, dan `upload-api.test.ts`) diperbarui dan lulus (255 tests passed).
   - Validasi lokal (`npm test`, `npm run lint`, `npx tsc --noEmit`) lulus 100% tanpa error.
   - Smart Container Rebuild Protocol (`docker compose build app worker` dan `docker compose up -d --no-deps app worker`) dijalankan sukses.
   - Endpoint health check `http://127.0.0.1:3456/api/health` terverifikasi `status: ok`.

import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (relPath: string) =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8')

describe('Milestone v2.6 — Security Audit Reproducing Tests (RED before fixes)', () => {
  it('SEC-03 (H1): auth.ts checks email_verified, sets bounded session maxAge, and revokes inactive admins', () => {
    const authSrc = read('src/lib/auth.ts')
    expect(authSrc).toContain('email_verified')
    expect(authSrc).toMatch(/maxAge\s*:/)
    // getAdminSession must return null if effective admin is revoked/inactive
    expect(authSrc).toMatch(/if\s*\(!effective\s*\|\|\s*!effective\.isActive\)\s*return\s+null/)
  })

  it('SEC-04 (M1/M2): admin-invitations hashes tokens, uses conditional updateMany inside $transaction, and hides token from listAdminTeam', () => {
    const invSrc = read('src/lib/admin-invitations.ts')
    expect(invSrc).toContain('createHash')
    expect(invSrc).toMatch(/tx\.adminInvitation\.updateMany/)
    expect(invSrc).toContain('count !== 1')
    // listAdminTeam must explicitly exclude raw token using select
    const listMatch = invSrc.match(/export async function listAdminTeam[\s\S]*?return\s*\{/)
    expect(listMatch).not.toBeNull()
    expect(listMatch![0]).toMatch(/select\s*:/)
    expect(listMatch![0]).not.toMatch(/token\s*:\s*true/)
  })

  it('SEC-05 (M3): getAppBaseUrl rejects untrusted forwarded host headers in production', () => {
    const envSrc = read('src/lib/env.ts')
    expect(envSrc).toMatch(/NODE_ENV\s*===\s*'production'/)
    expect(envSrc).not.toMatch(/req\.headers\.get\('x-forwarded-host'\)\s*\|\|\s*req\.headers\.get\('host'\)/)
  })

  it('SEC-06 (M4): internal worker routes use timingSafeEqual and reject NaN batch sizes', () => {
    for (const rel of [
      'src/app/api/internal/file-jobs/process/route.ts',
      'src/app/api/internal/submission-jobs/process/route.ts',
    ]) {
      const src = read(rel)
      expect(src).toContain('timingSafeEqual')
      expect(src).not.toContain('token !== expectedToken')
      expect(src).toContain('Number.isInteger')
    }
  })

  it('SEC-07 (M10): next.config.ts sets poweredByHeader: false and security headers; file/export routes add CSP sandbox & nosniff', () => {
    const nextCfg = read('next.config.ts')
    expect(nextCfg).toContain('poweredByHeader: false')
    expect(nextCfg).toContain('Referrer-Policy')
    expect(nextCfg).toContain('no-referrer')
    expect(nextCfg).toContain('X-Frame-Options')
    expect(nextCfg).toContain('X-Content-Type-Options')
    expect(nextCfg).toContain('Strict-Transport-Security')

    const fileRoute = read('src/app/api/files/[id]/route.ts')
    expect(fileRoute).toContain('Content-Security-Policy')
    expect(fileRoute).toContain('sandbox')
    expect(fileRoute).toContain('Cross-Origin-Resource-Policy')

    const exportRoute = read('src/app/api/admin/forms/[id]/export/route.ts')
    expect(exportRoute).toContain('X-Content-Type-Options')
    expect(exportRoute).toContain('no-store')

    const attExportRoute = read('src/app/api/attendance/export/route.ts')
    expect(attExportRoute).toContain('X-Content-Type-Options')
    expect(attExportRoute).toContain('no-store')
  })

  it('SEC-08 (H2): rate-limit.ts bounds Map size and does not trust spoofable leftmost X-Forwarded-For', () => {
    const rlSrc = read('src/lib/rate-limit.ts')
    expect(rlSrc).toMatch(/MAX_STORE_SIZE|maxEntries|store\.size\s*>=/)
    // Must prefer x-real-ip or rightmost trusted hop rather than blind split(',')[0]
    expect(rlSrc).not.toMatch(/headers\.get\('x-forwarded-for'\)\?\.split\(','\)\[0\]/)
  })

  it('SEC-09 (H2/M9/L4): claimUploadJobs only uploads QUEUED files with submission_id; buildObjectKey validates fileId; file serving checks auth first', () => {
    const fsSrc = read('src/lib/file-storage.ts')
    expect(fsSrc).toMatch(/sf\.status\s*=\s*'QUEUED'/)
    expect(fsSrc).toMatch(/sf\.submission_id\s+IS\s+NOT\s+NULL/)
    expect(fsSrc).toMatch(/deleteObject/)
    expect(fsSrc).toMatch(/CLAIMED/)

    const storageSrc = read('src/lib/storage.ts')
    expect(storageSrc).toMatch(/VALID_FILE_ID|\/.*?\{1,128\}/)

    const fileRoute = read('src/app/api/files/[id]/route.ts')
    const authIdx = fileRoute.indexOf('getAdminSession()')
    const idCheckIdx = fileRoute.indexOf('VALID_ID_PATTERN.test')
    expect(authIdx).toBeGreaterThan(-1)
    expect(idCheckIdx).toBeGreaterThan(authIdx)
    expect(fileRoute).toContain('buildObjectKey')
  })

  it('SEC-10 (M7/M8): image-exif strips WebP and fails closed on corrupt image headers; file-upload-validation verifies extension vs MIME', () => {
    const exifSrc = read('src/lib/image-exif.ts')
    expect(exifSrc).toContain('stripWebpMetadata')
    expect(exifSrc).toMatch(/image\/webp/)
    expect(exifSrc).toMatch(/MAX_IMAGE_DIMENSION|MAX_TOTAL_PIXELS/)

    const valSrc = read('src/lib/file-upload-validation.ts')
    expect(valSrc).toMatch(/ALLOWED_EXTENSIONS|EXTENSION_BY_MIME/)
  })

  it('SEC-11 (M6): forms.ts caps publicFormCache size to prevent unbounded negative-cache OOM', () => {
    const formsSrc = read('src/lib/forms.ts')
    expect(formsSrc).toMatch(/MAX_PUBLIC_FORM_CACHE|PUBLIC_FORM_CACHE_MAX/)
    const slugRoute = read('src/app/api/public/forms/[slug]/route.ts')
    expect(slugRoute).toMatch(/\/\^\[a-z0-9-\]\+\$\//)
  })

  it('SEC-12 (H5): file-export.ts streams S3 objects, enforces archive limits, and uses slugify + case-insensitive dedupe', () => {
    const expSrc = read('src/lib/file-export.ts')
    expect(expSrc).toContain('MAX_ARCHIVE_BYTES')
    expect(expSrc).toContain('toLowerCase()')
    expect(expSrc).toMatch(/slugify|sanitizeFilename\(data\.form\.slug\)/)
  })

  it('SEC-13 (H3/M9): ai-analysis excludes PII fields, wraps untrusted answers, sets timeout and max_tokens, sanitizes upstream error', () => {
    const aiSrc = read('src/lib/ai-analysis.ts')
    expect(aiSrc).toContain('isNipNrpField')
    expect(aiSrc).toContain('isEmailField')
    expect(aiSrc).toContain('max_tokens')
    expect(aiSrc).toContain('AbortSignal.timeout')
    expect(aiSrc).toMatch(/untrusted|data tak tepercaya/i)
    expect(aiSrc).not.toMatch(/status \$\{res\.status\}: \$\{errorText\}/)
  })

  it('SEC-14 (H4): escapeExcelFormula guards tab/CR/LF and is used in legacy /api/attendance/export', () => {
    const excelSrc = read('src/lib/form-excel-export.ts')
    expect(excelSrc).toMatch(/escapeExcelFormula[\s\S]{0,400}\[=\+\\-@\\t\\r\\n\]/)

    const formsSrc = read('src/lib/forms.ts')
    expect(formsSrc).toContain('escapeExcelFormula')

    const attExp = read('src/app/api/attendance/export/route.ts')
    expect(attExp).toContain('escapeExcelFormula')
  })

  it('SEC-15: form-analytics avoids plain-object prototype collisions; attendance export rejects invalid ids', () => {
    const analyticsSrc = read('src/lib/form-analytics.ts')
    expect(analyticsSrc).toContain('new Map')

    const attExp = read('src/app/api/attendance/export/route.ts')
    expect(attExp).toMatch(/Number\.isSafeInteger/)

    const sigSrc = read('src/components/AdminFormSubmissions.tsx')
    expect(sigSrc).not.toContain("value?.startsWith('data:image/')")
  })

  it('SEC-17 (H5/M12): compose minimizes worker env & binds postgres to localhost; nginx blocks /api/internal/; worker uses timeout & SIGTERM', () => {
    const compose = read('docker-compose.yml')
    expect(compose).toContain('127.0.0.1:5443:5432')
    const workerSection = compose.match(/\n  worker:[\s\S]*?\n  app-bench-1:/)
    expect(workerSection).not.toBeNull()
    expect(workerSection![0]).not.toContain('<<: *app-env')

    const nginx = read('infra/nginx/benchmark.conf')
    expect(nginx).toContain('server_tokens off')
    expect(nginx).toMatch(/\/api\/internal\//)
    expect(nginx).toContain('deny all')

    const worker = read('scripts/submission-worker.mjs')
    expect(worker).toContain('AbortSignal.timeout')
    expect(worker).toContain('SIGTERM')
  })
})

import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (relPath: string) =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8')

describe('Milestone v2.7 — Deep Security Debt Reproducing Tests (RED before fixes)', () => {
  it('DEBT-01: provides streaming multipart byte-limit wrapper and wires it into both upload routes', () => {
    const streamLimitPath = path.resolve(process.cwd(), 'src/lib/stream-limit.ts')
    expect(fs.existsSync(streamLimitPath)).toBe(true)

    const pubUpload = read('src/app/api/public/files/upload/route.ts')
    const admUpload = read('src/app/api/admin/files/upload/route.ts')
    expect(pubUpload).toContain('readLimitedFormData')
    expect(admUpload).toContain('readLimitedFormData')
  })

  it('DEBT-02: adds nullable form_id column to submission_files schema/migration and binds form_id + field_id on upload/link', () => {
    const schema = read('prisma/schema.prisma')
    expect(schema).toMatch(/model SubmissionFile\s*\{[\s\S]*?formId\s+String\?\s+@map\("form_id"\)/)

    const migrationsDir = path.resolve(process.cwd(), 'prisma/migrations')
    const migrations = fs.readdirSync(migrationsDir)
    expect(migrations.some((m) => m.includes('submission_file_form_id'))).toBe(true)

    const fsSrc = read('src/lib/file-storage.ts')
    expect(fsSrc).toMatch(/form_id\s+IS\s+NULL\s+OR\s+form_id\s*=/)
    expect(fsSrc).toMatch(/field_id\s+IS\s+NULL\s+OR\s+field_id\s*=/)
    expect(fsSrc).toContain('verifyFilesEligibleForSubmission')

    const pubUpload = read('src/app/api/public/files/upload/route.ts')
    expect(pubUpload).toContain('formId: form.id')
    expect(pubUpload).toContain('fieldId: field.id')

    const formsSrc = read('src/lib/forms.ts')
    expect(formsSrc).toContain('verifyFilesEligibleForSubmission')
    const validationSrc = read('src/lib/form-submission-validation.ts')
    expect(validationSrc).toMatch(/FILE_UUID_PATTERN|isUuid/)
  })

  it('DEBT-03: makes /admin/invite POST-only (no DB mutation during GET render)', () => {
    const invitePage = read('src/app/admin/invite/page.tsx')
    expect(invitePage).not.toContain('acceptAdminInvitation')
    expect(invitePage).toContain('alreadyAuthenticatedMatching')

    const inviteClient = read('src/components/AdminInviteClaim.tsx')
    expect(inviteClient).toContain('/api/public/invite/accept')
  })

  it('DEBT-04: adds explicit Origin/Sec-Fetch-Site CSRF helper and enforces it on mutating admin routes', () => {
    const csrfPath = path.resolve(process.cwd(), 'src/lib/csrf.ts')
    expect(fs.existsSync(csrfPath)).toBe(true)

    for (const rel of [
      'src/app/api/admin/forms/route.ts',
      'src/app/api/admin/forms/[id]/route.ts',
      'src/app/api/admin/forms/[id]/submissions/route.ts',
      'src/app/api/admin/forms/[id]/ai-analysis/route.ts',
      'src/app/api/admin/users/invite/route.ts',
      'src/app/api/admin/users/revoke/route.ts',
      'src/app/api/admin/files/upload/route.ts',
      'src/app/api/public/invite/accept/route.ts',
    ]) {
      expect(read(rel)).toContain('isAllowedOrigin')
    }

    const formsRoute = read('src/app/api/admin/forms/route.ts')
    expect(formsRoute).toContain('MAX_FORM_TITLE_LENGTH')

    const subsRoute = read('src/app/api/admin/forms/[id]/submissions/route.ts')
    expect(subsRoute).toContain('MAX_BATCH_DELETE_IDS')
  })

  it('DEBT-05: separates MINIO_ROOT_USER/PASSWORD from app service-account keys in docker-compose.yml and documents policy', () => {
    const compose = read('docker-compose.yml')
    expect(compose).toContain('MINIO_ROOT_USER: ${MINIO_ROOT_USER:-${MINIO_ACCESS_KEY')
    expect(compose).toContain('MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD:-${MINIO_SECRET_KEY')

    const envEx = read('.env.production.example')
    expect(envEx).toContain('MINIO_ROOT_USER')
    expect(envEx).toContain('svcacct')
  })
})

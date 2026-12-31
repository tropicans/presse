---
quick_id: 261231-cm4
slug: extract-submission-queue-and-retry-helpe
status: complete
date: 2026-12-31
commit: 35baaea
---

# Quick Summary 261231-cm4: Extract Submission Queue & Retry Helpers from `src/lib/forms.ts`

## Changes Made
- Reduced [src/lib/forms.ts](../../../src/lib/forms.ts) from `2,642` lines to `2,220` lines (`-422` lines in Round 3; `-1,798` lines / `-44.7%` cumulatively from `4,018` lines) (commit `35baaea`):
  - [src/lib/form-submission-jobs.ts](../../../src/lib/form-submission-jobs.ts) (`460` lines): Extracted submission mutation builders (`buildFormSubmissionMutation`, `buildFormSubmissionMutationFromSnapshot`, `buildAttendanceAndSubmissionJobMutation`), `enqueueSubmissionJob`, `isDuplicateAttendanceError`, `isRetryableRawDbError`, `executeRawWithRetry`, `parseSubmissionJobPayload`, and `processQueuedSubmissionJobs` using structural types with zero circular dependency on `forms.ts`.
  - Removed unused `PrismaClientKnownRequestError`, `join`, `sql`, and `Sql` imports from `src/lib/forms.ts`.
  - Re-exported `processQueuedSubmissionJobs` from `src/lib/forms.ts`.
  - [src/lib/form-submission-jobs.test.ts](../../../src/lib/form-submission-jobs.test.ts): Added `4` unit tests covering payload parsing/coercion, malformed payload rejection, duplicate attendance detection (`P2002` / `P2010`), and retryable raw DB error detection (`40P01` / `40001` / deadlock).

## Verification
- `npm test` — `39/39` files passed, `353 passed | 2 skipped (355)`.
- `npm run lint` — `0` errors, `0` warnings (re-verified after removing unused Prisma runtime imports).
- `npx tsc --noEmit --pretty false` — exit `0`.
- Docker rebuild (`app` + `worker`) — `isian-app` healthy, `isian-worker` running (`postgres`/`minio` untouched).
- Live checks (`http://127.0.0.1:3456`): `health={"status":"ok"}`, `GET /api/public/forms/attendance-template` → `200`, `GET /f/attendance-template` → `200`, `POST /api/internal/submission-jobs/process` → `401`.

## Remaining Suggested Slices in `src/lib/forms.ts`
1. Admin CRUD (`listAdminForms`, `getAdminFormDetail`, `updateAdminForm`, `createAdminForm`, `deleteAdminForm`).
2. Admin submissions & analytics orchestration (`listAdminFormSubmissions`, `deleteAdminFormSubmission`, `getFormAnalytics`).

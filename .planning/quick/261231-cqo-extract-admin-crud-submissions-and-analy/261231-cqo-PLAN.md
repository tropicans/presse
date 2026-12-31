---
quick_id: 261231-cqo
slug: extract-admin-crud-submissions-and-analy
type: quick
status: in_progress
created: 2026-12-31
---

# Quick Plan 261231-cqo: Extract Admin CRUD, Submissions & Analytics from `src/lib/forms.ts`

## Goal

Complete the modular split of `src/lib/forms.ts` (`2,220` → `~1,200` lines, ~70% smaller than the original `4,018` lines) by extracting `src/lib/form-admin.ts` and `src/lib/form-admin-submissions.ts` with zero circular imports and full API backward compatibility via `src/lib/forms.ts` wrappers.

## Tasks

### Task 1: Extract `form-admin.ts` and `form-admin-submissions.ts`
- **files:** `src/lib/form-admin.ts`, `src/lib/form-admin-submissions.ts`, `src/lib/forms.ts`
- **action:**
  - Create `src/lib/form-admin.ts` with `UpdateAdminFormPayload`, `mapFormFieldTypeToDb`, `normalizeAdminFormPages`, `normalizeAdminConditionalRoutes`, `listAdminFormsRecord`, `getAdminFormDetailRecord`, `updateAdminFormRecord`, `createAdminFormRecord`, and `deleteAdminFormRecord` (receiving only `{ seedAttendanceTemplateIfNeeded, getFormRowsById, invalidatePublicFormCache, mapFieldName, resolveFormFieldType, buildAdminOptionsByField, slugify, randomId }` or minimal pure helpers so `form-admin.ts` never imports `forms.ts`).
  - Create `src/lib/form-admin-submissions.ts` with `listAdminFormSubmissionsRecord`, `deleteAdminFormSubmissionRecord`, and `getFormAnalyticsRecord` (never importing `forms.ts`).
  - Keep `listAdminForms`, `getAdminFormDetail`, `updateAdminForm`, `createAdminForm`, `deleteAdminForm`, `listAdminFormSubmissions`, `deleteAdminFormSubmission`, `exportAdminFormSubmissionsWorkbook`, and `getFormAnalytics` exported from `src/lib/forms.ts` as thin wrappers, preserving `publicFormCache` (`SEC-11`) and `verifyFilesEligibleForSubmission` (`DEBT-02`) directly inside `forms.ts`.
- **verify:** `npm test`, `npm run lint`, `npx tsc --noEmit --pretty false`

### Task 2: Add focused unit tests for admin normalization helpers and verify live runtime
- **files:** `src/lib/form-admin.test.ts`
- **action:**
  - Add unit tests for `mapFormFieldTypeToDb`, `normalizeAdminFormPages`, and `normalizeAdminConditionalRoutes` (forward-only targets, `__SUBMIT__`, duplicate option key skipping).
  - Rebuild `app` + `worker` per Smart Container Rebuild Protocol and verify live `GET /api/health`, `/api/public/forms/attendance-template`, and `/f/attendance-template`.
- **verify:** `npm test`, `npm run lint`, `npx tsc --noEmit --pretty false`, Docker rebuild, live checks.

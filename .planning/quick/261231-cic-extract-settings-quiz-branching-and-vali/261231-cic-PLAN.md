---
quick_id: 261231-cic
slug: extract-settings-quiz-branching-and-vali
type: quick
status: in_progress
created: 2026-12-31
---

# Quick Plan 261231-cic: Extract Settings, Branching, Quiz Scoring, and Submission Validation from `src/lib/forms.ts`

## Goal

Continue incremental, zero-breaking-change decomposition of `src/lib/forms.ts` (`3,526` lines) into cohesive, pure, zero-DB modules following a strict acyclic dependency DAG: `form-types` → `form-settings` → `form-submission-validation` → `forms`.

## Tasks

### Task 1: Extract `form-settings.ts` and `form-submission-validation.ts`
- **files:** `src/lib/form-settings.ts`, `src/lib/form-submission-validation.ts`, `src/lib/forms.ts`
- **action:**
  - Create `src/lib/form-settings.ts` containing shared form constants/helpers (`ATTENDANCE_FORM_SLUG`, `ATTENDANCE_FORM_ID`, `ATTENDANCE_PARTICIPANT_TYPE_OPTIONS`, `DEFAULT_QUIZ_PASS_PERCENTAGE`, `CONDITIONAL_ROUTE_SUBMIT`, `normalizeLabel`, `sameChoice`, `createConditionalRouteKey`, `normalizePassingPercentage`), `fieldToAdminPreviewField`, `readFormWorkflow`, `readQuizSettings`, `readFormPages`, `readFormConditionalRoutes`, `readFormCopyRules`, `readFormFileConfigs`, `serializeFormSettings`, `buildAttendanceBranching`, `shouldUseLegacyAttendanceSubmission`, and `buildFormSettings`.
  - Create `src/lib/form-submission-validation.ts` containing `MAX_TEXT_LENGTH`, `MAX_SIGNATURE_LENGTH`, `FILE_UUID_PATTERN`, `getVisibleFieldNames`, `buildSubmissionPath`, `evaluateQuizSubmission`, `buildSubmissionMeta`, `readSubmissionMeta`, and `validateFormSubmission`.
  - Re-export all public functions and keep `FILE_UUID_PATTERN` referenced in `src/lib/forms.ts` so `security-v27.test.ts` and all callers remain green.
- **verify:** `npm test`, `npm run lint`, `npx tsc --noEmit --pretty false`

### Task 2: Add targeted unit tests and verify live runtime
- **files:** `src/lib/form-settings.test.ts`
- **action:**
  - Add focused unit tests for `form-settings.ts` (`normalizePassingPercentage`, `readFormPages` dedupe & unassigned fields, `readFormConditionalRoutes` invalid target filtering, `readFormFileConfigs` clamping, `serializeFormSettings`, and `fieldToAdminPreviewField`).
  - Rebuild `app` + `worker` per Smart Container Rebuild Protocol and verify live `GET /api/health` and `/f/attendance-template`.
- **verify:** `npm test`, `npm run lint`, `npx tsc --noEmit --pretty false`, Docker rebuild, live HTTP checks.

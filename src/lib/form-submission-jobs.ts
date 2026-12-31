import type { JsonValue, Sql } from '@prisma/client/runtime/client'
import { PrismaClientKnownRequestError, join, sqltag as sql } from '@prisma/client/runtime/client'
import { prisma } from '@/lib/prisma'

export interface SubmissionJobSnapshotField {
  id: string
  name: string
}

export interface SubmissionJobPayload {
  values: Record<string, string>
  fields: SubmissionJobSnapshotField[]
}

export interface SubmissionJobRow {
  id: string
  submissionId: string
  formId: string
  payloadJson: JsonValue
  pathJson: JsonValue | null
  attempts: number
}

export interface SubmissionMutationField {
  id: string
  label: string
  order: number
}

export interface SubmissionMutationRows {
  form: { id: string }
  fields: SubmissionMutationField[]
}

const parsedSubmissionJobDelay = Number(process.env.SUBMISSION_JOB_DELAY_SECONDS ?? '5')
const submissionJobDelaySeconds = Number.isFinite(parsedSubmissionJobDelay)
  ? Math.max(0, parsedSubmissionJobDelay)
  : 5

function createId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`
}

function buildSubmissionAnswerValueRows(
  rows: SubmissionMutationRows,
  values: Record<string, string>,
  resolveFieldName: (field: SubmissionMutationField) => string,
) {
  return rows.fields.map((field) => {
    const fieldName = resolveFieldName(field)
    const value = values[fieldName] ?? ''

    return sql`(
      ${createId('answer')},
      ${field.id},
      ${value}
    )`
  })
}

function buildSubmissionFieldSnapshot(
  rows: SubmissionMutationRows,
  resolveFieldName: (field: SubmissionMutationField) => string,
): SubmissionJobSnapshotField[] {
  return rows.fields.map((field) => ({
    id: field.id,
    name: resolveFieldName(field),
  }))
}

function buildSubmissionAnswerValueRowsFromSnapshot(
  fields: SubmissionJobSnapshotField[],
  values: Record<string, string>,
) {
  return fields.map((field) => sql`(
    ${createId('answer')},
    ${field.id},
    ${values[field.name] ?? ''}
  )`)
}

export function buildFormSubmissionMutation(
  rows: SubmissionMutationRows,
  values: Record<string, string>,
  submissionId: string,
  resolveFieldName: (field: SubmissionMutationField) => string,
  path: Record<string, unknown> | null = null,
) {
  const pathJson = path ? JSON.stringify(path) : null
  const answerRows = buildSubmissionAnswerValueRows(rows, values, resolveFieldName)

  if (answerRows.length === 0) {
    return sql`
      INSERT INTO submissions (id, form_id, path_json, created_at, completed_at)
      VALUES (${submissionId}, ${rows.form.id}, ${pathJson}::jsonb, NOW(), NOW())
    `
  }

  return sql`
    WITH submission_insert AS (
      INSERT INTO submissions (id, form_id, path_json, created_at, completed_at)
      VALUES (${submissionId}, ${rows.form.id}, ${pathJson}::jsonb, NOW(), NOW())
      RETURNING id
    )
    INSERT INTO submission_answers (
      id,
      submission_id,
      field_id,
      value_text,
      value_json,
      created_at
    )
    SELECT
      answers.id,
      submission_insert.id,
      answers.field_id,
      answers.value_text,
      NULL::jsonb,
      NOW()
    FROM submission_insert
    CROSS JOIN (
      VALUES ${join(answerRows)}
    ) AS answers(id, field_id, value_text)
  `
}

export function buildFormSubmissionMutationFromSnapshot(
  formId: string,
  fields: SubmissionJobSnapshotField[],
  values: Record<string, string>,
  submissionId: string,
  pathJson: JsonValue | null,
) {
  const serializedPath = pathJson ? JSON.stringify(pathJson) : null
  const answerRows = buildSubmissionAnswerValueRowsFromSnapshot(fields, values)

  if (answerRows.length === 0) {
    return sql`
      INSERT INTO submissions (id, form_id, path_json, created_at, completed_at)
      VALUES (${submissionId}, ${formId}, ${serializedPath}::jsonb, NOW(), NOW())
    `
  }

  return sql`
    WITH submission_insert AS (
      INSERT INTO submissions (id, form_id, path_json, created_at, completed_at)
      VALUES (${submissionId}, ${formId}, ${serializedPath}::jsonb, NOW(), NOW())
      RETURNING id
    )
    INSERT INTO submission_answers (
      id,
      submission_id,
      field_id,
      value_text,
      value_json,
      created_at
    )
    SELECT
      answers.id,
      submission_insert.id,
      answers.field_id,
      answers.value_text,
      NULL::jsonb,
      NOW()
    FROM submission_insert
    CROSS JOIN (
      VALUES ${join(answerRows)}
    ) AS answers(id, field_id, value_text)
  `
}

export async function enqueueSubmissionJob(
  rows: SubmissionMutationRows,
  values: Record<string, string>,
  submissionId: string,
  path: JsonValue | null,
  resolveFieldName: (field: SubmissionMutationField) => string,
  dedupeFieldName?: string,
  dedupeValue?: string,
) {
  const payload = JSON.stringify({
    values,
    fields: buildSubmissionFieldSnapshot(rows, resolveFieldName),
  } satisfies SubmissionJobPayload)

  await prisma.$executeRaw`
    INSERT INTO submission_jobs (
      id,
      submission_id,
      form_id,
      payload_json,
      path_json,
      dedupe_field_name,
      dedupe_value_text,
      status,
      attempts,
      available_at,
      created_at,
      updated_at
    ) VALUES (
      ${createId('job')},
      ${submissionId},
      ${rows.form.id},
      ${payload}::jsonb,
      ${path ? JSON.stringify(path) : null}::jsonb,
      ${dedupeFieldName ?? null},
      ${dedupeValue?.trim() || null},
      ${'PENDING'},
      ${0},
      NOW() + (${Math.max(0, submissionJobDelaySeconds)} * INTERVAL '1 second'),
      NOW(),
      NOW()
    )
  `
}

export function buildAttendanceAndSubmissionJobMutation(
  rows: SubmissionMutationRows,
  values: Record<string, string>,
  submissionId: string,
  path: JsonValue | null,
  resolveFieldName: (field: SubmissionMutationField) => string,
  dedupeFieldName: string,
  dedupeValue: string,
) {
  const payload = JSON.stringify({
    values,
    fields: buildSubmissionFieldSnapshot(rows, resolveFieldName),
  } satisfies SubmissionJobPayload)

  return sql`
    WITH attendance_insert AS (
      INSERT INTO attendances (
        nama_lengkap,
        nip_nrp,
        jabatan,
        unit_kerja,
        sebagai,
        signature,
        created_at
      ) VALUES (
        ${values.namaLengkap},
        ${values.nipNrp},
        ${values.jabatan},
        ${values.unitKerja},
        ${values.sebagai},
        ${values.signature},
        NOW()
      )
      RETURNING 1
    )
    INSERT INTO submission_jobs (
      id,
      submission_id,
      form_id,
      payload_json,
      path_json,
      dedupe_field_name,
      dedupe_value_text,
      status,
      attempts,
      available_at,
      created_at,
      updated_at
    )
    SELECT
      ${createId('job')},
      ${submissionId},
      ${rows.form.id},
      ${payload}::jsonb,
      ${path ? JSON.stringify(path) : null}::jsonb,
      ${dedupeFieldName},
      ${dedupeValue.trim()},
      ${'PENDING'},
      ${0},
      NOW() + (${Math.max(0, submissionJobDelaySeconds)} * INTERVAL '1 second'),
      NOW(),
      NOW()
    FROM attendance_insert
  `
}

export function isDuplicateAttendanceError(error: unknown) {
  if (!(error instanceof PrismaClientKnownRequestError)) {
    return false
  }

  if (error.code === 'P2002') {
    return true
  }

  if (error.code !== 'P2010') {
    return false
  }

  const meta = error.meta as Record<string, unknown> | undefined
  const code = String(meta?.code ?? '')
  const message = String(meta?.message ?? '')

  return code === '23505'
    || message.includes('duplicate key value')
    || message.includes('attendances_nip_nrp_key')
    || message.includes('submission_jobs_dedupe_key')
}

export function isRetryableRawDbError(error: unknown) {
  if (!(error instanceof PrismaClientKnownRequestError) || error.code !== 'P2010') {
    return false
  }

  const meta = error.meta as Record<string, unknown> | undefined
  const code = String(meta?.code ?? '')
  const message = String(meta?.message ?? '')

  return code === '40P01'
    || code === '40001'
    || message.includes('deadlock detected')
    || message.includes('could not serialize access')
}

function wait(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export async function executeRawWithRetry(statement: Sql, maxAttempts = 4) {
  let attempt = 0

  while (true) {
    try {
      await prisma.$executeRaw(statement)
      return
    } catch (error) {
      attempt += 1

      if (!isRetryableRawDbError(error) || attempt >= maxAttempts) {
        throw error
      }

      await wait(50 * attempt)
    }
  }
}

export function parseSubmissionJobPayload(payloadJson: JsonValue): SubmissionJobPayload {
  const payload = payloadJson as unknown

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid submission job payload')
  }

  const record = payload as Record<string, unknown>
  const values = record.values
  const fields = record.fields

  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw new Error('Invalid submission job values')
  }

  if (!Array.isArray(fields)) {
    throw new Error('Invalid submission job fields')
  }

  return {
    values: Object.fromEntries(
      Object.entries(values as Record<string, unknown>).map(([key, value]) => [key, String(value ?? '')]),
    ),
    fields: fields.map((field) => {
      if (!field || typeof field !== 'object' || Array.isArray(field)) {
        throw new Error('Invalid submission job field snapshot')
      }

      const snapshot = field as Record<string, unknown>
      return {
        id: String(snapshot.id ?? ''),
        name: String(snapshot.name ?? ''),
      }
    }),
  }
}

export async function processQueuedSubmissionJobs(batchSize = 25) {
  const safeBatchSize = Number.isFinite(batchSize)
    ? Math.max(1, Math.min(100, Math.trunc(batchSize)))
    : 25
  const jobs = await prisma.$queryRaw<SubmissionJobRow[]>`
    WITH next_jobs AS (
      SELECT id
      FROM submission_jobs
      WHERE status = ${'PENDING'} AND available_at <= NOW()
      ORDER BY available_at ASC, created_at ASC
      LIMIT ${safeBatchSize}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE submission_jobs jobs
    SET status = ${'PROCESSING'},
        attempts = attempts + 1,
        updated_at = NOW()
    FROM next_jobs
    WHERE jobs.id = next_jobs.id
    RETURNING
      jobs.id,
      jobs.submission_id AS "submissionId",
      jobs.form_id AS "formId",
      jobs.payload_json AS "payloadJson",
      jobs.path_json AS "pathJson",
      jobs.attempts
  `

  let processed = 0
  let failed = 0

  for (const job of jobs) {
    try {
      const payload = parseSubmissionJobPayload(job.payloadJson)

      await executeRawWithRetry(
        buildFormSubmissionMutationFromSnapshot(
          job.formId,
          payload.fields,
          payload.values,
          job.submissionId,
          job.pathJson,
        ),
      )

      await prisma.$executeRaw`
        UPDATE submission_jobs
        SET status = ${'COMPLETED'},
            processed_at = NOW(),
            updated_at = NOW(),
            last_error = ${null}
        WHERE id = ${job.id}
      `

      processed += 1
    } catch (error) {
      failed += 1

      const nextStatus = job.attempts >= 5 ? 'FAILED' : 'PENDING'
      const delaySeconds = Math.min(30, job.attempts * 2)

      await prisma.$executeRaw`
        UPDATE submission_jobs
        SET status = ${nextStatus},
            last_error = ${String(error instanceof Error ? error.message : error)},
            available_at = NOW() + (${delaySeconds} * INTERVAL '1 second'),
            updated_at = NOW()
        WHERE id = ${job.id}
      `
    }
  }

  return {
    claimed: jobs.length,
    processed,
    failed,
  }
}

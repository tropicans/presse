import { PrismaClientKnownRequestError } from '@prisma/client/runtime/client'
import { describe, expect, it } from 'vitest'
import {
  isDuplicateAttendanceError,
  isRetryableRawDbError,
  parseSubmissionJobPayload,
} from './form-submission-jobs'

function makePrismaError(code: string, meta?: Record<string, unknown>) {
  return new PrismaClientKnownRequestError('db error', {
    code,
    clientVersion: '7.0.0',
    meta,
  })
}

describe('form-submission-jobs', () => {
  it('parses valid submission job payload and coerces values to strings', () => {
    expect(
      parseSubmissionJobPayload({
        values: { nama: 'Budi', skor: 90, kosong: null },
        fields: [{ id: 'f1', name: 'nama' }],
      }),
    ).toEqual({
      values: { nama: 'Budi', skor: '90', kosong: '' },
      fields: [{ id: 'f1', name: 'nama' }],
    })
  })

  it('rejects malformed job payloads', () => {
    expect(() => parseSubmissionJobPayload(null)).toThrow(/payload/)
    expect(() => parseSubmissionJobPayload({ values: [], fields: [] })).toThrow(/values/)
    expect(() => parseSubmissionJobPayload({ values: {}, fields: 'bad' })).toThrow(/fields/)
    expect(() => parseSubmissionJobPayload({ values: {}, fields: [null] })).toThrow(/snapshot/)
  })

  it('detects duplicate attendance errors across P2002 and P2010', () => {
    expect(isDuplicateAttendanceError(new Error('nope'))).toBe(false)
    expect(isDuplicateAttendanceError(makePrismaError('P2002'))).toBe(true)
    expect(isDuplicateAttendanceError(makePrismaError('P2010', { code: '23505' }))).toBe(true)
    expect(
      isDuplicateAttendanceError(makePrismaError('P2010', { message: 'attendances_nip_nrp_key' })),
    ).toBe(true)
    expect(isDuplicateAttendanceError(makePrismaError('P2010', { code: '22P02' }))).toBe(false)
  })

  it('detects retryable raw DB deadlock and serialization errors', () => {
    expect(isRetryableRawDbError(makePrismaError('P2010', { code: '40P01' }))).toBe(true)
    expect(isRetryableRawDbError(makePrismaError('P2010', { code: '40001' }))).toBe(true)
    expect(
      isRetryableRawDbError(makePrismaError('P2010', { message: 'deadlock detected' })),
    ).toBe(true)
    expect(isRetryableRawDbError(makePrismaError('P2002'))).toBe(false)
    expect(isRetryableRawDbError(new Error('other'))).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import type { AdminFormSubmissionsResult } from './form-types'
import { buildAdminFormSubmissionsWorkbook, escapeExcelFormula } from './form-excel-export'

describe('form-excel-export', () => {
  it('escapes formula triggers including leading whitespace, tabs, CR, and LF', () => {
    expect(escapeExcelFormula('')).toBe('')
    expect(escapeExcelFormula('Normal text')).toBe('Normal text')
    expect(escapeExcelFormula('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(escapeExcelFormula('+12345')).toBe("'+12345")
    expect(escapeExcelFormula('-10')).toBe("'-10")
    expect(escapeExcelFormula('@cmd')).toBe("'@cmd")
    expect(escapeExcelFormula('\t=1+1')).toBe("'\t=1+1")
    expect(escapeExcelFormula('\r=1+1')).toBe("'\r=1+1")
    expect(escapeExcelFormula('\n=1+1')).toBe("'\n=1+1")
    expect(escapeExcelFormula('  =HYPERLINK("http://evil")')).toBe('\'  =HYPERLINK("http://evil")')
  })

  it('builds workbook with escaped formulas, checkbox labels, file hyperlinks, and part suffix', () => {
    const data: AdminFormSubmissionsResult = {
      form: { id: 'f1', slug: 'uji-export', title: 'Uji Export', status: 'PUBLISHED' },
      totalItems: 1,
      filteredItems: 1,
      hasParticipantType: true,
      hasQuiz: true,
      page: 2,
      pageSize: 1,
      totalPages: 3,
      columns: [
        { id: 'c1', name: 'participantType', label: 'Tipe Peserta', type: 'radio' },
        { id: 'c2', name: 'catatan', label: 'Catatan', type: 'text' },
        { id: 'c3', name: 'setuju', label: 'Persetujuan', type: 'checkbox' },
        { id: 'c4', name: 'lampiran', label: 'Lampiran', type: 'file' },
      ],
      items: [
        {
          id: 'sub-1',
          createdAt: '2026-12-30T08:00:00.000Z',
          answers: {
            catatan: '=CMD()',
            setuju: 'true',
            lampiran: 'file-123',
          },
          files: [
            {
              id: 'file-123',
              submissionId: 'sub-1',
              fieldId: 'c4',
              originalFilename: '=doc.pdf',
              sanitizedFilename: 'doc.pdf',
              mime: 'application/pdf',
              size: 1234,
              status: 'SYNCED',
              origin: 'participant',
              createdAt: '2026-12-30T08:00:00.000Z',
            },
          ],
          meta: {
            participantType: 'internal',
            quiz: { score: 80, maxScore: 100, correctAnswers: 8, totalQuestions: 10, passingScore: 70, passed: true },
          },
        },
      ],
    }

    const { filename, workbook } = buildAdminFormSubmissionsWorkbook(data, 'uji-export')
    expect(filename).toMatch(/^uji-export-\d{4}-\d{2}-\d{2}-part-2\.xlsx$/)

    const sheet = workbook.getWorksheet('Kiriman')
    expect(sheet).toBeDefined()
    const row = sheet!.getRow(2)
    expect(row.getCell(2).value).toBe('internal')
    expect(row.getCell(6).value).toBe('Lulus')
    expect(row.getCell(7).value).toBe("'=CMD()")
    expect(row.getCell(8).value).toBe('Disetujui')
    expect(row.getCell(9).value).toEqual({
      text: "'=doc.pdf (URL: /api/files/file-123)",
      hyperlink: '/api/files/file-123',
    })
  })
})

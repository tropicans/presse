import ExcelJS from 'exceljs'
import type { AdminFormSubmissionsResult } from '@/lib/form-types'

export const ADMIN_EXCEL_EXPORT_ROW_LIMIT = 500

function isDataImage(value: string) {
  return /^data:image\/(png|jpeg|jpg);base64,/i.test(value)
}

function getExcelImageExtension(value: string): 'png' | 'jpeg' {
  return /^data:image\/(jpeg|jpg);base64,/i.test(value) ? 'jpeg' : 'png'
}

function getDataImageBase64(value: string) {
  return value.replace(/^data:image\/(png|jpeg|jpg);base64,/i, '')
}

export function escapeExcelFormula(value: string): string {
  if (!value) return ''
  const trimmed = value.trim()
  const formulaTrigger = /^[=+\-@\t\r\n]/
  if (formulaTrigger.test(value) || formulaTrigger.test(trimmed)) {
    return `'${value}`
  }
  return value
}

export function buildAdminFormSubmissionsWorkbook(
  data: AdminFormSubmissionsResult,
  fileSlug: string,
) {
  const exportableColumns = data.columns.filter((column) => column.name !== 'participantType')
  const hasParticipantType = data.hasParticipantType
  const hasQuiz = data.hasQuiz
  const metaHeaders = [
    ...(hasParticipantType ? ['Tipe Peserta'] : []),
    ...(hasQuiz ? ['Skor Quiz', 'Jawaban Benar', 'Total Soal', 'Status Quiz'] : []),
  ]
  const headersWithMeta = [
    'Waktu Submit',
    ...metaHeaders,
    ...exportableColumns.map((column) => escapeExcelFormula(column.label)),
  ]
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Form'
  workbook.created = new Date()

  const sheet = workbook.addWorksheet('Kiriman')
  sheet.columns = headersWithMeta.map((header) => ({
    header,
    key: header,
    width: header.toLowerCase().includes('tanda tangan') ? 24 : 26,
  }))

  const headerRow = sheet.getRow(1)
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1A365D' },
  }
  headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  headerRow.height = 28

  data.items.forEach((item) => {
    const rowValues = [
      new Date(item.createdAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
      ...(hasParticipantType ? [item.meta.participantType ?? '-'] : []),
      ...(hasQuiz
        ? [
            item.meta.quiz ? `${item.meta.quiz.score}/${item.meta.quiz.maxScore}` : '-',
            item.meta.quiz ? String(item.meta.quiz.correctAnswers) : '-',
            item.meta.quiz ? String(item.meta.quiz.totalQuestions) : '-',
            item.meta.quiz ? (item.meta.quiz.passed ? 'Lulus' : 'Belum lulus') : '-',
          ]
        : []),
      ...exportableColumns.map((column) => {
        if (column.type === 'signature') return ''
        const raw = item.answers[column.name] ?? ''
        if (column.type === 'checkbox') {
          const lower = raw.trim().toLowerCase()
          const isApproved = raw === 'true' || raw === '1' || lower === 'setuju' || lower === 'ya'
          return isApproved ? 'Disetujui' : (raw.trim().length > 0 ? escapeExcelFormula(raw) : '-')
        }
        if (column.type === 'file') {
          const fileId = raw.trim()
          if (!fileId) return '-'
          const matchingFile = (item.files ?? []).find((f) => f.id === fileId || f.fieldId === column.id)
          const fileName = matchingFile ? matchingFile.originalFilename : fileId
          return `${escapeExcelFormula(fileName)} (URL: /api/files/${encodeURIComponent(fileId)})`
        }
        return escapeExcelFormula(raw)
      }),
    ]
    const row = sheet.addRow(rowValues)
    row.height = exportableColumns.some((column) => column.type === 'signature' && isDataImage(item.answers[column.name] ?? '')) ? 76 : 32

    exportableColumns.forEach((column, index) => {
      const value = item.answers[column.name] ?? ''
      const cellIndex = 1 + metaHeaders.length + index + 1

      if (column.type === 'file') {
        const fileId = value.trim()
        if (fileId) {
          const matchingFile = (item.files ?? []).find((f) => f.id === fileId || f.fieldId === column.id)
          const fileName = matchingFile ? matchingFile.originalFilename : fileId
          const cell = row.getCell(cellIndex)
          cell.value = {
            text: `${escapeExcelFormula(fileName)} (URL: /api/files/${encodeURIComponent(fileId)})`,
            hyperlink: `/api/files/${encodeURIComponent(fileId)}`,
          }
        }
        return
      }

      if (column.type !== 'signature' || !isDataImage(value)) {
        return
      }

      try {
        const imageId = workbook.addImage({
          base64: getDataImageBase64(value),
          extension: getExcelImageExtension(value),
        })
        const columnIndex = 1 + metaHeaders.length + index
        sheet.addImage(imageId, {
          tl: { col: columnIndex, row: row.number - 1 },
          ext: { width: 170, height: 64 },
        })
      } catch {
        row.getCell(cellIndex).value = 'Tanda tangan tidak dapat dirender'
      }
    })
  })

  sheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      }
      cell.alignment = { vertical: 'middle', wrapText: true }
    })
  })

  const suffix = data.totalPages > 1 ? `-part-${data.page}` : ''

  return {
    filename: `${fileSlug || 'form-submissions'}-${new Date().toISOString().slice(0, 10)}${suffix}.xlsx`,
    workbook,
  }
}

'use client'

import Image from 'next/image'
import {
  formatFileSize,
  getAnswerPreview,
  getParticipantClass,
  getParticipantLabel,
  getQuizPercentage,
  isSignatureImage,
} from '@/components/form-submissions/helpers'
import type { SubmissionColumn, SubmissionItem } from '@/components/form-submissions/types'

interface SubmissionCardProps {
  item: SubmissionItem
  firstAnswerColumns: SubmissionColumn[]
  remainingAnswerColumns: SubmissionColumn[]
  hasParticipantType: boolean
  hasQuiz: boolean
  selected: boolean
  uploading: boolean
  onToggleSelect: (id: string) => void
  onUploadFile: (submissionId: string, file: File) => void
  onRequestDelete: (submissionId: string) => void
}

function renderAnswerCell(column: SubmissionColumn, item: SubmissionItem) {
  if (column.type === 'signature' && isSignatureImage(item.answers[column.name])) {
    return (
      <Image
        src={item.answers[column.name]}
        alt="Tanda tangan pengirim"
        width={220}
        height={90}
        unoptimized
        className="submissions-dashboard-signature-image"
      />
    )
  }

  return getAnswerPreview(item.answers[column.name], column.type, item.files)
}

export default function SubmissionCard({
  item,
  firstAnswerColumns,
  remainingAnswerColumns,
  hasParticipantType,
  hasQuiz,
  selected,
  uploading,
  onToggleSelect,
  onUploadFile,
  onRequestDelete,
}: SubmissionCardProps) {
  const quizPercentage = getQuizPercentage(item)
  const submittedAt = new Date(item.createdAt).toLocaleString('id-ID')

  return (
    <article className="submissions-dashboard-card">
      <div className="submissions-dashboard-card-head">
        <div className="submissions-card-lead">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(item.id)}
            aria-label={`Pilih kiriman ${item.id}`}
            className="submissions-checkbox"
          />
          <div className="submissions-dashboard-primary-cell">
            <span>Waktu Submit</span>
            <strong>{submittedAt}</strong>
            <code>{item.id}</code>
          </div>
        </div>
        <div className="submissions-dashboard-card-badges">
          {hasParticipantType && (
            <span className={`submissions-dashboard-participant-chip ${getParticipantClass(item.meta.participantType)}`}>
              {getParticipantLabel(item.meta.participantType)}
            </span>
          )}
          {hasQuiz && item.meta.quiz && (
            <span className={`admin-quiz-status ${item.meta.quiz.passed ? 'pass' : 'fail'}`}>
              {quizPercentage}% · {item.meta.quiz.passed ? 'Lulus' : 'Belum lulus'}
            </span>
          )}
        </div>
      </div>

      <dl className="submissions-dashboard-answer-grid">
        {firstAnswerColumns.map((column) => (
          <div key={column.id} className={column.type === 'signature' ? 'signature' : undefined}>
            <dt>{column.label}</dt>
            <dd>{renderAnswerCell(column, item)}</dd>
          </div>
        ))}
      </dl>

      {remainingAnswerColumns.length > 0 && (
        <details className="submissions-dashboard-details">
          <summary>Lihat {remainingAnswerColumns.length} jawaban lainnya</summary>
          <dl className="submissions-dashboard-answer-grid expanded">
            {remainingAnswerColumns.map((column) => (
              <div key={column.id} className={column.type === 'signature' ? 'signature' : undefined}>
                <dt>{column.label}</dt>
                <dd>{renderAnswerCell(column, item)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      <div className="submissions-dashboard-attachments">
        <div className="submissions-attachments-head">
          <strong className="submissions-attachments-title">
            Lampiran Berkas ({item.files?.length ?? 0})
          </strong>
          <label className="forms-dashboard-action-link submissions-upload-label">
            <input
              type="file"
              style={{ display: 'none' }}
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) {
                  onUploadFile(item.id, file)
                  e.target.value = ''
                }
              }}
            />
            {uploading ? 'Mengunggah...' : '+ Unggah Lampiran'}
          </label>
        </div>

        {item.files && item.files.length > 0 ? (
          <div className="submissions-attachments-list">
            {item.files.map((file) => (
              <div key={file.id} className="submissions-attachment-row">
                <div className="submissions-attachment-meta">
                  <span className="submissions-attachment-badge">
                    {file.origin === 'admin' ? 'Admin' : 'Peserta'}
                  </span>
                  <span className={`submissions-attachment-badge ${file.status === 'SYNCED' ? 'synced' : 'pending'}`}>
                    {file.status === 'SYNCED' ? 'Tersinkron' : 'Menunggu sinkronisasi'}
                  </span>
                  <span className="submissions-attachment-name" title={file.originalFilename}>
                    {file.originalFilename}
                  </span>
                  <span className="submissions-attachment-size">
                    ({formatFileSize(file.size)})
                  </span>
                </div>
                <a
                  href={`/api/files/${encodeURIComponent(file.id)}`}
                  download
                  className="forms-dashboard-action-link"
                >
                  Unduh
                </a>
              </div>
            ))}
          </div>
        ) : (
          <p className="submissions-attachment-empty">
            Belum ada berkas terlampir pada kiriman ini.
          </p>
        )}
      </div>

      {hasQuiz && item.meta.quiz && (
        <div className="submissions-dashboard-quiz-card">
          <strong>{item.meta.quiz.score}/{item.meta.quiz.maxScore}</strong>
          <span>{item.meta.quiz.correctAnswers} benar dari {item.meta.quiz.totalQuestions} soal</span>
        </div>
      )}

      <div className="submissions-dashboard-card-actions">
        <button
          type="button"
          onClick={() => onRequestDelete(item.id)}
          className="forms-dashboard-action-link danger"
          title="Hapus kiriman"
        >
          Hapus
        </button>
      </div>
    </article>
  )
}

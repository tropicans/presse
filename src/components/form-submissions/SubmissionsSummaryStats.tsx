'use client'

import { numberFormatter } from '@/components/form-submissions/helpers'

interface SubmissionsSummaryStatsProps {
  filteredItems: number
  totalItems: number
  hasParticipantType: boolean
  hasQuiz: boolean
  internalCount: number
  externalCount: number
  passRate: number | null
  passedQuizCount: number
  failedQuizCount: number
}

export default function SubmissionsSummaryStats({
  filteredItems,
  totalItems,
  hasParticipantType,
  hasQuiz,
  internalCount,
  externalCount,
  passRate,
  passedQuizCount,
  failedQuizCount,
}: SubmissionsSummaryStatsProps) {
  return (
    <section className="forms-dashboard-stats" aria-label="Ringkasan kiriman">
      <article className="forms-dashboard-stat-card">
        <div className="forms-dashboard-stat-head">
          <span>Total Tersaring</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3v18" />
            <path d="M3 12h18" />
          </svg>
        </div>
        <strong>{numberFormatter.format(filteredItems)}</strong>
        <small>Berdasarkan filter saat ini.</small>
      </article>

      <article className="forms-dashboard-stat-card">
        <div className="forms-dashboard-stat-head">
          <span>Total Kiriman</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
            <path d="M14 3v6h6" />
          </svg>
        </div>
        <strong>{numberFormatter.format(totalItems)}</strong>
        <small>Semua kiriman untuk form ini.</small>
      </article>

      {hasParticipantType && (
        <article className="forms-dashboard-stat-card">
          <div className="forms-dashboard-stat-head">
            <span>Peserta Internal</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
              <path d="M6 20a6 6 0 0 1 12 0" />
            </svg>
          </div>
          <strong>{numberFormatter.format(internalCount)}</strong>
          <small>Pada halaman ini: {numberFormatter.format(externalCount)} kiriman lain berasal dari peserta eksternal.</small>
        </article>
      )}

      {hasQuiz && (
        <article className="forms-dashboard-stat-card">
          <div className="forms-dashboard-stat-head">
            <span>Tingkat lulus kuis</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m3 17 6-6 4 4 8-8" />
              <path d="M14 7h7v7" />
            </svg>
          </div>
          <strong>{passRate !== null ? `${passRate}%` : '-'}</strong>
          <small>
            Pada halaman ini: {numberFormatter.format(passedQuizCount)} lulus, {numberFormatter.format(failedQuizCount)} belum lulus.
          </small>
        </article>
      )}
    </section>
  )
}

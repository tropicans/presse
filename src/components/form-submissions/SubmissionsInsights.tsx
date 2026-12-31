'use client'

import { numberFormatter } from '@/components/form-submissions/helpers'
import type { SubmissionItem } from '@/components/form-submissions/types'

interface SubmissionsInsightsProps {
  itemsCount: number
  totalItems: number
  hasParticipantType: boolean
  hasQuiz: boolean
  internalCount: number
  externalCount: number
  passedQuizCount: number
  averageQuizPercentage: number | null
  passRate: number | null
  bestQuizSubmission: SubmissionItem | null
  bestQuizPercentage: number | null
}

export default function SubmissionsInsights({
  itemsCount,
  totalItems,
  hasParticipantType,
  hasQuiz,
  internalCount,
  externalCount,
  passedQuizCount,
  averageQuizPercentage,
  passRate,
  bestQuizSubmission,
  bestQuizPercentage,
}: SubmissionsInsightsProps) {
  return (
    <section className="forms-dashboard-insights submissions-dashboard-insights">
      <article className="forms-dashboard-panel submissions-dashboard-breakdown-panel">
        <div className="forms-dashboard-panel-header compact">
          <div>
            <p className="forms-dashboard-overline">Ringkasan</p>
            <h2>Komposisi Hasil</h2>
            <p>Pada halaman ini.</p>
          </div>
        </div>

        <div className="submissions-dashboard-breakdown-list">
          {hasParticipantType && (
            <div className="submissions-dashboard-breakdown-item">
              <div>
                <strong>Peserta Internal</strong>
                <span>{numberFormatter.format(internalCount)} kiriman</span>
              </div>
              <div className="submissions-dashboard-breakdown-meter" aria-hidden="true">
                <span style={{ width: `${itemsCount > 0 ? Math.max(10, Math.round((internalCount / itemsCount) * 100)) : 0}%` }} />
              </div>
            </div>
          )}

          {hasParticipantType && (
            <div className="submissions-dashboard-breakdown-item">
              <div>
                <strong>Peserta Eksternal</strong>
                <span>{numberFormatter.format(externalCount)} kiriman</span>
              </div>
              <div className="submissions-dashboard-breakdown-meter muted" aria-hidden="true">
                <span style={{ width: `${itemsCount > 0 ? Math.max(10, Math.round((externalCount / itemsCount) * 100)) : 0}%` }} />
              </div>
            </div>
          )}

          {hasQuiz && (
            <div className="submissions-dashboard-breakdown-item">
              <div>
                <strong>Kelulusan kuis</strong>
                <span>{passRate !== null ? `${passRate}% tingkat kelulusan` : 'Belum ada nilai'}</span>
              </div>
              <div className="submissions-dashboard-breakdown-meter accent" aria-hidden="true">
                <span style={{ width: `${passRate !== null ? Math.max(12, passRate) : 0}%` }} />
              </div>
            </div>
          )}
        </div>
      </article>

      <article className="forms-dashboard-highlight-card">
        <div className="forms-dashboard-highlight-copy">
          <p className="forms-dashboard-overline dark">Sorotan utama</p>
          <strong>{bestQuizPercentage !== null ? `${bestQuizPercentage}%` : numberFormatter.format(itemsCount)}</strong>
          <h3>{bestQuizSubmission ? 'Nilai Tertinggi' : 'Kiriman Aktif'}</h3>
          <p>
            {bestQuizSubmission
              ? `Kiriman terbaik memiliki skor ${bestQuizSubmission.meta.quiz?.score}/${bestQuizSubmission.meta.quiz?.maxScore} dan dikirim pada ${new Date(bestQuizSubmission.createdAt).toLocaleString('id-ID')}.`
              : 'Belum ada data kuis. Gunakan panel ini untuk memantau volume kiriman aktif.'}
          </p>
        </div>

        <dl className="forms-dashboard-highlight-list">
          <div>
            <dt>Halaman ini</dt>
            <dd>{numberFormatter.format(itemsCount)}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>{numberFormatter.format(totalItems)}</dd>
          </div>
          <div>
            <dt>Lulus</dt>
            <dd>{numberFormatter.format(passedQuizCount)}</dd>
          </div>
          <div>
            <dt>Rata-rata</dt>
            <dd>{averageQuizPercentage !== null ? `${averageQuizPercentage}%` : '-'}</dd>
          </div>
        </dl>
      </article>
    </section>
  )
}

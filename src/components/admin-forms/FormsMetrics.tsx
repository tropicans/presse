'use client'

import { numberFormatter, type AdminFormListItem } from '@/components/admin-forms/types'

interface ActivityBar {
  id: string
  title: string
  submissionCount: number
  barHeight: number
  isAccent: boolean
}

interface FormsStatsSectionProps {
  totalForms: number
  tableSummary: string
  filteredSubmissions: number
  filteredQuizFormsCount: number
  filteredQuizPassRate: number | null
  filteredPassedQuiz: number
  filteredQuizSubmissions: number
}

export function FormsStatsSection({
  totalForms,
  tableSummary,
  filteredSubmissions,
  filteredQuizFormsCount,
  filteredQuizPassRate,
  filteredPassedQuiz,
  filteredQuizSubmissions,
}: FormsStatsSectionProps) {
  return (
    <section className="forms-dashboard-stats" aria-label="Ringkasan dashboard">
      <article className="forms-dashboard-stat-card">
        <div className="forms-dashboard-stat-head">
          <span>Total Form</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
            <path d="M14 3v6h6" />
          </svg>
        </div>
        <strong>{numberFormatter.format(totalForms)}</strong>
        <small>{tableSummary}</small>
      </article>

      <article className="forms-dashboard-stat-card">
        <div className="forms-dashboard-stat-head">
          <span>Total Kiriman</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 2 11 13" />
            <path d="M22 2 15 22 11 13 2 9 22 2Z" />
          </svg>
        </div>
        <strong>{numberFormatter.format(filteredSubmissions)}</strong>
        <small>Berdasarkan filter saat ini.</small>
      </article>

      <article className="forms-dashboard-stat-card">
        <div className="forms-dashboard-stat-head">
          <span>Form Quiz</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9.09 9a3 3 0 1 1 5.82 1c0 2-3 3-3 3" />
            <path d="M12 17h.01" />
            <rect x="3" y="3" width="18" height="18" rx="2" />
          </svg>
        </div>
        <strong>{numberFormatter.format(filteredQuizFormsCount)}</strong>
        <small>Berdasarkan filter saat ini.</small>
      </article>

      <article className="forms-dashboard-stat-card">
        <div className="forms-dashboard-stat-head">
          <span>Pass Rate Quiz</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m3 17 6-6 4 4 8-8" />
            <path d="M14 7h7v7" />
          </svg>
        </div>
        <strong>{filteredQuizPassRate !== null ? `${filteredQuizPassRate}%` : '-'}</strong>
        <small>
          Berdasarkan filter saat ini: {numberFormatter.format(filteredPassedQuiz)} lulus dari{' '}
          {numberFormatter.format(filteredQuizSubmissions)} percobaan quiz.
        </small>
      </article>
    </section>
  )
}

interface FormsInsightsSectionProps {
  activityBars: ActivityBar[]
  leadingForm: AdminFormListItem | null
  leadingFormShare: number
  publishedCount: number
  draftCount: number
  archivedCount: number
  latestUpdatedForm: AdminFormListItem | null
}

export function FormsInsightsSection({
  activityBars,
  leadingForm,
  leadingFormShare,
  publishedCount,
  draftCount,
  archivedCount,
  latestUpdatedForm,
}: FormsInsightsSectionProps) {
  return (
    <section className="forms-dashboard-insights" id="forms-dashboard-insights">
      <article className="forms-dashboard-panel forms-dashboard-activity-panel">
        <div className="forms-dashboard-panel-header compact">
          <div>
            <p className="forms-dashboard-overline">Aktivitas Kiriman</p>
            <h2>Distribusi Kiriman per Form</h2>
            <p>Berdasarkan filter saat ini.</p>
          </div>
          <span className="forms-dashboard-panel-tag">Filter aktif</span>
        </div>

        {activityBars.length === 0 ? (
          <div className="forms-dashboard-empty-inline">
            Belum ada data kiriman yang bisa divisualisasikan.
          </div>
        ) : (
          <div className="forms-dashboard-activity-chart">
            {activityBars.map((item) => (
              <div key={item.id} className="forms-dashboard-activity-column">
                <div className="forms-dashboard-activity-track" aria-hidden="true">
                  <span
                    className={`forms-dashboard-activity-bar ${item.isAccent ? 'accent' : ''}`}
                    style={{ height: `${item.barHeight}%` }}
                  />
                </div>
                <span className="forms-dashboard-activity-value">
                  {numberFormatter.format(item.submissionCount)}
                </span>
                <span className="forms-dashboard-activity-label" title={item.title}>
                  {item.title}
                </span>
              </div>
            ))}
          </div>
        )}
      </article>

      <article className="forms-dashboard-highlight-card">
        <div className="forms-dashboard-highlight-copy">
          <p className="forms-dashboard-overline dark">Form Teraktif</p>
          <strong>{leadingForm ? numberFormatter.format(leadingForm.submissionCount) : '0'}</strong>
          <h3>{leadingForm?.title ?? 'Belum ada form aktif'}</h3>
          <p>
            {leadingForm
              ? `Menyumbang ${leadingFormShare}% dari total kiriman pada filter saat ini.`
              : 'Buat atau publikasikan form terlebih dahulu untuk melihat ringkasan aktivitas.'}
          </p>
        </div>

        <div className="forms-dashboard-highlight-meter" aria-hidden="true">
          <span style={{ width: `${Math.max(leadingFormShare, leadingForm ? 12 : 0)}%` }} />
        </div>

        <dl className="forms-dashboard-highlight-list">
          <div>
            <dt>Publik</dt>
            <dd>{numberFormatter.format(publishedCount)}</dd>
          </div>
          <div>
            <dt>Draft</dt>
            <dd>{numberFormatter.format(draftCount)}</dd>
          </div>
          <div>
            <dt>Arsip</dt>
            <dd>{numberFormatter.format(archivedCount)}</dd>
          </div>
          <div>
            <dt>Terbaru</dt>
            <dd>{latestUpdatedForm?.title ?? '-'}</dd>
          </div>
        </dl>
      </article>
    </section>
  )
}

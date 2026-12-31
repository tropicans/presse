'use client'

import MarkdownRenderer from '@/components/form-submissions/MarkdownRenderer'
import type { AiAnalysisRecord } from '@/components/form-submissions/types'

interface AiAnalysisTabProps {
  filteredItems: number
  loading: boolean
  aiAnalysis: AiAnalysisRecord | null
  loadingAnalysis: boolean
  generatingAnalysis: boolean
  analysisError: string | null
  onGenerate: () => void
}

export default function AiAnalysisTab({
  filteredItems,
  loading,
  aiAnalysis,
  loadingAnalysis,
  generatingAnalysis,
  analysisError,
  onGenerate,
}: AiAnalysisTabProps) {
  return (
    <div id="submissions-panel-ai" role="tabpanel" aria-labelledby="submissions-tab-ai" className="submissions-ai-analysis-container">
      <div className="submissions-ai-card">
        <div className="submissions-ai-header">
          <div className="submissions-ai-title-wrap">
            <div className="submissions-ai-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
            </div>
            <div>
              <h2 className="submissions-ai-title">Analisis Sentimen &amp; Kualitatif AI</h2>
              <p className="submissions-ai-subtitle">
                Ringkasan masukan, sentimen, dan pola jawaban berbasis model bahasa.
              </p>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={onGenerate}
              disabled={generatingAnalysis || loading}
              className="editorial-form-editor-primary-btn"
            >
              {generatingAnalysis ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  <span>Menganalisis ({filteredItems} Respon)...</span>
                </>
              ) : aiAnalysis ? (
                <span>Perbarui Analisis AI</span>
              ) : (
                <span>Mulai Analisis AI</span>
              )}
            </button>
          </div>
        </div>

        {aiAnalysis && (
          <div className="submissions-ai-meta-grid">
            <div className="submissions-ai-meta-item">
              <span className="submissions-ai-meta-label">Sampel Dianalisis</span>
              <strong className="submissions-ai-meta-value">{aiAnalysis.analyzedCount} Kiriman</strong>
            </div>
            <div className="submissions-ai-meta-item">
              <span className="submissions-ai-meta-label">Model AI</span>
              <strong className="submissions-ai-meta-value mono">{aiAnalysis.modelUsed}</strong>
            </div>
            <div className="submissions-ai-meta-item">
              <span className="submissions-ai-meta-label">Terakhir Diperbarui</span>
              <strong className="submissions-ai-meta-value">{new Date(aiAnalysis.updatedAt).toLocaleString('id-ID')}</strong>
            </div>
          </div>
        )}
      </div>

      {loadingAnalysis ? (
        <div className="submissions-ai-loading" aria-busy="true">
          <span className="spinner" aria-hidden="true" />
          <p>Memuat hasil analisis AI dari database...</p>
        </div>
      ) : analysisError ? (
        <div className="submissions-ai-error" role="alert">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>{analysisError}</span>
        </div>
      ) : aiAnalysis ? (
        <div className="submissions-ai-report">
          <MarkdownRenderer content={aiAnalysis.analysisText} />
        </div>
      ) : (
        <div className="submissions-ai-empty">
          <h3>Belum Ada Analisis AI</h3>
          <p>
            Hasil analisis kualitatif belum dibuat untuk formulir ini. Jalankan analisis untuk merangkum kiriman masuk.
          </p>
          <button
            type="button"
            onClick={onGenerate}
            disabled={generatingAnalysis || loading}
            className="editorial-form-editor-primary-btn"
          >
            {generatingAnalysis ? (
              <>
                <span className="spinner" aria-hidden="true" />
                <span>Menganalisis ({filteredItems} Respon)...</span>
              </>
            ) : (
              <span>Mulai Analisis AI Pertama</span>
            )}
          </button>
        </div>
      )}
    </div>
  )
}

'use client'

import type { EditablePage } from '@/components/form-editor/types'

interface StepFilterTabsProps {
  pages: EditablePage[]
  totalFields: number
  activeStepTab: string
  onSelectTab: (tabId: string) => void
  getStepFieldCount: (pageId: string) => number
}

export default function StepFilterTabs({
  pages,
  totalFields,
  activeStepTab,
  onSelectTab,
  getStepFieldCount,
}: StepFilterTabsProps) {
  if (pages.length <= 1) return null

  return (
    <div className="admin-step-tabs-container">
      <div
        className="admin-step-tabs"
        role="tablist"
        aria-label="Navigasi Langkah Formulir"
        onKeyDown={(e) => {
          const tabIds = ['all', ...pages.map((p) => p.id)]
          const currentIdx = tabIds.indexOf(activeStepTab)
          if (e.key === 'ArrowRight') {
            e.preventDefault()
            onSelectTab(tabIds[(currentIdx + 1) % tabIds.length])
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault()
            onSelectTab(tabIds[(currentIdx - 1 + tabIds.length) % tabIds.length])
          }
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeStepTab === 'all'}
          aria-controls="editor-fields-panel"
          className={`admin-step-tab ${activeStepTab === 'all' ? 'active' : ''}`}
          onClick={() => onSelectTab('all')}
        >
          <span>Semua Langkah</span>
          <span className="admin-step-tab-badge">{totalFields}</span>
        </button>
        {pages.map((page, index) => {
          const count = getStepFieldCount(page.id)
          const isActive = activeStepTab === page.id
          return (
            <button
              key={page.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls="editor-fields-panel"
              className={`admin-step-tab ${isActive ? 'active' : ''}`}
              onClick={() => onSelectTab(page.id)}
            >
              <span>{`Langkah ${index + 1}`}</span>
              <span
                className={`admin-step-tab-badge ${count === 0 ? 'empty' : ''}`}
                title={count === 0 ? 'Langkah ini belum memiliki field' : undefined}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

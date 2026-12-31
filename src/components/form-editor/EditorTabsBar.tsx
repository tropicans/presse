'use client'

import type { EditorTabId } from '@/components/form-editor/types'

export interface EditorTabItem {
  id: EditorTabId
  label: string
  count?: number
  errorCount?: number
  errorTitle?: string
}

interface EditorTabsBarProps {
  tabs: EditorTabItem[]
  activeTab: EditorTabId
  onSelectTab: (tabId: EditorTabId) => void
}

export default function EditorTabsBar({ tabs, activeTab, onSelectTab }: EditorTabsBarProps) {
  return (
    <div
      className="editorial-editor-tabs"
      role="tablist"
      aria-label="Bagian Editor Formulir"
      onKeyDown={(e) => {
        const currentIdx = tabs.findIndex((tab) => tab.id === activeTab)
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          onSelectTab(tabs[(currentIdx + 1) % tabs.length].id)
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault()
          onSelectTab(tabs[(currentIdx - 1 + tabs.length) % tabs.length].id)
        }
      }}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          aria-controls={`editor-tab-${tab.id}`}
          className={`editorial-editor-tab ${activeTab === tab.id ? 'active' : ''}`}
          onClick={() => onSelectTab(tab.id)}
        >
          <span>{tab.label}</span>
          {typeof tab.count === 'number' && (
            <span className="admin-step-tab-badge">{tab.count}</span>
          )}
          {tab.errorCount && tab.errorCount > 0 ? (
            <span className="admin-step-tab-badge error" title={tab.errorTitle}>
              {tab.errorCount}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  )
}

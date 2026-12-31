'use client'

import type React from 'react'

export default function MarkdownRenderer({ content }: { content: string }) {
  const lines = content.split('\n')
  const elements: React.ReactNode[] = []
  let listItems: string[] = []
  let inTable = false
  let tableRows: string[][] = []

  const parseInline = (text: string): React.ReactNode[] => {
    const parts = text.split(/\*\*([^*]+)\*\*/g)
    return parts.map((part, index) => {
      if (index % 2 === 1) {
        return <strong key={index}>{part}</strong>
      }
      const subparts = part.split(/`([^`]+)`/g)
      return subparts.map((subpart, subindex) => {
        if (subindex % 2 === 1) {
          return (
            <code key={subindex} className="md-code">
              {subpart}
            </code>
          )
        }
        return subpart
      })
    })
  }

  const flushList = (key: number) => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={`ul-${key}`} className="md-list">
          {listItems.map((item, idx) => (
            <li key={idx}>{parseInline(item)}</li>
          ))}
        </ul>
      )
      listItems = []
    }
  }

  const flushTable = (key: number) => {
    if (tableRows.length > 0) {
      const headers = tableRows[0]
      const dataRows = tableRows.slice(1).filter((row) => {
        return !row.every((cell) => cell.trim().match(/^:?-+:?$/))
      })

      elements.push(
        <div key={`table-container-${key}`} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                {headers.map((cell, idx) => (
                  <th key={idx}>{parseInline(cell.trim())}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dataRows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>{parseInline(cell.trim())}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      tableRows = []
      inTable = false
    }
  }

  let keyCounter = 0
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 1) {
      flushList(keyCounter++)
      inTable = true
      tableRows.push(trimmed.slice(1, -1).split('|'))
      continue
    } else if (inTable && !trimmed.startsWith('|')) {
      flushTable(keyCounter++)
    }

    if (trimmed.startsWith('# ')) {
      flushList(keyCounter++)
      elements.push(<h2 key={keyCounter++} className="md-h1">{parseInline(trimmed.slice(2))}</h2>)
    } else if (trimmed.startsWith('## ')) {
      flushList(keyCounter++)
      elements.push(<h3 key={keyCounter++} className="md-h2">{parseInline(trimmed.slice(3))}</h3>)
    } else if (trimmed.startsWith('### ')) {
      flushList(keyCounter++)
      elements.push(<h4 key={keyCounter++} className="md-h3">{parseInline(trimmed.slice(4))}</h4>)
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      listItems.push(trimmed.slice(2))
    } else if (trimmed.match(/^\d+\.\s/)) {
      flushList(keyCounter++)
      const match = trimmed.match(/^(\d+)\.\s(.*)/)
      if (match) {
        elements.push(
          <div key={keyCounter++} className="md-ordered-item">
            <span className="md-ordered-num">{match[1]}.</span>
            <span>{parseInline(match[2])}</span>
          </div>
        )
      }
    } else if (trimmed === '') {
      flushList(keyCounter++)
    } else {
      flushList(keyCounter++)
      elements.push(<p key={keyCounter++} className="md-p">{parseInline(line)}</p>)
    }
  }

  flushList(keyCounter++)
  flushTable(keyCounter++)

  return <div className="markdown-body">{elements}</div>
}

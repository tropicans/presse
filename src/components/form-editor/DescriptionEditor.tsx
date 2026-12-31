'use client'

import { useRef, useState } from 'react'
import FormDescription from '@/components/FormDescription'

interface DescriptionEditorProps {
  description: string
  onChange: (value: string) => void
}

export default function DescriptionEditor({ description, onChange }: DescriptionEditorProps) {
  const [descriptionTab, setDescriptionTab] = useState<'edit' | 'preview'>('edit')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const handleInsertFormatting = (format: 'bold' | 'list' | 'ordered') => {
    const textarea = textareaRef.current

    if (!textarea) {
      if (format === 'bold') {
        onChange(description + '**teks tebal**')
      } else if (format === 'list') {
        onChange(description + '\n- Poin ketentuan')
      } else {
        onChange(description + '\n1. Langkah pertama')
      }
      return
    }

    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selected = description.substring(start, end)

    let replacement = ''
    let newCursorPos = start

    if (format === 'bold') {
      if (selected) {
        replacement = `**${selected}**`
        newCursorPos = start + replacement.length
      } else {
        replacement = '**teks tebal**'
        newCursorPos = start + 2
      }
    } else if (format === 'list') {
      if (selected) {
        const lines = selected.split('\n')
        replacement = lines.map((line) => (line.startsWith('- ') ? line : `- ${line}`)).join('\n')
        newCursorPos = start + replacement.length
      } else {
        const needsNewlineBefore = start > 0 && description[start - 1] !== '\n'
        replacement = `${needsNewlineBefore ? '\n' : ''}- Poin ketentuan\n`
        newCursorPos = start + replacement.length
      }
    } else {
      if (selected) {
        const lines = selected.split('\n')
        replacement = lines
          .map((line, idx) => (line.match(/^\d+[.)]\s/) ? line : `${idx + 1}. ${line}`))
          .join('\n')
        newCursorPos = start + replacement.length
      } else {
        const needsNewlineBefore = start > 0 && description[start - 1] !== '\n'
        replacement = `${needsNewlineBefore ? '\n' : ''}1. Langkah ketentuan\n`
        newCursorPos = start + replacement.length
      }
    }

    onChange(description.substring(0, start) + replacement + description.substring(end))

    window.setTimeout(() => {
      textarea.focus()
      textarea.setSelectionRange(newCursorPos, newCursorPos)
    }, 0)
  }

  return (
    <div className="admin-builder-field admin-builder-description-field">
      <div className="admin-builder-description-header">
        <span className="admin-builder-field-label">Deskripsi</span>
        <div className="admin-builder-desc-actions">
          <div className="admin-builder-desc-toolbar" role="toolbar" aria-label="Format deskripsi">
            <button
              type="button"
              className="admin-desc-tool-btn"
              onClick={() => handleInsertFormatting('bold')}
              title="Teks Tebal (**teks**)"
            >
              <strong>B</strong>
            </button>
            <button
              type="button"
              className="admin-desc-tool-btn"
              onClick={() => handleInsertFormatting('list')}
              title="Daftar Poin (- poin)"
            >
              • List
            </button>
            <button
              type="button"
              className="admin-desc-tool-btn"
              onClick={() => handleInsertFormatting('ordered')}
              title="Daftar Nomor (1. poin)"
            >
              1. Angka
            </button>
          </div>
          <div className="admin-desc-tabs">
            <button
              type="button"
              className={`admin-desc-tab ${descriptionTab === 'edit' ? 'active' : ''}`}
              onClick={() => setDescriptionTab('edit')}
            >
              Tulis
            </button>
            <button
              type="button"
              className={`admin-desc-tab ${descriptionTab === 'preview' ? 'active' : ''}`}
              onClick={() => setDescriptionTab('preview')}
            >
              Pratinjau
            </button>
          </div>
        </div>
      </div>

      {descriptionTab === 'edit' ? (
        <>
          <textarea
            ref={textareaRef}
            value={description}
            onChange={(e) => onChange(e.target.value)}
            className="admin-builder-textarea admin-builder-description-textarea"
            rows={5}
            placeholder={`Contoh:\nFormulir ini digunakan untuk pendaftaran seleksi e-sport KORPRI.\n\nKetentuan:\n- Mobile Legends: tim 5-6 orang\n- eFootball: tim 2 orang\n\nPendaftaran dibuka sampai 19 Oktober 2026.`}
          />
          <p className="admin-builder-field-hint">
            Mendukung baris baru, daftar list (<code>-</code> atau <code>1.</code>), dan teks tebal (<code>**teks**</code>).
          </p>
        </>
      ) : (
        <div className="admin-builder-description-preview-box">
          <FormDescription
            description={description}
            fallback="Belum ada deskripsi yang ditulis."
            variant="admin"
          />
        </div>
      )}
    </div>
  )
}

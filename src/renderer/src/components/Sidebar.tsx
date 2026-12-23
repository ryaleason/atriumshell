import { useState } from 'react'
import type { TerminalConfig } from '../../../shared/types'
import { modKey } from '../constants'

export type Status = 'busy' | 'attention' | 'idle'

interface Props {
  terminals: TerminalConfig[]
  activeId: string | null
  status: Record<string, Status>
  exited: Record<string, number | undefined>
  onSelect: (id: string) => void
  onRename: (id: string, name: string) => void
  onEdit: (id: string) => void
  onClose: (id: string) => void
  onNew: () => void
  onReorder: (from: number, to: number) => void
}

export default function Sidebar(props: Props) {
  const { terminals, activeId, status, exited } = props
  const [renaming, setRenaming] = useState<string | null>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)

  const finishRename = (id: string, value: string): void => {
    const name = value.trim()
    if (name) props.onRename(id, name)
    setRenaming(null)
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">▚</span> AgentDeck
      </div>

      <div className="term-list">
        {terminals.map((t, i) => {
          const st = exited[t.id] !== undefined ? 'exited' : status[t.id] || 'idle'
          return (
            <div
              key={t.id}
              className={
                'term-item' +
                (t.id === activeId ? ' active' : '') +
                (dropIndex === i && dragIndex !== null && dragIndex !== i ? ' drop-target' : '')
              }
              style={{ '--accent': t.color } as React.CSSProperties}
              onClick={() => props.onSelect(t.id)}
              onDoubleClick={() => setRenaming(t.id)}
              draggable={renaming !== t.id}
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => {
                e.preventDefault()
                setDropIndex(i)
              }}
              onDragEnd={() => {
                setDragIndex(null)
                setDropIndex(null)
              }}
              onDrop={(e) => {
                e.preventDefault()
                if (dragIndex !== null && dragIndex !== i) props.onReorder(dragIndex, i)
                setDragIndex(null)
                setDropIndex(null)
              }}
              title={`${t.name}\n${t.cwd}${t.command ? '\n$ ' + t.command : ''}\n\nDouble-click to rename`}
            >
              <span className="term-icon">{t.icon}</span>
              <div className="term-text">
                {renaming === t.id ? (
                  <input
                    className="rename-input"
                    autoFocus
                    defaultValue={t.name}
                    onClick={(e) => e.stopPropagation()}
                    onBlur={(e) => finishRename(t.id, e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') finishRename(t.id, e.currentTarget.value)
                      if (e.key === 'Escape') setRenaming(null)
                    }}
                  />
                ) : (
                  <span className="term-name">{t.name}</span>
                )}
                <span className="term-sub">{t.command || t.cwd}</span>
              </div>
              <span className={'status-dot ' + st} title={statusLabel(st)} />
              {i < 9 && (
                <span className="term-key">
                  {modKey}
                  {i + 1}
                </span>
              )}
              <div className="term-actions">
                <button
                  title="Edit (F2)"
                  onClick={(e) => {
                    e.stopPropagation()
                    props.onEdit(t.id)
                  }}
                >
                  ✎
                </button>
                <button
                  title="Close"
                  onClick={(e) => {
                    e.stopPropagation()
                    props.onClose(t.id)
                  }}
                >
                  ✕
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <button className="new-btn" onClick={props.onNew}>
        <span>＋ New terminal</span>
        <kbd>{modKey}+Shift+T</kbd>
      </button>
    </aside>
  )
}

function statusLabel(st: string): string {
  switch (st) {
    case 'busy':
      return 'Working: printing output right now'
    case 'attention':
      return 'Finished while you were away'
    case 'exited':
      return 'Process exited'
    default:
      return 'Idle'
  }
}

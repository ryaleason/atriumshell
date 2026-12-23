import { useEffect, useState } from 'react'
import { Pencil, X } from 'lucide-react'
import type { TerminalConfig } from '../../../shared/types'
import { modKey } from '../constants'
import { Branch } from '../icons'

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
  onReorder: (from: number, to: number) => void
  onNew: () => void
  /** Short folder per terminal id. */
  places: Record<string, string>
  branches: Record<string, string | null | undefined>
  /** Last output line, for long-running commands such as dev servers. */
  lastLines: Record<string, string>
}

export default function Sidebar(props: Props) {
  const { terminals, activeId, status, exited } = props
  const [renaming, setRenaming] = useState<string | null>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const keysShown = useModifierHeld()

  const finishRename = (id: string, value: string): void => {
    const name = value.trim()
    if (name) props.onRename(id, name)
    setRenaming(null)
  }

  return (
    <aside className={'sidebar' + (keysShown ? ' show-keys' : '')}>

      <div className="term-list">
        {terminals.map((t, i) => {
          const st = exited[t.id] !== undefined ? 'exited' : status[t.id] || 'idle'
          const place = props.places[t.id] || ''
          const folder = place.split('/').pop() || place
          // The folder is noise when the terminal is already named after it.
          const showFolder = folder.toLowerCase() !== t.name.toLowerCase()
          const branch = props.branches[t.id]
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
                  <div className="term-head">
                    <span className="term-name">{t.name}</span>
                    <StatusTag st={st} />
                  </div>
                )}
                {(showFolder || branch) && (
                  <span className="term-sub">
                    {showFolder && <span className="term-folder">{folder}</span>}
                    {showFolder && branch && <span className="term-sep">·</span>}
                    {branch && <Branch name={branch} />}
                  </span>
                )}
                {props.lastLines[t.id] && <span className="term-last">{props.lastLines[t.id]}</span>}
              </div>
              {i < 9 && (
                <kbd className="term-key">
                  {modKey}
                  {i + 1}
                </kbd>
              )}
              <div className="term-actions">
                <button
                  title="Edit (F2)"
                  onClick={(e) => {
                    e.stopPropagation()
                    props.onEdit(t.id)
                  }}
                >
                  <Pencil size={13} />
                </button>
                <button
                  title="Close"
                  onClick={(e) => {
                    e.stopPropagation()
                    props.onClose(t.id)
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )
        })}
        {/* Clicking the empty space below the list opens the new-terminal dialog. */}
        <div className="term-list-filler" onClick={props.onNew} />
      </div>
    </aside>
  )
}

/** Small text tag for the states worth noticing; nothing when idle. */
function StatusTag({ st }: { st: string }) {
  if (st === 'idle') return null
  const text = st === 'busy' ? 'running' : st === 'attention' ? 'done' : 'exited'
  return (
    <span className={'status-tag ' + st} title={statusLabel(st)}>
      {st === 'busy' && <span className="status-pulse" />}
      {text}
    </span>
  )
}

/** True while Ctrl (Cmd on macOS) is held, to show the switch shortcuts only then. */
function useModifierHeld(): boolean {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    const update = (e: KeyboardEvent): void => setHeld(e.ctrlKey || e.metaKey)
    const clear = (): void => setHeld(false)
    window.addEventListener('keydown', update)
    window.addEventListener('keyup', update)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', update)
      window.removeEventListener('keyup', update)
      window.removeEventListener('blur', clear)
    }
  }, [])
  return held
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

import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Layers, Pencil, Plus, X } from 'lucide-react'
import type { TerminalGroup } from '../../../shared/types'

interface Props {
  groups: TerminalGroup[]
  activeGroupId: string | null
  /** Terminal count per group id, plus '' for all terminals. */
  counts: Record<string, number>
  onSelect: (groupId: string | null) => void
  onCreate: () => string
  onRename: (groupId: string, name: string) => void
  onDelete: (groupId: string) => void
}

/** The title-bar switcher between projects (groups of terminals). */
export default function GroupMenu(props: Props) {
  const { groups, activeGroupId, counts } = props
  const [open, setOpen] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) {
        setOpen(false)
        setRenaming(null)
      }
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !renaming) setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, renaming])

  const current = groups.find((g) => g.id === activeGroupId)

  const finishRename = (id: string, value: string): void => {
    const name = value.trim()
    if (name) props.onRename(id, name)
    setRenaming(null)
  }

  const pick = (id: string | null): void => {
    props.onSelect(id)
    setOpen(false)
  }

  return (
    <div className="group-menu" ref={ref}>
      <button className={'chip chip-btn' + (open ? ' on' : '')} onClick={() => setOpen((v) => !v)}>
        <Layers size={14} />
        <span className="chip-label">{current ? current.name : 'All terminals'}</span>
        <ChevronDown size={14} className="chip-caret" />
      </button>

      {open && (
        <div className="menu">
          <button className={'menu-item' + (!activeGroupId ? ' selected' : '')} onClick={() => pick(null)}>
            <span className="menu-check">{!activeGroupId && <Check size={14} />}</span>
            <span className="menu-label">All terminals</span>
            <span className="menu-count">{counts[''] ?? 0}</span>
          </button>

          {groups.length > 0 && <div className="menu-sep" />}

          {groups.map((g) => (
            <div
              key={g.id}
              className={'menu-item' + (g.id === activeGroupId ? ' selected' : '')}
              onClick={() => renaming !== g.id && pick(g.id)}
            >
              <span className="menu-check">{g.id === activeGroupId && <Check size={14} />}</span>
              {renaming === g.id ? (
                <input
                  className="rename-input"
                  autoFocus
                  defaultValue={g.name}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => finishRename(g.id, e.currentTarget.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Enter') finishRename(g.id, e.currentTarget.value)
                    if (e.key === 'Escape') setRenaming(null)
                  }}
                />
              ) : (
                <span className="menu-label">{g.name}</span>
              )}
              <span className="menu-count">{counts[g.id] ?? 0}</span>
              <span className="menu-actions">
                <button
                  title="Rename group"
                  onClick={(e) => {
                    e.stopPropagation()
                    setRenaming(g.id)
                  }}
                >
                  <Pencil size={12} />
                </button>
                <button
                  title="Delete group (its terminals stay, without a group)"
                  onClick={(e) => {
                    e.stopPropagation()
                    props.onDelete(g.id)
                  }}
                >
                  <X size={13} />
                </button>
              </span>
            </div>
          ))}

          <div className="menu-sep" />
          <button
            className="menu-item"
            onClick={() => {
              const id = props.onCreate()
              setRenaming(id)
            }}
          >
            <span className="menu-check">
              <Plus size={14} />
            </span>
            <span className="menu-label">New group</span>
          </button>
        </div>
      )}
    </div>
  )
}

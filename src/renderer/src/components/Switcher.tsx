import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import type { TerminalConfig } from '../../../shared/types'
import { Branch } from '../icons'

interface Props {
  terminals: TerminalConfig[]
  activeId: string | null
  places: Record<string, string>
  branches: Record<string, string | null | undefined>
  groupNames: Record<string, string>
  onPick: (id: string) => void
  onClose: () => void
}

/** Score how well the query matches: letters in order, earlier and closer is better. */
function score(query: string, text: string): number | null {
  const q = query.toLowerCase()
  const t = text.toLowerCase()
  if (!q) return 0
  const at = t.indexOf(q)
  if (at !== -1) return at === 0 ? 1000 : 500 - at
  let pos = 0
  let gaps = 0
  for (const ch of q) {
    const found = t.indexOf(ch, pos)
    if (found === -1) return null
    gaps += found - pos
    pos = found + 1
  }
  return 100 - gaps
}

/** Type part of a terminal's name, folder or group, then Enter to go there. */
export default function Switcher(props: Props) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  const results = useMemo(() => {
    const scored = props.terminals
      .map((t, order) => {
        const folder = (props.places[t.id] || '').split('/').pop() || ''
        const group = t.groupId ? props.groupNames[t.groupId] || '' : ''
        const best = Math.max(
          score(query, t.name) ?? -Infinity,
          (score(query, folder) ?? -Infinity) - 50,
          (score(query, group) ?? -Infinity) - 80
        )
        return { t, order, folder, group, best }
      })
      .filter((r) => r.best > -Infinity)
    if (query) scored.sort((a, b) => b.best - a.best || a.order - b.order)
    return scored
  }, [query, props.terminals, props.places, props.groupNames])

  useEffect(() => setIndex(0), [query])
  useEffect(() => {
    listRef.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index])

  const pick = (i: number): void => {
    const r = results[i]
    if (r) props.onPick(r.t.id)
  }

  return (
    <div className="modal-backdrop switcher-backdrop" onMouseDown={props.onClose}>
      <div className="switcher" onMouseDown={(e) => e.stopPropagation()}>
        <div className="switcher-input">
          <Search size={16} />
          <input
            autoFocus
            placeholder="Go to terminal…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) {
                e.preventDefault()
                setIndex((i) => Math.min(i + 1, results.length - 1))
              } else if (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) {
                e.preventDefault()
                setIndex((i) => Math.max(i - 1, 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                pick(index)
              } else if (e.key === 'Escape') {
                e.preventDefault()
                props.onClose()
              }
            }}
          />
        </div>
        <div className="switcher-list" ref={listRef}>
          {results.length === 0 && <div className="switcher-empty">No terminal matches</div>}
          {results.map((r, i) => {
            const branch = props.branches[r.t.id]
            return (
              <div
                key={r.t.id}
                className={'switcher-item' + (i === index ? ' selected' : '')}
                style={{ '--accent': r.t.color } as React.CSSProperties}
                onMouseMove={() => setIndex(i)}
                onClick={() => pick(i)}
              >
                <span className="switcher-name">{r.t.name}</span>
                <span className="switcher-sub">
                  {r.folder || '~'}
                  {branch && <Branch name={branch} />}
                </span>
                {r.group && <span className="switcher-group">{r.group}</span>}
                {r.t.id === props.activeId && <span className="switcher-here">here</span>}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import type { LayoutMode, TerminalConfig, ThemePref, Workspace } from '../../shared/types'
import { lastOutputAt, lastSavedAt, onTerminalExit, serializers, startedAt } from './bus'
import { PRESETS, modKey, newTerminal, withClaudeSession, type Preset } from './constants'
import { matchShortcut } from './shortcuts'
import { Columns2, LayoutGrid, PanelLeft, RotateCw, Rows2, Settings2, Sparkles, Square } from 'lucide-react'
import { IconTile } from './icons'
import Rail from './components/Rail'
import Sidebar, { type Status } from './components/Sidebar'
import TerminalView from './components/TerminalView'
import EditDialog from './components/EditDialog'

type DialogState = { mode: 'new'; initial: TerminalConfig } | { mode: 'edit'; initial: TerminalConfig }

const LAYOUTS: { mode: LayoutMode; label: string; Icon: typeof Square }[] = [
  { mode: 'single', label: 'One at a time', Icon: Square },
  { mode: 'grid', label: 'Grid', Icon: LayoutGrid },
  { mode: 'columns', label: 'Side by side', Icon: Columns2 },
  { mode: 'rows', label: 'Stacked', Icon: Rows2 }
]

/** Grid template for the multi-terminal layouts. */
function gridStyle(layout: LayoutMode, n: number): React.CSSProperties {
  if (layout === 'single' || n === 0) return {}
  let cols = 1
  let rows = 1
  if (layout === 'columns') cols = n
  else if (layout === 'rows') rows = n
  else {
    // At most 3 per row. Past two rows, rows keep half the height and the grid scrolls.
    cols = Math.min(n, GRID_MAX_COLUMNS)
    rows = Math.ceil(n / cols)
    if (rows > 2) {
      return {
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gridAutoRows: 'calc((100% - 18px) / 2)',
        overflowY: 'auto'
      }
    }
  }
  return {
    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`
  }
}

const GRID_MAX_COLUMNS = 3
const BUSY_WINDOW_MS = 1500
const STARTUP_GRACE_MS = 4000

export default function App() {
  const [loaded, setLoaded] = useState(false)
  const [terminals, setTerminals] = useState<TerminalConfig[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [generations, setGenerations] = useState<Record<string, number>>({})
  const [exited, setExited] = useState<Record<string, number | undefined>>({})
  const [status, setStatus] = useState<Record<string, Status>>({})
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [theme, setTheme] = useState<ThemePref>('system')
  const [layout, setLayout] = useState<LayoutMode>('single')
  const [sidebarHidden, setSidebarHidden] = useState(false)
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches
  )
  const dark = theme === 'dark' || (theme === 'system' && systemDark)

  const terminalsRef = useRef(terminals)
  terminalsRef.current = terminals
  const activeRef = useRef(activeId)
  activeRef.current = activeId
  const statusRef = useRef(status)
  statusRef.current = status

  // Load the saved workspace, or start with one shell.
  useEffect(() => {
    // xterm measures the font when a terminal opens, so wait for the bundled one.
    const fontsReady = Promise.all([
      document.fonts.load('13px "JetBrains Mono"'),
      document.fonts.load('bold 13px "JetBrains Mono"')
    ]).catch(() => undefined)
    Promise.all([window.api.loadWorkspace(), fontsReady]).then(([ws]) => {
      if (ws?.theme) setTheme(ws.theme)
      if (ws?.layout) setLayout(ws.layout)
      if (ws?.sidebarHidden) setSidebarHidden(true)
      if (ws && ws.terminals.length > 0) {
        setTerminals(ws.terminals.map(withClaudeSession))
        setActiveId(ws.terminals.some((t) => t.id === ws.activeId) ? ws.activeId : ws.terminals[0].id)
      } else if (!ws) {
        const first = newTerminal()
        setTerminals([first])
        setActiveId(first.id)
      }
      setLoaded(true)
    })
  }, [])

  // Save on every change, debounced.
  useEffect(() => {
    if (!loaded) return
    const ws: Workspace = { version: 1, terminals, activeId, theme, layout, sidebarHidden }
    const t = setTimeout(() => window.api.saveWorkspace(ws), 300)
    return () => clearTimeout(t)
  }, [loaded, terminals, activeId, theme, layout, sidebarHidden])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (): void => setSystemDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])

  // Keep each terminal's output on disk: every few seconds while it changes, and when closing.
  useEffect(() => {
    const SAVE_EVERY_MS = 5000
    const saveChanged = (): void => {
      for (const [id, dump] of serializers) {
        const out = lastOutputAt.get(id) ?? 0
        if (out > (lastSavedAt.get(id) ?? 0)) {
          lastSavedAt.set(id, Date.now())
          window.api.saveScrollback(id, dump())
        }
      }
    }
    const timer = setInterval(saveChanged, SAVE_EVERY_MS)
    const onUnload = (): void => {
      const items: [string, string][] = []
      for (const [id, dump] of serializers) items.push([id, dump()])
      window.api.saveAllScrollbackSync(items)
    }
    window.addEventListener('beforeunload', onUnload)
    return () => {
      clearInterval(timer)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [])

  useEffect(
    () => onTerminalExit((id, code) => setExited((e) => ({ ...e, [id]: code }))),
    []
  )

  // Busy = printed output in the last moment. Attention = stopped while you were elsewhere.
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now()
      const prev = statusRef.current
      const next: Record<string, Status> = {}
      let changed = false
      for (const t of terminalsRef.current) {
        const inGrace = now - (startedAt.get(t.id) ?? 0) < STARTUP_GRACE_MS
        const busy = !inGrace && now - (lastOutputAt.get(t.id) ?? 0) < BUSY_WINDOW_MS
        const away = t.id !== activeRef.current
        let s: Status = 'idle'
        if (busy) s = 'busy'
        else if (away && (prev[t.id] === 'busy' || prev[t.id] === 'attention')) s = 'attention'
        next[t.id] = s
        if (prev[t.id] !== s) changed = true
      }
      if (changed || Object.keys(prev).length !== Object.keys(next).length) setStatus(next)
    }, 500)
    return () => clearInterval(timer)
  }, [])

  const active = terminals.find((t) => t.id === activeId) ?? null

  useEffect(() => {
    document.title = active ? `${active.name} — AgentDeck` : 'AgentDeck'
  }, [active?.name])

  const select = useCallback((id: string) => {
    setActiveId(id)
    setStatus((s) => (s[id] === 'attention' ? { ...s, [id]: 'idle' } : s))
  }, [])

  const restart = useCallback((id: string) => {
    setExited((e) => ({ ...e, [id]: undefined }))
    setGenerations((g) => ({ ...g, [id]: (g[id] ?? 0) + 1 }))
  }, [])

  const update = (config: TerminalConfig): void =>
    setTerminals((ts) => ts.map((t) => (t.id === config.id ? config : t)))

  const openNew = useCallback((preset?: Preset) => {
    const current = terminalsRef.current.find((t) => t.id === activeRef.current)
    // Without a preset (the + button, shortcut or empty sidebar), start blank: a plain shell.
    const fromPreset = preset
      ? { name: preset.name, icon: preset.icon, color: preset.color, command: preset.command }
      : { name: 'Terminal' }
    setDialog({
      mode: 'new',
      initial: newTerminal({ ...fromPreset, cwd: current?.cwd ?? '~' })
    })
  }, [])

  const openEdit = useCallback((id: string) => {
    const t = terminalsRef.current.find((x) => x.id === id)
    if (t) setDialog({ mode: 'edit', initial: t })
  }, [])

  const close = (id: string): void => {
    const t = terminals.find((x) => x.id === id)
    if (!t) return
    if (exited[id] === undefined && !window.confirm(`Close "${t.name}"? Its running process will be stopped.`)) {
      return
    }
    const idx = terminals.findIndex((x) => x.id === id)
    const rest = terminals.filter((x) => x.id !== id)
    setTerminals(rest)
    if (activeId === id) setActiveId(rest[Math.min(idx, rest.length - 1)]?.id ?? null)
    lastOutputAt.delete(id)
    lastSavedAt.delete(id)
    startedAt.delete(id)
    window.api.deleteScrollback(id)
  }

  const reorder = (from: number, to: number): void =>
    setTerminals((ts) => {
      const next = [...ts]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })

  // App shortcuts, caught before the terminal sees them.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const action = matchShortcut(e)
      if (!action || dialog) return
      e.preventDefault()
      e.stopPropagation()
      const ts = terminalsRef.current
      const idx = ts.findIndex((t) => t.id === activeRef.current)
      switch (action.type) {
        case 'new':
          openNew()
          break
        case 'switch':
          if (ts[action.index]) select(ts[action.index].id)
          break
        case 'next':
          if (ts.length) select(ts[(idx + 1) % ts.length].id)
          break
        case 'prev':
          if (ts.length) select(ts[(idx - 1 + ts.length) % ts.length].id)
          break
        case 'edit':
          if (activeRef.current) openEdit(activeRef.current)
          break
        case 'layout':
          setLayout((l) => LAYOUTS[(LAYOUTS.findIndex((x) => x.mode === l) + 1) % LAYOUTS.length].mode)
          break
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [dialog, openNew, openEdit, select])

  const saveDialog = (config: TerminalConfig, restartAfter: boolean): void => {
    if (!dialog) return
    if (dialog.mode === 'new') {
      setTerminals((ts) => [...ts, withClaudeSession(config)])
      select(config.id)
    } else {
      // A conversation belongs to its folder: moving to another folder starts a new one.
      const moved = config.cwd !== dialog.initial.cwd
      update(withClaudeSession(moved ? { ...config, claudeSessionId: undefined } : config))
      if (restartAfter) restart(config.id)
    }
    setDialog(null)
  }

  if (!loaded) return <div className="app loading" />

  const activeStatus = active
    ? exited[active.id] !== undefined
      ? `Exited (${exited[active.id]})`
      : status[active.id] === 'busy'
        ? 'Working'
        : 'Ready'
    : ''

  return (
    <div className="app">
      <div className="backdrop" aria-hidden />
      <Rail onNew={() => openNew()} theme={theme} onTheme={setTheme} />

      <div className="card">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className={'icon-btn' + (sidebarHidden ? '' : ' on')}
              title={sidebarHidden ? 'Show terminal list' : 'Hide terminal list'}
              onClick={() => setSidebarHidden((v) => !v)}
            >
              <PanelLeft size={16} />
            </button>
            <div className="chip">
              <Sparkles size={14} />
              AgentDeck
            </div>
          </div>

          {active ? (
            <div className="topbar-center" style={{ '--accent': active.color } as React.CSSProperties}>
              <IconTile icon={active.icon} color={active.color} size="sm" />
              <span className="topbar-name">{active.name}</span>
              <span className={'pill-status' + (exited[active.id] !== undefined ? ' exited' : '')}>
                {activeStatus}
              </span>
            </div>
          ) : (
            <div className="topbar-center muted">No terminal open</div>
          )}

          <div className="topbar-actions">
            <div className="segmented" role="radiogroup" aria-label="Layout">
              {LAYOUTS.map(({ mode, label, Icon }) => (
                <button
                  key={mode}
                  role="radio"
                  aria-checked={layout === mode}
                  className={layout === mode ? 'on' : ''}
                  title={`${label} (${modKey}+Shift+L to cycle)`}
                  onClick={() => setLayout(mode)}
                >
                  <Icon size={15} />
                </button>
              ))}
            </div>
            {active && (
              <>
                <button className="ghost" onClick={() => openEdit(active.id)} title="Edit (F2)">
                  <Settings2 size={15} /> Edit
                </button>
                <button className="dark" onClick={() => restart(active.id)} title="Restart this terminal">
                  <RotateCw size={14} /> Restart
                </button>
              </>
            )}
          </div>
        </header>

        <div className="card-body">
          {terminals.length > 0 && !sidebarHidden && (
            <Sidebar
              terminals={terminals}
              activeId={activeId}
              status={status}
              exited={exited}
              onSelect={select}
              onRename={(id, name) => {
                const t = terminals.find((x) => x.id === id)
                if (t) update({ ...t, name, nameFromFolder: false })
              }}
              onEdit={openEdit}
              onClose={close}
              onReorder={reorder}
              onNew={() => openNew()}
            />
          )}

          <main className={'stage' + (layout === 'single' ? '' : ' multi')}>
            {active && layout === 'single' && (
              <div className="stage-meta" style={{ '--accent': active.color } as React.CSSProperties}>
                <span className="meta-path">{active.cwd}</span>
                {active.command && <code>$ {active.command}</code>}
              </div>
            )}
            <div className={'terminals layout-' + layout} style={gridStyle(layout, terminals.length)}>
              {terminals.map((t) => (
                <TerminalView
                  key={t.id}
                  config={t}
                  active={t.id === activeId}
                  generation={generations[t.id] ?? 0}
                  exitCode={exited[t.id]}
                  dark={dark}
                  status={exited[t.id] !== undefined ? 'exited' : status[t.id] || 'idle'}
                  onRestart={() => restart(t.id)}
                  onFocus={() => {
                    if (activeRef.current !== t.id) select(t.id)
                  }}
                  onMaximize={() => {
                    select(t.id)
                    setLayout('single')
                  }}
                />
              ))}
            </div>

            {terminals.length === 0 && (
              <div className="empty">
                <h1>
                  <span className="muted">Hi there,</span> ready to run
                  <br />
                  your agents?
                </h1>
                <div className="preset-cards">
                  {PRESETS.map((p) => (
                    <button key={p.label} className="preset-card" onClick={() => openNew(p)}>
                      <IconTile icon={p.icon} color={p.color} size="lg" />
                      <span className="preset-desc">{p.description}</span>
                      <span className="preset-caption">
                        {p.label} · {p.caption}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      {dialog && (
        <EditDialog
          mode={dialog.mode}
          initial={dialog.initial}
          onSave={saveDialog}
          onCancel={() => setDialog(null)}
        />
      )}
    </div>
  )
}

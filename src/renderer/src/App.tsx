import { useCallback, useEffect, useRef, useState } from 'react'
import type { TerminalConfig, ThemePref, Workspace } from '../../shared/types'
import { lastOutputAt, onTerminalExit, startedAt } from './bus'
import { PRESETS, newTerminal, type Preset } from './constants'
import { matchShortcut } from './shortcuts'
import { RotateCw, Settings2, Sparkles } from 'lucide-react'
import { IconTile } from './icons'
import Rail from './components/Rail'
import Sidebar, { type Status } from './components/Sidebar'
import TerminalView from './components/TerminalView'
import EditDialog from './components/EditDialog'

type DialogState = { mode: 'new'; initial: TerminalConfig } | { mode: 'edit'; initial: TerminalConfig }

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
      if (ws && ws.terminals.length > 0) {
        setTerminals(ws.terminals)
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
    const ws: Workspace = { version: 1, terminals, activeId, theme }
    const t = setTimeout(() => window.api.saveWorkspace(ws), 300)
    return () => clearTimeout(t)
  }, [loaded, terminals, activeId, theme])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (): void => setSystemDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])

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
    const p = preset ?? PRESETS[0]
    setDialog({
      mode: 'new',
      initial: newTerminal({
        name: p.name,
        icon: p.icon,
        color: p.color,
        command: p.command,
        cwd: current?.cwd ?? '~'
      })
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
    startedAt.delete(id)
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
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [dialog, openNew, openEdit, select])

  const saveDialog = (config: TerminalConfig, restartAfter: boolean): void => {
    if (!dialog) return
    if (dialog.mode === 'new') {
      setTerminals((ts) => [...ts, config])
      select(config.id)
    } else {
      update(config)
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
          <div className="chip">
            <Sparkles size={14} />
            AgentDeck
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
          {terminals.length > 0 && (
            <Sidebar
              terminals={terminals}
              activeId={activeId}
              status={status}
              exited={exited}
              onSelect={select}
              onRename={(id, name) => {
                const t = terminals.find((x) => x.id === id)
                if (t) update({ ...t, name })
              }}
              onEdit={openEdit}
              onClose={close}
              onReorder={reorder}
            />
          )}

          <main className="stage">
            {active && (
              <div className="stage-meta" style={{ '--accent': active.color } as React.CSSProperties}>
                <span className="meta-path">{active.cwd}</span>
                {active.command && <code>$ {active.command}</code>}
              </div>
            )}
            <div className="terminals">
              {terminals.map((t) => (
                <TerminalView
                  key={t.id}
                  config={t}
                  active={t.id === activeId}
                  generation={generations[t.id] ?? 0}
                  exitCode={exited[t.id]}
                  dark={dark}
                  onRestart={() => restart(t.id)}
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

import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  Account,
  LayoutMode,
  LayoutSizes,
  TerminalConfig,
  TerminalGroup,
  ThemePref,
  Workspace
} from '../../shared/types'
import {
  detectedUrls,
  lastOutputAt,
  lastSavedAt,
  lineReaders,
  onTerminalExit,
  onUrlsChange,
  serializers,
  startedAt
} from './bus'
import {
  PRESETS,
  isClaudeCommand,
  isMac,
  modKey,
  shortPath,
  newTerminal,
  withClaudeSession,
  type Preset
} from './constants'
import { matchShortcut } from './shortcuts'
import { Columns2, LayoutGrid, PanelLeft, RotateCw, Rows2, Settings2, Square } from 'lucide-react'
import { Branch, IconTile, PlainIcon } from './icons'
import Rail from './components/Rail'
import Sidebar from './components/Sidebar'
import TerminalView, { UrlButton } from './components/TerminalView'
import GroupMenu from './components/GroupMenu'
import Gutters from './components/Gutters'
import EditDialog from './components/EditDialog'
import Switcher from './components/Switcher'
import NameFlash from './components/NameFlash'
import UpdateButton from './components/UpdateButton'

type DialogState = { mode: 'new'; initial: TerminalConfig } | { mode: 'edit'; initial: TerminalConfig }

const LAYOUTS: { mode: LayoutMode; label: string; Icon: typeof Square }[] = [
  { mode: 'single', label: 'One at a time', Icon: Square },
  { mode: 'grid', label: 'Grid', Icon: LayoutGrid },
  { mode: 'columns', label: 'Side by side', Icon: Columns2 },
  { mode: 'rows', label: 'Stacked', Icon: Rows2 }
]

interface GridShape {
  cols: number
  rows: number
  /** Past two rows the grid scrolls and rows keep a fixed height. */
  fixedRows: boolean
}

function gridShape(layout: LayoutMode, n: number): GridShape {
  if (layout === 'columns') return { cols: Math.max(n, 1), rows: 1, fixedRows: false }
  if (layout === 'rows') return { cols: 1, rows: Math.max(n, 1), fixedRows: false }
  // Grid: at most 3 per row, and four as two by two rather than three and one.
  const cols = n === 4 ? 2 : Math.max(Math.min(n, GRID_MAX_COLUMNS), 1)
  const rows = Math.max(Math.ceil(n / cols), 1)
  return { cols, rows, fixedRows: rows > 2 }
}

/** Track list from dragged sizes, or equal tracks if they don't fit this shape. */
function tracks(count: number, custom: number[] | undefined): string {
  if (custom && custom.length === count) return custom.map((f) => `minmax(0, ${f}fr)`).join(' ')
  return `repeat(${count}, minmax(0, 1fr))`
}

/** Grid template for the multi-terminal layouts. */
function gridStyle(layout: LayoutMode, n: number, sizes: LayoutSizes | undefined): React.CSSProperties {
  if (layout === 'single' || n === 0) return {}
  const { cols, rows, fixedRows } = gridShape(layout, n)
  if (fixedRows) {
    return {
      gridTemplateColumns: tracks(cols, sizes?.cols),
      gridAutoRows: 'calc((100% - 18px) / 2)',
      overflowY: 'auto'
    }
  }
  return {
    gridTemplateColumns: tracks(cols, sizes?.cols),
    gridTemplateRows: tracks(rows, sizes?.rows)
  }
}

const GRID_MAX_COLUMNS = 3
const FONT_DEFAULT = 13
const FONT_MIN = 9
const FONT_MAX = 24

export default function App() {
  const [loaded, setLoaded] = useState(false)
  const [terminals, setTerminals] = useState<TerminalConfig[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [generations, setGenerations] = useState<Record<string, number>>({})
  const [exited, setExited] = useState<Record<string, number | undefined>>({})
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [theme, setTheme] = useState<ThemePref>('system')
  const [layout, setLayout] = useState<LayoutMode>('single')
  const [sidebarHidden, setSidebarHidden] = useState(false)
  const [groups, setGroups] = useState<TerminalGroup[]>([])
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null)
  const [sizes, setSizes] = useState<Partial<Record<LayoutMode, LayoutSizes>>>({})
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [home, setHome] = useState('')
  const [branches, setBranches] = useState<Record<string, string | null>>({})
  const [lastLines, setLastLines] = useState<Record<string, string>>({})
  const terminalsBoxRef = useRef<HTMLDivElement>(null)
  const [fontSize, setFontSize] = useState(FONT_DEFAULT)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [flash, setFlash] = useState<{ id: string; key: number } | null>(null)
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches
  )
  const dark = theme === 'dark' || (theme === 'system' && systemDark)

  const activeGroupIdRef = useRef<string | null>(null)
  const terminalsRef = useRef(terminals)
  terminalsRef.current = terminals
  const activeRef = useRef(activeId)
  activeRef.current = activeId
  activeGroupIdRef.current = activeGroupId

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
      if (ws?.groups) setGroups(ws.groups)
      if (ws?.sizes) setSizes(ws.sizes)
      if (ws?.accounts) setAccounts(ws.accounts)
      if (ws?.fontSize) setFontSize(Math.min(FONT_MAX, Math.max(FONT_MIN, ws.fontSize)))
      if (ws?.activeGroupId && ws.groups?.some((g) => g.id === ws.activeGroupId)) {
        setActiveGroupId(ws.activeGroupId)
      }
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
    // Incognito terminals are never saved: they are gone after a restart.
    const kept = terminals.filter((t) => t.account !== 'incognito')
    const ws: Workspace = {
      version: 1,
      terminals: kept,
      activeId: kept.some((t) => t.id === activeId) ? activeId : (kept[0]?.id ?? null),
      theme,
      layout,
      sidebarHidden,
      groups,
      activeGroupId,
      sizes,
      fontSize,
      accounts
    }
    const t = setTimeout(() => window.api.saveWorkspace(ws), 300)
    return () => clearTimeout(t)
  }, [loaded, terminals, activeId, theme, layout, sidebarHidden, groups, activeGroupId, sizes, fontSize, accounts])

  // Show the name big for a moment whenever you switch terminal (not on start).
  const flashedFor = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (!loaded) return
    if (flashedFor.current === undefined) {
      flashedFor.current = activeId
      return
    }
    if (activeId && activeId !== flashedFor.current) setFlash({ id: activeId, key: Date.now() })
    flashedFor.current = activeId
  }, [loaded, activeId])
  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), 1200)
    return () => clearTimeout(t)
  }, [flash])

  useEffect(() => onUrlsChange(() => setUrls(Object.fromEntries(detectedUrls))), [])

  useEffect(() => {
    window.api.appInfo().then((info) => setHome(info.home))
  }, [])

  // Git branch per folder, refreshed every few seconds (a checkout changes it).
  const cwdKey = [...new Set(terminals.map((t) => t.cwd))].join('\n')
  useEffect(() => {
    if (!cwdKey) return
    const cwds = cwdKey.split('\n')
    let stop = false
    const refresh = (): void => {
      window.api.gitBranches(cwds).then((b) => {
        if (stop) return
        setBranches((prev) => (JSON.stringify(prev) === JSON.stringify(b) ? prev : b))
      })
    }
    refresh()
    const timer = setInterval(refresh, 4000)
    return () => {
      stop = true
      clearInterval(timer)
    }
  }, [cwdKey])

  // Last output line of long-running commands (dev servers, watchers), not of shells or agents.
  useEffect(() => {
    const timer = setInterval(async () => {
      // Only while the command still runs: at a shell prompt the last line is just the prompt.
      const fg = await window.api.foreground()
      const next: Record<string, string> = {}
      for (const t of terminalsRef.current) {
        if (!t.command || isClaudeCommand(t.command) || !fg[t.id]) continue
        const line = lineReaders.get(t.id)?.()
        if (line) next[t.id] = line
      }
      setLastLines((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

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
    const SAVE_EVERY_MS = 2000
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

  const active = terminals.find((t) => t.id === activeId) ?? null
  const visible = activeGroupId ? terminals.filter((t) => t.groupId === activeGroupId) : terminals
  const visibleRef = useRef(visible)
  visibleRef.current = visible

  useEffect(() => {
    document.title = active ? `${active.name} — Atriumshell` : 'Atriumshell'
  }, [active?.name])

  const select = useCallback((id: string) => {
    // A terminal outside the group being shown: switch to a view that has it.
    const t = terminalsRef.current.find((x) => x.id === id)
    setActiveGroupId((g) => (g && t && t.groupId !== g ? null : g))
    setActiveId(id)
  }, [])
  const selectRef = useRef(select)
  selectRef.current = select

  const selectGroup = (groupId: string | null): void => {
    setActiveGroupId(groupId)
    const inGroup = groupId ? terminals.filter((t) => t.groupId === groupId) : terminals
    if (!inGroup.some((t) => t.id === activeId)) setActiveId(inGroup[0]?.id ?? null)
  }

  const createGroup = (): string => {
    const id = crypto.randomUUID()
    setGroups((gs) => [...gs, { id, name: `Group ${gs.length + 1}` }])
    selectGroup(id)
    return id
  }

  const deleteGroup = (groupId: string): void => {
    setGroups((gs) => gs.filter((g) => g.id !== groupId))
    setTerminals((ts) => ts.map((t) => (t.groupId === groupId ? { ...t, groupId: undefined } : t)))
    if (activeGroupId === groupId) setActiveGroupId(null)
  }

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
      initial: newTerminal({
        ...fromPreset,
        cwd: current?.cwd ?? '~',
        groupId: activeGroupIdRef.current ?? undefined
      })
    })
  }, [])

  /** A throwaway terminal in the current folder: its own AI sign-ins, nothing saved. */
  const openIncognito = useCallback(() => {
    const current = terminalsRef.current.find((t) => t.id === activeRef.current)
    const t = newTerminal({
      name: 'Incognito',
      color: '#6b7280',
      cwd: current?.cwd ?? '~',
      account: 'incognito',
      groupId: activeGroupIdRef.current ?? undefined
    })
    setTerminals((ts) => [...ts, t])
    setActiveId(t.id)
  }, [])

  const createAccount = (name: string): Account => {
    const account = { id: crypto.randomUUID(), name }
    setAccounts((as) => [...as, account])
    return account
  }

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
    const idx = visible.findIndex((x) => x.id === id)
    const rest = terminals.filter((x) => x.id !== id)
    const restVisible = visible.filter((x) => x.id !== id)
    setTerminals(rest)
    if (activeId === id) setActiveId(restVisible[Math.min(idx, restVisible.length - 1)]?.id ?? null)
    lastOutputAt.delete(id)
    lastSavedAt.delete(id)
    startedAt.delete(id)
    window.api.deleteScrollback(id)
    if (t.account === 'incognito') window.api.forgetIncognito(id)
  }

  /** Indexes are in the visible list; the move happens in the full list. */
  const reorder = (from: number, to: number): void => {
    const fromId = visible[from]?.id
    const toId = visible[to]?.id
    if (!fromId || !toId) return
    setTerminals((ts) => {
      const next = [...ts]
      const [moved] = next.splice(next.findIndex((t) => t.id === fromId), 1)
      next.splice(next.findIndex((t) => t.id === toId) + (from < to ? 1 : 0), 0, moved)
      return next
    })
  }

  // App shortcuts, caught before the terminal sees them.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const action = matchShortcut(e)
      if (!action || dialog) return
      if (switcherOpen && action.type !== 'switcher') return
      e.preventDefault()
      e.stopPropagation()
      const ts = visibleRef.current
      const idx = ts.findIndex((t) => t.id === activeRef.current)
      switch (action.type) {
        case 'new':
          openNew()
          break
        case 'incognito':
          openIncognito()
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
        case 'switcher':
          setSwitcherOpen((o) => !o)
          break
        case 'zoom':
          setFontSize((f) =>
            action.step === 0 ? FONT_DEFAULT : Math.min(FONT_MAX, Math.max(FONT_MIN, f + action.step))
          )
          break
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [dialog, switcherOpen, openNew, openIncognito, openEdit, select])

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

  const groupCounts: Record<string, number> = { '': terminals.length }
  for (const t of terminals) if (t.groupId) groupCounts[t.groupId] = (groupCounts[t.groupId] ?? 0) + 1
  const shape = gridShape(layout, visible.length)
  const places: Record<string, string> = {}
  const branchOf: Record<string, string | null | undefined> = {}
  for (const t of terminals) {
    places[t.id] = shortPath(t.cwd, home)
    branchOf[t.id] = branches[t.cwd]
  }
  // The number shown on each card is the Ctrl+N that switches to it.
  const visibleIndex: Record<string, number | undefined> = {}
  visible.forEach((t, i) => {
    if (i < 9) visibleIndex[t.id] = i + 1
  })
  const accountName = Object.fromEntries(accounts.map((a) => [a.id, a.name]))
  const accountLabels: Record<string, string> = {}
  for (const t of terminals) {
    if (t.account === 'incognito') accountLabels[t.id] = 'incognito'
    else if (t.account) accountLabels[t.id] = accountName[t.account] ?? 'other account'
  }
  const showUrl = (t: TerminalConfig): string | undefined =>
    isClaudeCommand(t.command) ? undefined : urls[t.id]


  return (
    <div className="app">
      <div className="backdrop" aria-hidden />
      <Rail onNew={() => openNew()} onNewIncognito={openIncognito} theme={theme} onTheme={setTheme} />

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
            <GroupMenu
              groups={groups}
              activeGroupId={activeGroupId}
              counts={groupCounts}
              onSelect={selectGroup}
              onCreate={createGroup}
              onRename={(id, name) =>
                setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, name } : g)))
              }
              onDelete={deleteGroup}
            />
            <UpdateButton />
          </div>

          {active ? (
            <div className="topbar-center" style={{ '--accent': active.color } as React.CSSProperties}>
              <PlainIcon icon={active.icon} color={active.color} size={16} />
              <button
                className="topbar-name"
                title={`Go to another terminal (${isMac ? '⌘K' : 'Ctrl+Shift+K'})`}
                onClick={() => setSwitcherOpen(true)}
              >
                {active.name}
              </button>
              {exited[active.id] !== undefined && (
                <span className="pill-status exited">Exited ({exited[active.id]})</span>
              )}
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
          {visible.length > 0 && !sidebarHidden && (
            <Sidebar
              terminals={visible}
              activeId={activeId}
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
              places={places}
              branches={branchOf}
              lastLines={lastLines}
              accountLabels={accountLabels}
            />
          )}

          <main className={'stage' + (layout === 'single' ? '' : ' multi')}>
            {active && layout === 'single' && (
              <div className="stage-meta" style={{ '--accent': active.color } as React.CSSProperties}>
                <span className="meta-path">{places[active.id]}</span>
                {branchOf[active.id] && <Branch name={branchOf[active.id]!} />}
                {active.command && <code>$ {active.command}</code>}
                {showUrl(active) && <UrlButton url={showUrl(active)!} />}
              </div>
            )}
            <div
              ref={terminalsBoxRef}
              className={'terminals layout-' + layout}
              style={gridStyle(layout, visible.length, sizes[layout])}
            >
              {terminals.map((t) => (
                <TerminalView
                  key={t.id}
                  config={t}
                  active={t.id === activeId}
                  generation={generations[t.id] ?? 0}
                  exitCode={exited[t.id]}
                  dark={dark}
                  fontSize={fontSize}
                  accountLabel={accountLabels[t.id]}
                  number={visibleIndex[t.id]}
                  multi={layout !== 'single'}
                  onRestart={() => restart(t.id)}
                  onFocus={() => {
                    if (activeRef.current !== t.id) select(t.id)
                  }}
                  onMaximize={() => {
                    select(t.id)
                    setLayout('single')
                  }}
                  hidden={!!activeGroupId && t.groupId !== activeGroupId}
                  url={showUrl(t)}
                  place={places[t.id]}
                  branch={branchOf[t.id]}
                />
              ))}
              {layout !== 'single' && visible.length > 1 && (
                <Gutters
                  containerRef={terminalsBoxRef}
                  cols={shape.cols}
                  rows={shape.rows}
                  fixedRows={shape.fixedRows}
                  version={`${layout}:${visible.map((t) => t.id).join()}:${JSON.stringify(sizes[layout])}:${sidebarHidden}`}
                  onResize={(axis, s) =>
                    setSizes((all) => ({ ...all, [layout]: { ...all[layout], [axis]: s } }))
                  }
                  onReset={(axis) =>
                    setSizes((all) => ({ ...all, [layout]: { ...all[layout], [axis]: undefined } }))
                  }
                />
              )}
            </div>

            {visible.length === 0 && (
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
            {flash && terminals.some((t) => t.id === flash.id) && (
              <NameFlash terminal={terminals.find((t) => t.id === flash.id)!} flashKey={flash.key} />
            )}
          </main>
        </div>
      </div>

      {switcherOpen && (
        <Switcher
          terminals={terminals}
          activeId={activeId}
          places={places}
          branches={branchOf}
          groupNames={Object.fromEntries(groups.map((g) => [g.id, g.name]))}
          onPick={(id) => {
            setSwitcherOpen(false)
            select(id)
          }}
          onClose={() => {
            setSwitcherOpen(false)
            if (activeRef.current) document.querySelector<HTMLElement>('.terminal-pane.active textarea')?.focus()
          }}
        />
      )}

      {dialog && (
        <EditDialog
          mode={dialog.mode}
          initial={dialog.initial}
          groups={groups}
          accounts={accounts}
          onCreateAccount={createAccount}
          onSave={saveDialog}
          onCancel={() => setDialog(null)}
        />
      )}
    </div>
  )
}

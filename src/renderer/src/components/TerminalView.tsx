import { useEffect, useRef } from 'react'
import { Terminal, type ITheme } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { SerializeAddon } from '@xterm/addon-serialize'
import type { TerminalConfig } from '../../../shared/types'
import { clearDetectedUrl, lineReaders, onTerminalData, serializers, startedAt } from '../bus'
import { matchShortcut } from '../shortcuts'
import { ExternalLink, Maximize2 } from 'lucide-react'
import { AccountTag, Branch } from '../icons'
import { isClaudeCommand, isMac } from '../constants'

interface Props {
  config: TerminalConfig
  active: boolean
  /** Bumped to restart the process with a fresh terminal. */
  generation: number
  exitCode: number | undefined
  /** 'incognito' or a saved account's name; missing for the main account. */
  accountLabel?: string
  /** Its Ctrl+N number in the visible list, 1 to 9. */
  number?: number
  /** Several terminals are on screen at once. */
  multi?: boolean
  dark: boolean
  /** Text size in pixels. */
  fontSize: number
  onRestart: () => void
  onFocus: () => void
  /** Show only this terminal (single layout). */
  onMaximize: () => void
  /** Not in the group being shown: keep running, but take no space. */
  hidden: boolean
  /** Local server address this terminal printed, if any. */
  url?: string
  /** Short folder and git branch, shown in the card header. */
  place: string
  branch?: string | null
}

const LIGHT_ANSI: ITheme = {
  // Close to GitHub Light, so text stays readable on white.
  black: '#1f2330',
  red: '#d1242f',
  green: '#1a7f37',
  yellow: '#9a6700',
  blue: '#0969da',
  magenta: '#8250df',
  cyan: '#1b7c83',
  white: '#6e7781',
  brightBlack: '#57606a',
  brightRed: '#a40e26',
  brightGreen: '#2da44e',
  brightYellow: '#bf8700',
  brightBlue: '#218bff',
  brightMagenta: '#a475f9',
  brightCyan: '#3192aa',
  brightWhite: '#8c959f'
}

const DARK_ANSI: ITheme = {
  black: '#2a2e3d',
  red: '#f87171',
  green: '#4ade80',
  yellow: '#facc15',
  blue: '#60a5fa',
  magenta: '#c084fc',
  cyan: '#22d3ee',
  white: '#d4d7e1',
  brightBlack: '#6b7280',
  brightRed: '#fca5a5',
  brightGreen: '#86efac',
  brightYellow: '#fde047',
  brightBlue: '#93c5fd',
  brightMagenta: '#d8b4fe',
  brightCyan: '#67e8f9',
  brightWhite: '#ffffff'
}

function themeFor(color: string, dark: boolean): ITheme {
  const bg = dark ? '#14161f' : '#ffffff'
  return {
    ...(dark ? DARK_ANSI : LIGHT_ANSI),
    background: bg,
    foreground: dark ? '#e8eaf2' : '#1f2330',
    cursor: color,
    cursorAccent: bg,
    selectionBackground: color + (dark ? '55' : '33')
  }
}

export default function TerminalView(props: Props) {
  const { config, active, generation, exitCode, dark, fontSize } = props
  const onRestart = props.onRestart
  const elRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const configRef = useRef(config)
  configRef.current = config
  const exitedRef = useRef(false)
  exitedRef.current = exitCode !== undefined
  const darkRef = useRef(dark)
  darkRef.current = dark
  const fontSizeRef = useRef(fontSize)
  fontSizeRef.current = fontSize
  const restartRef = useRef(onRestart)
  restartRef.current = onRestart

  const safeFit = (): void => {
    const el = elRef.current
    if (!el || el.offsetWidth === 0 || el.offsetHeight === 0) return
    try {
      fitRef.current?.fit()
    } catch {
      // Not laid out yet.
    }
  }

  // Create the terminal and its process. Runs again on restart.
  useEffect(() => {
    const el = elRef.current!
    const c = configRef.current
    const id = c.id

    const term = new Terminal({
      fontFamily:
        '"JetBrainsMono Nerd Font", "JetBrainsMono NF", "JetBrains Mono", "Symbols Nerd Font Mono", Menlo, Consolas, monospace',
      fontSize: fontSizeRef.current,
      lineHeight: 1.2,
      cursorBlink: true,
      scrollback: 10000,
      allowProposedApi: true,
      theme: themeFor(c.color, darkRef.current)
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.loadAddon(new WebLinksAddon((_e, uri) => window.open(uri)))
    const serializer = new SerializeAddon()
    term.loadAddon(serializer)
    lineReaders.set(id, () => {
      // The last non-empty line above or at the cursor, e.g. "✓ built in 1.2s".
      const buf = term.buffer.active
      for (let y = buf.baseY + buf.cursorY; y >= Math.max(0, buf.baseY + buf.cursorY - 30); y--) {
        if (!buf.getLine(y)?.translateToString(true).trim()) continue
        // A long line wraps over several rows: start from its first row and join them.
        let start = y
        while (start > 0 && buf.getLine(start)?.isWrapped) start--
        let text = ''
        for (let r = start; r <= y; r++) text += buf.getLine(r)?.translateToString(r === y) ?? ''
        return text.trim().slice(0, 120)
      }
      return ''
    })
    // Incognito terminals keep nothing: their output is never saved.
    if (c.account !== 'incognito') {
      serializers.set(id, () =>
        serializer.serialize({ scrollback: 2000, excludeAltBuffer: true, excludeModes: true })
      )
    }
    term.open(el)
    termRef.current = term
    fitRef.current = fit
    safeFit()

    term.attachCustomKeyEventHandler((e) => {
      if (matchShortcut(e)) return false
      if (e.type !== 'keydown') return true
      const copyPasteMod = isMac ? e.metaKey : e.ctrlKey && e.shiftKey
      if (copyPasteMod && e.code === 'KeyC') {
        if (term.hasSelection()) window.api.writeClipboard(term.getSelection())
        return false
      }
      if (copyPasteMod && e.code === 'KeyV') {
        e.preventDefault()
        window.api.readClipboard().then((text) => term.paste(text))
        return false
      }
      return true
    })

    const offData = onTerminalData(id, (data) => term.write(data))
    const inputSub = term.onData((data) => {
      if (exitedRef.current) {
        if (data === '\r') restartRef.current()
        return
      }
      window.api.write(id, data)
    })
    const resizeSub = term.onResize(({ cols, rows }) => window.api.resize(id, cols, rows))

    let disposed = false
    startedAt.set(id, Date.now())
    clearDetectedUrl(id)

    // On the first start after Atriumshell opens, show what this terminal printed last time.
    // Claude terminals are skipped: resuming the conversation shows its history itself.
    const restore =
      generation === 0 && !isClaudeCommand(c.command) && c.account !== 'incognito'
        ? window.api.loadScrollback(id)
        : Promise.resolve(null)

    restore
      .then((saved) => {
        if (disposed) return null
        if (saved && saved.trim()) {
          term.write(saved)
          term.write('\r\n\x1b[2m──── restored from your last session ────\x1b[0m\r\n')
        }
        return window.api.spawn({
          id,
          cwd: c.cwd,
          command: c.command,
          cols: term.cols,
          rows: term.rows,
          claudeSessionId: c.claudeSessionId,
          account: c.account
        })
      })
      .then((res) => {
        if (!res) return
        if (disposed) return
        if (!res.ok) {
          term.write(`\r\n\x1b[31m[atriumshell] Could not start the shell: ${res.error}\x1b[0m\r\n`)
        } else if (res.cwdFallback) {
          term.write(
            `\x1b[33m[atriumshell] Folder "${c.cwd}" was not found, opened ${res.cwd} instead.\x1b[0m\r\n`
          )
        }
      })

    const ro = new ResizeObserver(() => requestAnimationFrame(safeFit))
    ro.observe(el)

    return () => {
      disposed = true
      if (serializers.get(id)) serializers.delete(id)
      lineReaders.delete(id)
      ro.disconnect()
      offData()
      inputSub.dispose()
      resizeSub.dispose()
      window.api.kill(id)
      term.dispose()
      termRef.current = null
      fitRef.current = null
    }
  }, [generation])

  useEffect(() => {
    if (termRef.current) termRef.current.options.theme = themeFor(config.color, dark)
  }, [config.color, dark])

  useEffect(() => {
    const term = termRef.current
    if (!term || term.options.fontSize === fontSize) return
    term.options.fontSize = fontSize
    safeFit()
  }, [fontSize])

  useEffect(() => {
    if (exitCode === undefined) return
    termRef.current?.write(
      `\r\n\x1b[90m[process exited with code ${exitCode}] Press Enter to restart.\x1b[0m\r\n`
    )
  }, [exitCode])

  useEffect(() => {
    if (!active) return
    requestAnimationFrame(() => {
      // In a scrolling grid, bring the card into view.
      elRef.current?.closest('.terminal-pane')?.scrollIntoView({ block: 'nearest' })
      safeFit()
      termRef.current?.focus()
    })
  }, [active])

  return (
    <div
      className={'terminal-pane' + (active ? ' active' : '') + (props.hidden ? ' off' : '')}
      style={{ '--accent': config.color } as React.CSSProperties}
      onMouseDownCapture={props.onFocus}
    >
      {/* Shown only when several terminals are visible at once. */}
      <div className="pane-header" onDoubleClick={props.multi ? props.onMaximize : undefined}>
        {props.number !== undefined && <span className="pane-num">{props.number}</span>}
        <span className="pane-name">{config.name}</span>
        {props.accountLabel && <AccountTag label={props.accountLabel} />}
        <span className="pane-sub">
          {props.place}
          {props.branch && <Branch name={props.branch} />}
        </span>
        {props.url && <UrlButton url={props.url} compact />}
        {props.multi && (
          <button className="pane-btn" title="Show only this terminal" onClick={props.onMaximize}>
            <Maximize2 size={13} />
          </button>
        )}
      </div>
      <div className="terminal-host-wrap">
        <div className="terminal-host" ref={elRef} />
      </div>
    </div>
  )
}

/** A pill that opens the terminal's local server in the browser. */
export function UrlButton({ url, compact }: { url: string; compact?: boolean }) {
  const full = url.replace(/^https?:\/\//, '').replace(/\/$/, '')
  // In a small card, the port says enough: ":5173".
  const port = full.match(/:(\d+)/)?.[0]
  const label = compact && port ? port : full
  return (
    <button
      className="url-pill"
      title={`Open ${url} in your browser`}
      onClick={(e) => {
        e.stopPropagation()
        window.open(url)
      }}
    >
      {label}
      <ExternalLink size={11} />
    </button>
  )
}

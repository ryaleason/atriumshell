import { useEffect, useRef } from 'react'
import { Terminal, type ITheme } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import type { TerminalConfig } from '../../../shared/types'
import { onTerminalData, startedAt } from '../bus'
import { matchShortcut } from '../shortcuts'
import { isMac } from '../constants'

interface Props {
  config: TerminalConfig
  active: boolean
  /** Bumped to restart the process with a fresh terminal. */
  generation: number
  exitCode: number | undefined
  onRestart: () => void
}

function themeFor(color: string): ITheme {
  return {
    background: '#0d0f14',
    foreground: '#e5e7eb',
    cursor: color,
    cursorAccent: '#0d0f14',
    selectionBackground: color + '55',
    black: '#1f2430',
    red: '#f87171',
    green: '#4ade80',
    yellow: '#facc15',
    blue: '#60a5fa',
    magenta: '#c084fc',
    cyan: '#22d3ee',
    white: '#e5e7eb',
    brightBlack: '#6b7280',
    brightRed: '#fca5a5',
    brightGreen: '#86efac',
    brightYellow: '#fde047',
    brightBlue: '#93c5fd',
    brightMagenta: '#d8b4fe',
    brightCyan: '#67e8f9',
    brightWhite: '#ffffff'
  }
}

export default function TerminalView({ config, active, generation, exitCode, onRestart }: Props) {
  const elRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const configRef = useRef(config)
  configRef.current = config
  const exitedRef = useRef(false)
  exitedRef.current = exitCode !== undefined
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
      fontFamily: '"JetBrains Mono", "Fira Code", "Cascadia Code", Menlo, Consolas, monospace',
      fontSize: 13,
      lineHeight: 1.15,
      cursorBlink: true,
      scrollback: 10000,
      allowProposedApi: true,
      theme: themeFor(c.color)
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.loadAddon(new WebLinksAddon((_e, uri) => window.open(uri)))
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
    window.api
      .spawn({ id, cwd: c.cwd, command: c.command, cols: term.cols, rows: term.rows })
      .then((res) => {
        if (disposed) return
        if (!res.ok) {
          term.write(`\r\n\x1b[31m[agentdeck] Could not start the shell: ${res.error}\x1b[0m\r\n`)
        } else if (res.cwdFallback) {
          term.write(
            `\x1b[33m[agentdeck] Folder "${c.cwd}" was not found, opened ${res.cwd} instead.\x1b[0m\r\n`
          )
        }
      })

    const ro = new ResizeObserver(() => requestAnimationFrame(safeFit))
    ro.observe(el)

    return () => {
      disposed = true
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
    if (termRef.current) termRef.current.options.theme = themeFor(config.color)
  }, [config.color])

  useEffect(() => {
    if (exitCode === undefined) return
    termRef.current?.write(
      `\r\n\x1b[90m[process exited with code ${exitCode}] Press Enter to restart.\x1b[0m\r\n`
    )
  }, [exitCode])

  useEffect(() => {
    if (!active) return
    requestAnimationFrame(() => {
      safeFit()
      termRef.current?.focus()
    })
  }, [active])

  return (
    <div
      className={'terminal-pane' + (active ? ' active' : '')}
      style={{ '--accent': config.color } as React.CSSProperties}
    >
      <div className="terminal-host" ref={elRef} />
    </div>
  )
}

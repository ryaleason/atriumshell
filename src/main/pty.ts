import * as pty from 'node-pty'
import os from 'os'
import fs from 'fs'
import path from 'path'
import type { WebContents } from 'electron'
import type { SpawnOptions, SpawnResult } from '../shared/types'
import { foregroundCommandLine, resumePlan } from './resume'
import { INCOGNITO, claudeConfigDir, shellSetup } from './accounts'

export function expandHome(p: string): string {
  if (p === '~') return os.homedir()
  if (p.startsWith('~/') || p.startsWith('~\\')) return path.join(os.homedir(), p.slice(2))
  return p
}

function defaultShell(): string {
  // PowerShell rather than cmd.exe: it is on every Windows 10 and 11, and agents expect it.
  if (process.platform === 'win32') return 'powershell.exe'
  return process.env.SHELL || (process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash')
}

/**
 * Arguments for the shell. On macOS, apps opened from the Finder or Dock get a bare PATH, so
 * the shell starts as a login shell (like Terminal.app) to read ~/.zprofile, where Homebrew
 * and most installers put their PATH.
 */
function defaultShellArgs(shell: string): string[] {
  if (process.platform === 'darwin' && /(^|\/)(zsh|bash|fish)$/.test(shell)) return ['-l']
  return []
}

/** Environment for child shells: the user's environment minus Electron's own variables. */
function childEnv(id: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined || k.startsWith('ELECTRON_')) continue
    env[k] = v
  }
  env.TERM = 'xterm-256color'
  env.COLORTERM = 'truecolor'
  env.ATRIUMSHELL = '1'
  env.ATRIUMSHELL_TERMINAL_ID = id
  return env
}

const CLAUDE_CMD = /^claude(\s|$)/
const CLAUDE_SESSION_FLAGS = /(^|\s)(-c|--continue|-r|--resume|--session-id|--from-pr|--teleport)(\s|=|$)/

export function isClaudeCommand(command: string): boolean {
  return CLAUDE_CMD.test(command.trim())
}

/** Claude Code keeps a project's conversations in ~/.claude/projects/<folder with non-alphanumerics as "-">. */
function claudeSessionFile(configDir: string, cwd: string, sessionId: string): string {
  let real = cwd
  try {
    real = fs.realpathSync(cwd)
  } catch {
    // Keep the path as given.
  }
  const dir = real.replace(/[^a-zA-Z0-9]/g, '-')
  return path.join(configDir, 'projects', dir, sessionId + '.jsonl')
}

/**
 * Give a Claude Code terminal a fixed conversation: the first start creates it with
 * --session-id, later starts reopen it with --resume. Commands that already pick a
 * session themselves are left alone.
 */
function withClaudeSession(
  command: string,
  cwd: string,
  sessionId: string | undefined,
  configDir: string
): { command: string; resumed: boolean } {
  if (!sessionId || !isClaudeCommand(command) || CLAUDE_SESSION_FLAGS.test(command)) {
    return { command, resumed: false }
  }
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return { command, resumed: false }
  const rest = command.trim().slice('claude'.length)
  if (fs.existsSync(claudeSessionFile(configDir, cwd, sessionId))) {
    return { command: `claude --resume ${sessionId}${rest}`, resumed: true }
  }
  return { command: `claude --session-id ${sessionId}${rest}`, resumed: false }
}

/** Owns every pseudo-terminal and forwards its output to the window. */
export class PtyManager {
  private sessions = new Map<string, pty.IPty>()
  private shellNames = new Map<string, string>()
  /** Programs to start again in terminals without a startup command, used once each. */
  private pendingResume: Record<string, string> = {}
  /** Incognito terminals: never noted for bringing back. */
  private incognito = new Set<string>()

  setPendingResume(commands: Record<string, string>): void {
    this.pendingResume = commands
  }

  /** What runs in the foreground of every terminal right now, with arguments. */
  foregroundCommands(): Record<string, string> {
    const out: Record<string, string> = {}
    for (const [id, p] of this.sessions) {
      if (this.incognito.has(id)) continue
      const cmd = foregroundCommandLine(p.pid)
      if (cmd) out[id] = cmd
    }
    return out
  }
  private wc: WebContents | null = null

  attach(wc: WebContents): void {
    this.wc = wc
  }

  private send(channel: string, ...args: unknown[]): void {
    if (this.wc && !this.wc.isDestroyed()) this.wc.send(channel, ...args)
  }

  spawn(opts: SpawnOptions): SpawnResult {
    // A renderer reload re-spawns with the same ids: replace the old session.
    this.kill(opts.id)

    let cwd = expandHome(opts.cwd.trim() || '~')
    let cwdFallback = false
    if (!fs.existsSync(cwd) || !fs.statSync(cwd).isDirectory()) {
      cwd = os.homedir()
      cwdFallback = true
    }

    try {
      const shell = defaultShell()
      this.shellNames.set(opts.id, path.basename(shell).replace(/\.exe$/i, ''))
      if (opts.account === INCOGNITO) this.incognito.add(opts.id)
      else this.incognito.delete(opts.id)
      const setup = shellSetup(shell, opts.account, opts.id)
      const p = pty.spawn(shell, [...defaultShellArgs(shell), ...(setup?.args ?? [])], {
        name: 'xterm-256color',
        cols: Math.max(2, opts.cols),
        rows: Math.max(2, opts.rows),
        cwd,
        env: { ...childEnv(opts.id), ...setup?.env }
      })
      this.sessions.set(opts.id, p)
      p.onData((data) => this.send('pty:data', opts.id, data))
      p.onExit(({ exitCode }) => {
        if (this.sessions.get(opts.id) !== p) return
        this.sessions.delete(opts.id)
        this.send('pty:exit', opts.id, exitCode)
      })
      const { command, resumed } = withClaudeSession(
        opts.command.trim(),
        cwd,
        opts.claudeSessionId,
        claudeConfigDir(opts.account, opts.id)
      )
      if (command) {
        p.write(command + '\r')
      } else if (this.pendingResume[opts.id] && !this.incognito.has(opts.id)) {
        // No startup command, but something was running when Atriumshell closed: bring it back.
        const plan = resumePlan(this.pendingResume[opts.id])
        p.write(plan.run ? plan.text + '\r' : plan.text)
      }
      delete this.pendingResume[opts.id]
      return { ok: true, pid: p.pid, cwd, cwdFallback, resumedClaude: resumed }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }

  write(id: string, data: string): void {
    this.sessions.get(id)?.write(data)
  }

  resize(id: string, cols: number, rows: number): void {
    const p = this.sessions.get(id)
    if (!p || cols < 2 || rows < 2) return
    try {
      p.resize(cols, rows)
    } catch {
      // The process may have just exited.
    }
  }

  kill(id: string): void {
    const p = this.sessions.get(id)
    if (!p) return
    this.sessions.delete(id)
    try {
      p.kill()
    } catch {
      // Already gone.
    }
  }

  /**
   * For each terminal, the program running in the foreground, or null when the shell itself
   * is waiting at its prompt.
   */
  foreground(): Record<string, string | null> {
    const out: Record<string, string | null> = {}
    for (const [id, p] of this.sessions) {
      let name: string | null = null
      try {
        // Some shells report a full path such as /bin/bash.
        name = path.basename(p.process).replace(/\.exe$/i, '')
      } catch {
        // Unknown: treat as idle.
      }
      out[id] = name && name !== this.shellNames.get(id) ? name : null
    }
    return out
  }

  killAll(): void {
    for (const id of [...this.sessions.keys()]) this.kill(id)
  }
}

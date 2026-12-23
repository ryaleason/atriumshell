import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import { writeFileDurable } from './store'

/**
 * What was running in each terminal when Atriumshell closed (an agent, an editor, a dev
 * server...), so it can be started again next time.
 */

function resumeFile(): string {
  return path.join(app.getPath('userData'), 'resume.json')
}

export function saveResume(commands: Record<string, string>): void {
  try {
    writeFileDurable(resumeFile(), JSON.stringify(commands, null, 2))
  } catch {
    // Not worth failing a close over.
  }
}

export function loadResume(): Record<string, string> {
  try {
    const data = JSON.parse(fs.readFileSync(resumeFile(), 'utf8'))
    return data && typeof data === 'object' ? data : {}
  } catch {
    return {}
  }
}

/** The foreground program of a shell, with its arguments (Linux only, via /proc). */
export function foregroundCommandLine(shellPid: number): string | null {
  if (process.platform !== 'linux') return null
  try {
    const stat = fs.readFileSync(`/proc/${shellPid}/stat`, 'utf8')
    // Fields after the "(comm)" part; tpgid is the 8th field overall.
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
    const tpgid = Number(fields[5])
    if (!tpgid || tpgid === shellPid) return null
    const argv = fs.readFileSync(`/proc/${tpgid}/cmdline`, 'utf8').split('\0').filter(Boolean)
    if (argv.length === 0) return null
    return argv.map(quote).join(' ')
  } catch {
    return null
  }
}

function quote(arg: string): string {
  return /^[\w@%+=:,./~-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`
}

/** AI agents that can pick up their latest conversation in a folder with --continue. */
const CONTINUE_AGENTS = new Set(['claude', 'agy', 'opencode'])
const SESSION_FLAGS =
  /(^|\s)(-c|--continue|-r|--resume|-s|--session|--session-id|--conversation)(\s|=|$)/

/** Interactive programs that are safe to start again by themselves. */
const SAFE_PROGRAMS = new Set([
  ...CONTINUE_AGENTS,
  'codex',
  'gemini',
  'aider',
  'vim',
  'nvim',
  'nano',
  'micro',
  'helix',
  'hx',
  'htop',
  'btop',
  'top',
  'lazygit',
  'yazi',
  'ranger'
])
const DEV_SERVER = /^(npm|pnpm|yarn|bun)( run)? (dev|start|serve|preview)(\s|$)|^(vite|next dev|nuxt dev)(\s|$)/

/**
 * How to bring a program back: agents continue their last conversation, safe programs
 * run again, anything else is typed at the prompt for you to confirm with Enter.
 */
export function resumePlan(commandLine: string): { text: string; run: boolean } {
  const program = path.basename(commandLine.split(' ')[0])
  let text = commandLine
  if (CONTINUE_AGENTS.has(program) && !SESSION_FLAGS.test(commandLine)) {
    text = `${commandLine} --continue`
  }
  const run = SAFE_PROGRAMS.has(program) || DEV_SERVER.test(commandLine)
  return { text, run }
}

import type { TerminalConfig } from '../../shared/types'

export const COLORS = [
  '#7c6cf0', // violet
  '#f08a4b', // orange
  '#22a06b', // green
  '#3b82f6', // blue
  '#e0559a', // pink
  '#d4a017', // amber
  '#e5484d', // red
  '#12a594', // teal
  '#64748b' // slate
]

export interface Preset {
  label: string
  caption: string
  description: string
  icon: string
  color: string
  name: string
  command: string
}

export const PRESETS: Preset[] = [
  {
    label: 'Claude Code',
    caption: 'AI agent',
    description: 'Start a Claude session in a project folder, with its own name and color.',
    icon: 'bot',
    color: '#7c6cf0',
    name: 'Claude',
    command: 'claude'
  },
  {
    label: 'Dev server',
    caption: 'Long running',
    description: 'Keep npm run dev alive and see at a glance when it prints something.',
    icon: 'rocket',
    color: '#22a06b',
    name: 'Dev server',
    command: 'npm run dev'
  },
  {
    label: 'Shell',
    caption: 'Plain terminal',
    description: 'A plain shell in any folder for git, scripts and everything else.',
    icon: 'terminal',
    color: '#3b82f6',
    name: 'Shell',
    command: ''
  }
]

export function newTerminal(partial: Partial<TerminalConfig> = {}): TerminalConfig {
  return {
    id: crypto.randomUUID(),
    name: 'Shell',
    color: COLORS[3],
    icon: 'terminal',
    cwd: '~',
    command: '',
    ...partial
  }
}

/** Shortcuts use Cmd on macOS and Ctrl elsewhere. */
export const isMac = navigator.platform.toLowerCase().includes('mac')
export const modKey = isMac ? '⌘' : 'Ctrl'

export function isClaudeCommand(command: string): boolean {
  return /^claude(\s|$)/.test(command.trim())
}

/** Claude terminals get their own conversation id, so Atriumshell can resume it later. */
export function withClaudeSession(t: TerminalConfig): TerminalConfig {
  if (isClaudeCommand(t.command) && !t.claudeSessionId) {
    return { ...t, claudeSessionId: crypto.randomUUID() }
  }
  return t
}

/** "/home/me/Projects/My Project/app" -> "~/…/app"; short paths stay as they are. */
export function shortPath(cwd: string, home: string): string {
  let p = cwd.trim().replace(/[\\/]+$/, '') || '~'
  if (home && (p === home || p.startsWith(home + '/'))) p = '~' + p.slice(home.length)
  const parts = p.split('/')
  if (parts.length <= 3) return p
  return `${parts[0] || '/'}/…/${parts[parts.length - 1]}`.replace('//', '/')
}

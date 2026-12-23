import type { TerminalConfig } from '../../shared/types'

export const COLORS = [
  '#a78bfa', // violet
  '#fb923c', // orange
  '#4ade80', // green
  '#60a5fa', // blue
  '#f472b6', // pink
  '#facc15', // yellow
  '#f87171', // red
  '#2dd4bf', // teal
  '#94a3b8' // slate
]

export const ICONS = [
  '🤖', '🧠', '🔧', '🛠️', '🚀', '📦', '🧪', '🐞',
  '🌐', '🗄️', '📝', '⚡', '🐳', '🔥', '💬', '🖥️'
]

export interface Preset {
  label: string
  icon: string
  color: string
  name: string
  command: string
}

export const PRESETS: Preset[] = [
  { label: 'Claude Code', icon: '🤖', color: '#a78bfa', name: 'Claude', command: 'claude' },
  { label: 'Dev server', icon: '🚀', color: '#4ade80', name: 'Dev server', command: 'npm run dev' },
  { label: 'Shell', icon: '🖥️', color: '#60a5fa', name: 'Shell', command: '' }
]

export function newTerminal(partial: Partial<TerminalConfig> = {}): TerminalConfig {
  return {
    id: crypto.randomUUID(),
    name: 'Shell',
    color: COLORS[3],
    icon: '🖥️',
    cwd: '~',
    command: '',
    ...partial
  }
}

/** Shortcuts use Cmd on macOS and Ctrl elsewhere. */
export const isMac = navigator.platform.toLowerCase().includes('mac')
export const modKey = isMac ? '⌘' : 'Ctrl'

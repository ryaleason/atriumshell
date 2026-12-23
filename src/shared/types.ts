/** One terminal in the deck, as saved in the workspace file. */
export interface TerminalConfig {
  id: string
  /** Name shown in the sidebar and the header, e.g. "Claude · Project". */
  name: string
  /** Accent color (hex) used for the sidebar item, header, border and cursor. */
  color: string
  /** Icon name (see renderer/src/icons.tsx) shown next to the name. */
  icon: string
  /** Working directory. `~` is expanded to the home folder. */
  cwd: string
  /** Command typed into the shell after it starts. Empty means a plain shell. */
  command: string
  /** Keep the name equal to the folder's name. */
  nameFromFolder?: boolean
  /**
   * For terminals that run Claude Code: the conversation this terminal owns, so it can be
   * resumed after AgentDeck restarts.
   */
  claudeSessionId?: string
  /** Group (project) this terminal belongs to. Missing means no group. */
  groupId?: string
  /** Desktop notification when it finishes while you look elsewhere. Missing: on for Claude. */
  notify?: boolean
}

export interface TerminalGroup {
  id: string
  name: string
}

/** Custom track sizes (fr units) for a multi-terminal layout. */
export interface LayoutSizes {
  cols?: number[]
  rows?: number[]
}

export type ThemePref = 'light' | 'dark' | 'system'

/** How terminals are arranged: one at a time, or several visible at once. */
export type LayoutMode = 'single' | 'grid' | 'columns' | 'rows'

export interface Workspace {
  version: 1
  terminals: TerminalConfig[]
  activeId: string | null
  /** App color theme. Missing means 'system'. */
  theme?: ThemePref
  /** Terminal arrangement. Missing means 'single'. */
  layout?: LayoutMode
  /** Hide the terminal list, e.g. to give a grid more room. */
  sidebarHidden?: boolean
  groups?: TerminalGroup[]
  /** Group being shown. Missing or null shows every terminal. */
  activeGroupId?: string | null
  /** Dragged card sizes, per layout. */
  sizes?: Partial<Record<LayoutMode, LayoutSizes>>
}

export interface SpawnOptions {
  id: string
  cwd: string
  command: string
  cols: number
  rows: number
  claudeSessionId?: string
}

export type SpawnResult =
  | { ok: true; pid: number; cwd: string; cwdFallback: boolean; resumedClaude: boolean }
  | { ok: false; error: string }

export interface AppInfo {
  platform: NodeJS.Platform
  home: string
  version: string
}

/** Everything in a .agentdeck file. */
export interface SessionData {
  format: 'agentdeck-session'
  savedAt: string
  appVersion: string
  workspace: Workspace
  /** Saved output per terminal id. */
  scrollback: Record<string, string>
  /** What was running per terminal id. */
  running: Record<string, string>
}

export type SessionOpenResult =
  | { ok: true; data: SessionData; path: string }
  | { ok: false; needsPassword: true; wrongPassword: boolean; path: string }
  | { ok: false; needsPassword: false; error: string; path: string }

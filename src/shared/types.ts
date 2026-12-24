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
   * resumed after Atriumshell restarts.
   */
  claudeSessionId?: string
  /** Group (project) this terminal belongs to. Missing means no group. */
  groupId?: string
  /** Saved account id, 'incognito' (temporary, nothing saved), or missing for the main account. */
  account?: string
}

/** A separate set of AI sign-ins, kept between restarts. */
export interface Account {
  id: string
  name: string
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
  /** Terminal text size in pixels. */
  fontSize?: number
  accounts?: Account[]
}

export interface SpawnOptions {
  id: string
  cwd: string
  command: string
  cols: number
  rows: number
  claudeSessionId?: string
  /** Saved account id, 'incognito', or missing for the main account. */
  account?: string
}

export type SpawnResult =
  | { ok: true; pid: number; cwd: string; cwdFallback: boolean; resumedClaude: boolean }
  | { ok: false; error: string }

export interface AppInfo {
  platform: NodeJS.Platform
  home: string
  version: string
}

/**
 * A newer version on GitHub. downloading/ready: this copy updates itself.
 * available: it can't (a .deb or macOS), so the user downloads it.
 */
export interface UpdateStatus {
  state: 'available' | 'downloading' | 'ready'
  version: string
}

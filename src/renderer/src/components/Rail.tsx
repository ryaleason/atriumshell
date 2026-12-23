import { FolderOpen, Monitor, Moon, Plus, Save, Sun } from 'lucide-react'
import type { ThemePref } from '../../../shared/types'
import { modKey } from '../constants'

/** The slim floating bar on the far left. */
const NEXT_THEME: Record<ThemePref, ThemePref> = { light: 'dark', dark: 'system', system: 'light' }
const THEME_LABEL: Record<ThemePref, string> = {
  light: 'Light mode',
  dark: 'Dark mode',
  system: 'Follow system theme'
}

interface Props {
  onNew: () => void
  onSaveSession: () => void
  onOpenSession: () => void
  theme: ThemePref
  onTheme: (t: ThemePref) => void
}

export default function Rail({ onNew, onSaveSession, onOpenSession, theme, onTheme }: Props) {
  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor

  return (
    <nav className="rail">
      <button className="rail-btn filled" title={`New terminal (${modKey}+Shift+T)`} onClick={onNew}>
        <Plus size={18} strokeWidth={2.2} />
      </button>

      <button
        className="rail-btn"
        title={`${THEME_LABEL[theme]} (click to switch)`}
        onClick={() => onTheme(NEXT_THEME[theme])}
      >
        <ThemeIcon size={17} />
      </button>

      <div className="rail-spacer" />

      <button className="rail-btn" title="Save session to a .agentdeck file" onClick={onSaveSession}>
        <Save size={16} />
      </button>
      <button className="rail-btn" title="Open a .agentdeck file" onClick={onOpenSession}>
        <FolderOpen size={16} />
      </button>
      <div className="rail-logo" title="AgentDeck">
        A
      </div>
    </nav>
  )
}

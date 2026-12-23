import { HatGlasses, Monitor, Moon, Plus, Sun } from 'lucide-react'
import type { ThemePref } from '../../../shared/types'
import { modKey } from '../constants'
import logo from '../logo.png'

/** The slim floating bar on the far left. */
const NEXT_THEME: Record<ThemePref, ThemePref> = { light: 'dark', dark: 'system', system: 'light' }
const THEME_LABEL: Record<ThemePref, string> = {
  light: 'Light mode',
  dark: 'Dark mode',
  system: 'Follow system theme'
}

interface Props {
  onNew: () => void
  onNewIncognito: () => void
  theme: ThemePref
  onTheme: (t: ThemePref) => void
}

export default function Rail({ onNew, onNewIncognito, theme, onTheme }: Props) {
  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor

  return (
    <nav className="rail">
      <button className="rail-btn filled" title={`New terminal (${modKey}+Shift+T)`} onClick={onNew}>
        <Plus size={18} strokeWidth={2.2} />
      </button>

      <button
        className="rail-btn"
        title={`New incognito terminal: separate AI sign-ins, nothing saved (${modKey}+Shift+N)`}
        onClick={onNewIncognito}
      >
        <HatGlasses size={17} />
      </button>

      <button
        className="rail-btn"
        title={`${THEME_LABEL[theme]} (click to switch)`}
        onClick={() => onTheme(NEXT_THEME[theme])}
      >
        <ThemeIcon size={17} />
      </button>

      <div className="rail-spacer" />
      <img className="rail-logo" src={logo} alt="Atriumshell" title="Atriumshell" />
    </nav>
  )
}

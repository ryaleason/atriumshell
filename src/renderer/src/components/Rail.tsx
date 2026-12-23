import { useEffect, useRef, useState } from 'react'
import { Keyboard, Monitor, Moon, Plus, Sun } from 'lucide-react'
import type { ThemePref } from '../../../shared/types'
import { isMac, modKey } from '../constants'

const SHORTCUTS: [string, string][] = [
  ['New terminal', `${modKey}+Shift+T`],
  ['Go to terminal 1–9', `${modKey}+1…9`],
  ['Next / previous', 'Ctrl+Tab / Ctrl+Shift+Tab'],
  ['Edit terminal', 'F2'],
  ['Change layout', `${modKey}+Shift+L`],
  ['Copy', isMac ? '⌘C' : 'Ctrl+Shift+C'],
  ['Paste', isMac ? '⌘V' : 'Ctrl+Shift+V']
]

/** The slim floating bar on the far left. */
const NEXT_THEME: Record<ThemePref, ThemePref> = { light: 'dark', dark: 'system', system: 'light' }
const THEME_LABEL: Record<ThemePref, string> = {
  light: 'Light mode',
  dark: 'Dark mode',
  system: 'Follow system theme'
}

interface Props {
  onNew: () => void
  theme: ThemePref
  onTheme: (t: ThemePref) => void
}

export default function Rail({ onNew, theme, onTheme }: Props) {
  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor
  const [showKeys, setShowKeys] = useState(false)
  const popRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showKeys) return
    const close = (e: MouseEvent): void => {
      if (!popRef.current?.contains(e.target as Node)) setShowKeys(false)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [showKeys])

  return (
    <nav className="rail">
      <button className="rail-btn filled" title={`New terminal (${modKey}+Shift+T)`} onClick={onNew}>
        <Plus size={18} strokeWidth={2.2} />
      </button>

      <div className="rail-pop-anchor" ref={popRef}>
        <button
          className={'rail-btn' + (showKeys ? ' on' : '')}
          title="Keyboard shortcuts"
          onClick={() => setShowKeys((v) => !v)}
        >
          <Keyboard size={17} />
        </button>
        {showKeys && (
          <div className="popover">
            <div className="popover-title">Keyboard shortcuts</div>
            {SHORTCUTS.map(([label, keys]) => (
              <div className="popover-row" key={label}>
                <span>{label}</span>
                <kbd>{keys}</kbd>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        className="rail-btn"
        title={`${THEME_LABEL[theme]} (click to switch)`}
        onClick={() => onTheme(NEXT_THEME[theme])}
      >
        <ThemeIcon size={17} />
      </button>

      <div className="rail-spacer" />
      <div className="rail-logo" title="AgentDeck">
        A
      </div>
    </nav>
  )
}

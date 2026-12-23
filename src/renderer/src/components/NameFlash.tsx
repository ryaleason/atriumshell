import type { TerminalConfig } from '../../../shared/types'

/**
 * The terminal's name, big, for a moment after switching to it, so you know where you are
 * about to type. A new key restarts the animation.
 */
export default function NameFlash({ terminal, flashKey }: { terminal: TerminalConfig; flashKey: number }) {
  return (
    <div
      key={flashKey}
      className="name-flash"
      style={{ '--accent': terminal.color } as React.CSSProperties}
      aria-hidden
    >
      <span className="name-flash-bar" />
      <span className="name-flash-text">{terminal.name}</span>
    </div>
  )
}

import { isMac } from './constants'

export type ShortcutAction =
  | { type: 'new' }
  | { type: 'switch'; index: number }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'edit' }
  | { type: 'layout' }

/** App-level shortcuts. Anything matched here is never sent to the terminal. */
export function matchShortcut(e: KeyboardEvent): ShortcutAction | null {
  const mod = isMac ? e.metaKey : e.ctrlKey
  if (mod && e.shiftKey && !e.altKey && e.code === 'KeyT') return { type: 'new' }
  if (mod && !e.shiftKey && !e.altKey && /^Digit[1-9]$/.test(e.code)) {
    return { type: 'switch', index: Number(e.code.slice(5)) - 1 }
  }
  if (mod && e.shiftKey && !e.altKey && e.code === 'KeyL') return { type: 'layout' }
  if (e.ctrlKey && e.key === 'Tab') return { type: e.shiftKey ? 'prev' : 'next' }
  if (e.key === 'F2' && !mod && !e.altKey && !e.shiftKey) return { type: 'edit' }
  return null
}

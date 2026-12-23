import { isMac } from './constants'

export type ShortcutAction =
  | { type: 'new' }
  | { type: 'incognito' }
  | { type: 'switch'; index: number }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'edit' }
  | { type: 'layout' }
  | { type: 'switcher' }
  | { type: 'zoom'; step: 1 | -1 | 0 }

/** App-level shortcuts. Anything matched here is never sent to the terminal. */
export function matchShortcut(e: KeyboardEvent): ShortcutAction | null {
  const mod = isMac ? e.metaKey : e.ctrlKey
  if (mod && e.shiftKey && !e.altKey && e.code === 'KeyT') return { type: 'new' }
  if (mod && e.shiftKey && !e.altKey && e.code === 'KeyN') return { type: 'incognito' }
  if (mod && !e.shiftKey && !e.altKey && /^Digit[1-9]$/.test(e.code)) {
    return { type: 'switch', index: Number(e.code.slice(5)) - 1 }
  }
  if (mod && e.shiftKey && !e.altKey && e.code === 'KeyL') return { type: 'layout' }
  // Ctrl+K alone is "delete to end of line" in the shell, so Linux and Windows add Shift.
  if (e.code === 'KeyK' && !e.altKey && (isMac ? e.metaKey && !e.shiftKey : e.ctrlKey && e.shiftKey)) {
    return { type: 'switcher' }
  }
  if (mod && !e.altKey && (e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '=' || e.key === '+')) return { type: 'zoom', step: 1 }
  if (mod && !e.altKey && !e.shiftKey && (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-')) {
    return { type: 'zoom', step: -1 }
  }
  if (mod && !e.altKey && !e.shiftKey && (e.code === 'Digit0' || e.code === 'Numpad0' || e.key === '0')) {
    return { type: 'zoom', step: 0 }
  }
  if (e.ctrlKey && e.key === 'Tab') return { type: e.shiftKey ? 'prev' : 'next' }
  if (e.key === 'F2' && !mod && !e.altKey && !e.shiftKey) return { type: 'edit' }
  return null
}

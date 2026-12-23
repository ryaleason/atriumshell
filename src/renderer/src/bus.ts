/**
 * One IPC listener for all terminals, dispatching output to the view that owns each id,
 * and recording when each terminal last printed something (for the busy/attention dots).
 */
type DataHandler = (data: string) => void

const dataHandlers = new Map<string, DataHandler>()
const exitListeners = new Set<(id: string, code: number) => void>()
export const lastOutputAt = new Map<string, number>()

window.api.onData((id, data) => {
  lastOutputAt.set(id, Date.now())
  dataHandlers.get(id)?.(data)
  scanForUrl(id, data)
})

window.api.onExit((id, code) => {
  for (const l of exitListeners) l(id, code)
})

export function onTerminalData(id: string, handler: DataHandler): () => void {
  dataHandlers.set(id, handler)
  return () => {
    if (dataHandlers.get(id) === handler) dataHandlers.delete(id)
  }
}

export function onTerminalExit(listener: (id: string, code: number) => void): () => void {
  exitListeners.add(listener)
  return () => exitListeners.delete(listener)
}

/** When each terminal was (re)started, so start-up output does not count as activity. */
export const startedAt = new Map<string, number>()

/** Each mounted terminal registers how to dump its current output, for saving. */
export const serializers = new Map<string, () => string>()

/** Terminal output saved since that terminal last printed something. */
export const lastSavedAt = new Map<string, number>()

// ---------- Local server URLs (e.g. "Local: http://localhost:5173/") ----------

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-_]/g
const LOCAL_URL =
  /\bhttps?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])(?::\d{2,5})?(?:\/[^\s'"<>)\]]*)?/g

/** Last local URL each terminal printed. */
export const detectedUrls = new Map<string, string>()
const urlTails = new Map<string, string>()
const urlListeners = new Set<() => void>()

function scanForUrl(id: string, data: string): void {
  // Keep a short tail so a URL split across two chunks is still found.
  const text = ((urlTails.get(id) ?? '') + data.replace(ANSI, '')).slice(-400)
  urlTails.set(id, text.slice(-120))
  const matches = text.match(LOCAL_URL)
  if (!matches) return
  const url = matches[matches.length - 1]
    .replace(/[.,;:]+$/, '')
    .replace('0.0.0.0', 'localhost')
    .replace(/\[::1?\]/, 'localhost')
  if (detectedUrls.get(id) === url) return
  detectedUrls.set(id, url)
  for (const l of urlListeners) l()
}

export function clearDetectedUrl(id: string): void {
  urlTails.delete(id)
  if (detectedUrls.delete(id)) for (const l of urlListeners) l()
}

export function onUrlsChange(listener: () => void): () => void {
  urlListeners.add(listener)
  return () => urlListeners.delete(listener)
}

/** Each mounted terminal registers how to read its last line of output. */
export const lineReaders = new Map<string, () => string>()

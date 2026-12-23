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

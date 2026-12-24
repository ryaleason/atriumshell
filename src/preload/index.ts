import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { AppInfo, SpawnOptions, SpawnResult, UpdateStatus, Workspace } from '../shared/types'

const api = {
  spawn: (opts: SpawnOptions): Promise<SpawnResult> => ipcRenderer.invoke('pty:spawn', opts),
  write: (id: string, data: string): void => ipcRenderer.send('pty:write', id, data),
  resize: (id: string, cols: number, rows: number): void =>
    ipcRenderer.send('pty:resize', id, cols, rows),
  kill: (id: string): void => ipcRenderer.send('pty:kill', id),

  onData: (cb: (id: string, data: string) => void): (() => void) => {
    const h = (_e: IpcRendererEvent, id: string, data: string): void => cb(id, data)
    ipcRenderer.on('pty:data', h)
    return () => ipcRenderer.removeListener('pty:data', h)
  },
  onExit: (cb: (id: string, code: number) => void): (() => void) => {
    const h = (_e: IpcRendererEvent, id: string, code: number): void => cb(id, code)
    ipcRenderer.on('pty:exit', h)
    return () => ipcRenderer.removeListener('pty:exit', h)
  },

  loadWorkspace: (): Promise<Workspace | null> => ipcRenderer.invoke('workspace:load'),
  saveWorkspace: (ws: Workspace): Promise<void> => ipcRenderer.invoke('workspace:save', ws),
  loadScrollback: (id: string): Promise<string | null> => ipcRenderer.invoke('scrollback:load', id),
  saveScrollback: (id: string, data: string): void => ipcRenderer.send('scrollback:save', id, data),
  /** Blocks until written: for use while the window closes. */
  saveAllScrollbackSync: (items: [string, string][]): void => {
    ipcRenderer.sendSync('scrollback:saveAll', items)
  },
  deleteScrollback: (id: string): void => ipcRenderer.send('scrollback:delete', id),
  pickFolder: (current: string): Promise<string | null> =>
    ipcRenderer.invoke('dialog:pickFolder', current),
  readClipboard: (): Promise<string> => ipcRenderer.invoke('clipboard:read'),
  writeClipboard: (text: string): void => ipcRenderer.send('clipboard:write', text),
  appInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:info'),
  /** Program in the foreground per terminal; null when the shell is at its prompt. */
  foreground: (): Promise<Record<string, string | null>> => ipcRenderer.invoke('pty:foreground'),
  /** Current git branch for each folder (null outside a repository). */
  gitBranches: (cwds: string[]): Promise<Record<string, string | null>> =>
    ipcRenderer.invoke('git:branches', cwds),
  /** Stop an incognito terminal and delete its sign-ins. */
  forgetIncognito: (id: string): void => ipcRenderer.send('incognito:forget', id),
  /** Delete a saved account's sign-ins. */
  forgetAccount: (id: string): void => ipcRenderer.send('account:forget', id),
  updateStatus: (): Promise<UpdateStatus | null> => ipcRenderer.invoke('update:status'),
  onUpdateStatus: (cb: (s: UpdateStatus) => void): (() => void) => {
    const h = (_e: IpcRendererEvent, s: UpdateStatus): void => cb(s)
    ipcRenderer.on('update:status', h)
    return () => ipcRenderer.removeListener('update:status', h)
  },
  /** Restart into the downloaded update, or open the download page. */
  installUpdate: (): void => ipcRenderer.send('update:install'),
  /** Bring the window to the front, e.g. after a notification is clicked. */
  focusWindow: (): void => ipcRenderer.send('app:focus')
}

contextBridge.exposeInMainWorld('api', api)

export type AtriumshellApi = typeof api

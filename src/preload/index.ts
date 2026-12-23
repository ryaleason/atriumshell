import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { AppInfo, SpawnOptions, SpawnResult, Workspace } from '../shared/types'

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
  pickFolder: (current: string): Promise<string | null> =>
    ipcRenderer.invoke('dialog:pickFolder', current),
  readClipboard: (): Promise<string> => ipcRenderer.invoke('clipboard:read'),
  writeClipboard: (text: string): void => ipcRenderer.send('clipboard:write', text),
  appInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:info')
}

contextBridge.exposeInMainWorld('api', api)

export type AgentDeckApi = typeof api

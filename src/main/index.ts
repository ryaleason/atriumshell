import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeTheme, shell } from 'electron'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { PtyManager, expandHome } from './pty'
import { gitBranch } from './git'
import { loadResume, saveResume } from './resume'
import { decodeSession, encodeSession } from './sessionFile'
import {
  deleteScrollback,
  loadScrollback,
  loadWorkspace,
  saveScrollback,
  saveWorkspace,
  writeFileDurable
} from './store'
import type {
  AppInfo,
  SessionData,
  SessionOpenResult,
  SpawnOptions,
  Workspace
} from '../shared/types'

// Optional overrides, used for development and for README screenshots:
//   AGENTDECK_USER_DATA=<dir>      keep the workspace somewhere other than the normal data folder
//   AGENTDECK_SCREENSHOT=<file.png> render hidden, save a screenshot after a few seconds, then quit
if (process.env.AGENTDECK_USER_DATA) app.setPath('userData', process.env.AGENTDECK_USER_DATA)
const screenshotPath = process.env.AGENTDECK_SCREENSHOT

const ptys = new PtyManager()

/** Note what runs in each terminal, once per close, before anything stops them. */
let resumeNoted = false
function noteRunningPrograms(): void {
  if (resumeNoted) return
  resumeNoted = true
  saveResume(ptys.foregroundCommands())
}
let win: BrowserWindow | null = null

/** Match the window's first paint to the saved theme, so dark mode does not flash white. */
function initialBackground(): string {
  const pref = loadWorkspace()?.theme ?? 'system'
  const dark = pref === 'dark' || (pref === 'system' && nativeTheme.shouldUseDarkColors)
  return dark ? '#0b0c12' : '#eef0fb'
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 720,
    minHeight: 480,
    title: 'AgentDeck',
    backgroundColor: initialBackground(),
    autoHideMenuBar: true,
    show: !screenshotPath,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  ptys.attach(win.webContents)

  // Links clicked in a terminal open in the system browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.webContents.on('render-process-gone', () => ptys.killAll())

  // F12 opens DevTools while developing.
  if (!app.isPackaged) {
    win.webContents.on('before-input-event', (_e, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') win?.webContents.toggleDevTools()
    })
  }

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  if (screenshotPath) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const image = await win!.webContents.capturePage()
        fs.writeFileSync(screenshotPath, image.toPNG())
        app.quit()
      }, Number(process.env.AGENTDECK_SCREENSHOT_DELAY ?? 4000))
    })
  }

  // Before the terminals stop, note what was running in each one.
  resumeNoted = false
  win.on('close', noteRunningPrograms)

  // Also note it every few seconds, so a crash or power cut loses at most a moment. The
  // first note waits until restored programs have had time to start again.
  let resumeTimer: NodeJS.Timeout | undefined
  const firstNote = setTimeout(() => {
    resumeTimer = setInterval(() => {
      if (!resumeNoted) saveResume(ptys.foregroundCommands())
    }, 5000)
  }, 15000)
  win.on('closed', () => {
    clearTimeout(firstNote)
    if (resumeTimer) clearInterval(resumeTimer)
  })

  win.on('closed', () => {
    ptys.killAll()
    win = null
  })
}

ipcMain.handle('pty:spawn', (_e, opts: SpawnOptions) => ptys.spawn(opts))
ipcMain.on('pty:write', (_e, id: string, data: string) => ptys.write(id, data))
ipcMain.on('pty:resize', (_e, id: string, cols: number, rows: number) => ptys.resize(id, cols, rows))
ipcMain.on('pty:kill', (_e, id: string) => ptys.kill(id))

ipcMain.handle('workspace:load', () => loadWorkspace())
ipcMain.handle('workspace:save', (_e, ws: Workspace) => saveWorkspace(ws))

ipcMain.handle('scrollback:load', (_e, id: string) => loadScrollback(id))
ipcMain.on('scrollback:save', (_e, id: string, data: string) => saveScrollback(id, data))
// Used while the window is closing, so the save finishes before the page goes away.
ipcMain.on('scrollback:saveAll', (e, items: [string, string][]) => {
  for (const [id, data] of items) saveScrollback(id, data)
  e.returnValue = true
})
ipcMain.on('scrollback:delete', (_e, id: string) => deleteScrollback(id))

ipcMain.handle('dialog:pickFolder', async (_e, current: string) => {
  if (!win) return null
  const res = await dialog.showOpenDialog(win, {
    properties: ['openDirectory', 'createDirectory'],
    defaultPath: current ? expandHome(current) : os.homedir()
  })
  return res.canceled ? null : res.filePaths[0]
})

ipcMain.handle('pty:foreground', () => ptys.foreground())

ipcMain.handle('git:branches', (_e, cwds: string[]) =>
  Object.fromEntries(cwds.map((cwd) => [cwd, gitBranch(cwd)]))
)

// ---------- .agentdeck session files ----------

ipcMain.handle(
  'session:save',
  async (_e, payload: Pick<SessionData, 'workspace' | 'scrollback'>, password?: string) => {
    if (!win) return null
    const stamp = new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '')
    const res = await dialog.showSaveDialog(win, {
      title: 'Save session',
      defaultPath: path.join(app.getPath('documents'), `agentdeck-${stamp}.agentdeck`),
      filters: [{ name: 'AgentDeck session', extensions: ['agentdeck'] }]
    })
    if (res.canceled || !res.filePath) return null
    const file = res.filePath.endsWith('.agentdeck') ? res.filePath : res.filePath + '.agentdeck'
    const data: SessionData = {
      format: 'agentdeck-session',
      savedAt: new Date().toISOString(),
      appVersion: app.getVersion(),
      workspace: payload.workspace,
      scrollback: payload.scrollback,
      running: ptys.foregroundCommands()
    }
    writeFileDurable(file, encodeSession(data, password || undefined))
    return file
  }
)

ipcMain.handle(
  'session:open',
  async (_e, file?: string, password?: string): Promise<SessionOpenResult | null> => {
    if (!file) {
      if (!win) return null
      const res = await dialog.showOpenDialog(win, {
        title: 'Open session',
        properties: ['openFile'],
        filters: [{ name: 'AgentDeck session', extensions: ['agentdeck'] }]
      })
      if (res.canceled || !res.filePaths[0]) return null
      file = res.filePaths[0]
    }
    let buf: Buffer
    try {
      buf = fs.readFileSync(file)
    } catch {
      return { ok: false, needsPassword: false, error: 'The file could not be read.', path: file }
    }
    return { ...decodeSession(buf, password), path: file }
  }
)

ipcMain.on('resume:add', (_e, commands: Record<string, string>) => ptys.addPendingResume(commands))

/** A .agentdeck file opened from the file manager, waiting for the window to be ready. */
let pendingOpenFile: string | null = null
function openSessionFromOS(file: string): void {
  if (!file.endsWith('.agentdeck')) return
  pendingOpenFile = file
  // The window picks the file up when it is ready; this nudges it if it already is.
  if (win) {
    win.webContents.send('session:open-request')
    if (win.isMinimized()) win.restore()
    win.focus()
  }
}

ipcMain.handle('session:take-pending', () => {
  const file = pendingOpenFile
  pendingOpenFile = null
  return file
})
const fileFromArgv = (argv: string[]): string | undefined =>
  argv.slice(1).find((a) => a.endsWith('.agentdeck') && fs.existsSync(a))

ipcMain.on('app:focus', () => {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
})

ipcMain.handle('clipboard:read', () => clipboard.readText())
ipcMain.on('clipboard:write', (_e, text: string) => clipboard.writeText(text))

ipcMain.handle(
  'app:info',
  (): AppInfo => ({ platform: process.platform, home: os.homedir(), version: app.getVersion() })
)

/**
 * No default menu on Linux/Windows: its accelerators (Ctrl+W, Ctrl+R, Ctrl+V...) would
 * steal keys that shells and agents need. macOS keeps a minimal app menu for Cmd+Q.
 */
function setupMenu(): void {
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }]))
  } else {
    Menu.setApplicationMenu(null)
  }
}

// One AgentDeck at a time: opening a .agentdeck file while it runs goes to the open window.
if (!screenshotPath && !app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', (_e, argv) => {
    const file = fileFromArgv(argv)
    if (file) openSessionFromOS(file)
    else if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
}

// macOS sends files opened from Finder this way.
app.on('open-file', (e, file) => {
  e.preventDefault()
  openSessionFromOS(file)
})

app.whenReady().then(() => {
  ptys.setPendingResume(loadResume())
  const startFile = fileFromArgv(process.argv)
  if (startFile) pendingOpenFile = startFile
  setupMenu()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  ptys.killAll()
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  noteRunningPrograms()
  ptys.killAll()
})

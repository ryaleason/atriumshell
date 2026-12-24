import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeTheme, shell } from 'electron'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { PtyManager, expandHome } from './pty'
import { gitBranch } from './git'
import { loadResume, saveResume } from './resume'
import { forgetAccount, forgetAllIncognito, forgetIncognito } from './accounts'
import { setupUpdater } from './updater'
import {
  deleteScrollback,
  loadScrollback,
  loadWorkspace,
  saveScrollback,
  saveWorkspace
} from './store'
import type { AppInfo, SpawnOptions, Workspace } from '../shared/types'
import icon from '../../resources/icon.png?asset'

// Optional overrides, used for development and for README screenshots:
//   ATRIUMSHELL_USER_DATA=<dir>      keep the workspace somewhere other than the normal data folder
//   ATRIUMSHELL_SCREENSHOT=<file.png> render hidden, save a screenshot after a few seconds, then quit
//   ATRIUMSHELL_SCREENSHOT_KEYS=<keys>  comma-separated key presses to send before the screenshot
if (process.env.ATRIUMSHELL_USER_DATA) app.setPath('userData', process.env.ATRIUMSHELL_USER_DATA)
else carryOverFromAgentDeck()

/**
 * The app used to be called AgentDeck. On the first start under the new name, copy the old
 * data folder's workspace, saved output, running programs and accounts across. The old
 * folder is left as it is.
 */
function carryOverFromAgentDeck(): void {
  const dest = app.getPath('userData')
  const src = path.join(app.getPath('appData'), 'agentdeck')
  if (fs.existsSync(path.join(dest, 'workspace.json'))) return
  if (!fs.existsSync(path.join(src, 'workspace.json'))) return
  try {
    fs.mkdirSync(dest, { recursive: true })
    for (const name of ['workspace.json', 'resume.json', 'scrollback', 'accounts']) {
      const from = path.join(src, name)
      if (fs.existsSync(from)) fs.cpSync(from, path.join(dest, name), { recursive: true })
    }
  } catch (err) {
    console.error('Could not copy the AgentDeck data folder:', err)
  }
}
const screenshotPath = process.env.ATRIUMSHELL_SCREENSHOT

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
    title: 'Atriumshell',
    icon,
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
        // ATRIUMSHELL_SCREENSHOT_KEYS="Control+Shift+K,w,a" presses keys first, 300 ms apart.
        for (const combo of (process.env.ATRIUMSHELL_SCREENSHOT_KEYS ?? '').split(',').filter(Boolean)) {
          const parts = combo.split('+')
          const keyCode = parts.pop()!
          const modifiers = parts.map((m) => m.toLowerCase()) as Electron.InputEvent['modifiers']
          win!.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
          if (keyCode.length === 1) win!.webContents.sendInputEvent({ type: 'char', keyCode, modifiers })
          win!.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
          await new Promise((r) => setTimeout(r, 300))
        }
        const image = await win!.webContents.capturePage()
        fs.writeFileSync(screenshotPath, image.toPNG())
        app.quit()
      }, Number(process.env.ATRIUMSHELL_SCREENSHOT_DELAY ?? 4000))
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
ipcMain.on('incognito:forget', (_e, id: string) => {
  ptys.kill(id)
  forgetIncognito(id)
})
ipcMain.on('account:forget', (_e, id: string) => forgetAccount(id))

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

app.whenReady().then(() => {
  // Incognito terminals never come back, so whatever they left behind can go.
  forgetAllIncognito()
  ptys.setPendingResume(loadResume())
  setupMenu()
  createWindow()
  setupUpdater()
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
  forgetAllIncognito()
})

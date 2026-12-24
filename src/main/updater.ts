import { app, BrowserWindow, ipcMain, shell } from 'electron'
import electronUpdater from 'electron-updater'
import type { UpdateStatus } from '../shared/types'

const { autoUpdater } = electronUpdater

const RELEASES = 'https://github.com/ryaleason/atriumshell/releases/latest'
const CHECK_EVERY = 6 * 60 * 60 * 1000

/**
 * Windows (installer) and Linux AppImage can replace themselves. A .deb, a macOS app
 * without a paid Apple certificate, or a copy run from source can't: there we only say
 * a new version is out and link to the download page.
 */
function canInstall(): boolean {
  if (process.platform === 'win32') return true
  if (process.platform === 'linux') return !!process.env.APPIMAGE
  return false
}

let status: UpdateStatus | null = null

function send(next: UpdateStatus): void {
  status = next
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('update:status', next)
}

export function setupUpdater(): void {
  ipcMain.handle('update:status', () => status)
  ipcMain.on('update:install', () => {
    if (status?.state === 'ready') autoUpdater.quitAndInstall()
    else shell.openExternal(RELEASES)
  })

  if (!app.isPackaged) return

  autoUpdater.autoDownload = canInstall()
  autoUpdater.autoInstallOnAppQuit = canInstall()
  autoUpdater.logger = null

  autoUpdater.on('update-available', (info) => {
    send({ state: canInstall() ? 'downloading' : 'available', version: info.version })
  })
  autoUpdater.on('update-downloaded', (info) => {
    send({ state: 'ready', version: info.version })
  })
  autoUpdater.on('error', (err) => {
    // Offline or GitHub unreachable: try again at the next check, say nothing.
    console.warn('update check failed:', err?.message ?? err)
  })

  const check = (): void => {
    autoUpdater.checkForUpdates().catch(() => {})
  }
  setTimeout(check, 10_000)
  setInterval(check, CHECK_EVERY)
}

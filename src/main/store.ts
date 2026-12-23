import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import type { Workspace } from '../shared/types'

export function workspaceFile(): string {
  return path.join(app.getPath('userData'), 'workspace.json')
}

export function loadWorkspace(): Workspace | null {
  try {
    const data = JSON.parse(fs.readFileSync(workspaceFile(), 'utf8'))
    if (data && data.version === 1 && Array.isArray(data.terminals)) return data as Workspace
  } catch {
    // Missing or unreadable: start fresh.
  }
  return null
}

export function saveWorkspace(ws: Workspace): void {
  const file = workspaceFile()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = file + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(ws, null, 2))
  fs.renameSync(tmp, file)
}

/** Saved terminal output, one file per terminal, shown again after a restart. */
function scrollbackFile(id: string): string | null {
  if (!/^[A-Za-z0-9-]+$/.test(id)) return null
  return path.join(app.getPath('userData'), 'scrollback', id + '.txt')
}

export function loadScrollback(id: string): string | null {
  const file = scrollbackFile(id)
  if (!file) return null
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

export function saveScrollback(id: string, data: string): void {
  const file = scrollbackFile(id)
  if (!file) return
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = file + '.tmp'
  fs.writeFileSync(tmp, data)
  fs.renameSync(tmp, file)
}

export function deleteScrollback(id: string): void {
  const file = scrollbackFile(id)
  if (file) fs.rmSync(file, { force: true })
}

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

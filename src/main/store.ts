import { app } from 'electron'
import fs from 'fs'
import path from 'path'
import type { Workspace } from '../shared/types'

/**
 * Write a file so a power cut never leaves it half written: write a temporary file, flush
 * it to the disk, then swap it in.
 */
export function writeFileDurable(file: string, data: string | Uint8Array): void {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = file + '.tmp'
  const fd = fs.openSync(tmp, 'w')
  try {
    fs.writeSync(fd, typeof data === 'string' ? Buffer.from(data) : data)
    fs.fsyncSync(fd)
  } finally {
    fs.closeSync(fd)
  }
  fs.renameSync(tmp, file)
}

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
  writeFileDurable(workspaceFile(), JSON.stringify(ws, null, 2))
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
  writeFileDurable(file, data)
}

export function deleteScrollback(id: string): void {
  const file = scrollbackFile(id)
  if (file) fs.rmSync(file, { force: true })
}

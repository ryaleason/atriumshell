import fs from 'fs'
import path from 'path'
import { expandHome } from './pty'

/**
 * The checked-out branch for a folder, read straight from .git (no git process).
 * A detached HEAD gives the short commit id; outside a repository, null.
 */
export function gitBranch(cwd: string): string | null {
  let dir = expandHome(cwd.trim() || '~')
  for (let i = 0; i < 40; i++) {
    const dotGit = path.join(dir, '.git')
    try {
      const st = fs.statSync(dotGit)
      let gitDir = dotGit
      if (st.isFile()) {
        // Worktrees and submodules: ".git" is a file pointing at the real git dir.
        const m = fs.readFileSync(dotGit, 'utf8').match(/^gitdir:\s*(.+)$/m)
        if (!m) return null
        gitDir = path.resolve(dir, m[1].trim())
      }
      const head = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim()
      const ref = head.match(/^ref:\s*refs\/heads\/(.+)$/)
      return ref ? ref[1] : head.slice(0, 7)
    } catch {
      // No .git here: try the parent folder.
    }
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
  return null
}

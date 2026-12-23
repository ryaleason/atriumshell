import { app } from 'electron'
import fs from 'fs'
import os from 'os'
import path from 'path'

/**
 * Separate AI sign-ins per terminal.
 *
 * A saved account keeps its own folder, so its sign-ins stay between restarts. An incognito
 * terminal gets a throwaway folder that is deleted when the terminal closes, and saves no
 * shell history.
 *
 * What each tool is pointed at:
 *   Claude Code  CLAUDE_CONFIG_DIR
 *   Codex        CODEX_HOME
 *   opencode     XDG_DATA_HOME, only for the opencode command (a shell function), so other
 *                programs in the terminal keep their data
 */

export const INCOGNITO = 'incognito'

const ID = /^[a-zA-Z0-9-]{1,64}$/

function accountsRoot(): string {
  return path.join(app.getPath('userData'), 'accounts')
}

function incognitoRoot(): string {
  return path.join(app.getPath('userData'), 'incognito')
}

/** The folder holding an account's sign-ins, or null for the main account. */
export function accountDir(account: string | undefined, terminalId: string): string | null {
  if (!account) return null
  if (account === INCOGNITO) return ID.test(terminalId) ? path.join(incognitoRoot(), terminalId) : null
  return ID.test(account) ? path.join(accountsRoot(), account) : null
}

export function claudeConfigDir(account: string | undefined, terminalId: string): string {
  const dir = accountDir(account, terminalId)
  return dir ? path.join(dir, 'claude') : path.join(os.homedir(), '.claude')
}

/** Delete a closed incognito terminal's sign-ins. */
export function forgetIncognito(terminalId: string): void {
  if (!ID.test(terminalId)) return
  fs.rmSync(path.join(incognitoRoot(), terminalId), { recursive: true, force: true })
}

/** Delete every incognito folder, for a fresh start (Atriumshell never brings them back). */
export function forgetAllIncognito(): void {
  fs.rmSync(incognitoRoot(), { recursive: true, force: true })
}

/** Delete a saved account's sign-ins. */
export function forgetAccount(account: string): void {
  if (!ID.test(account) || account === INCOGNITO) return
  fs.rmSync(path.join(accountsRoot(), account), { recursive: true, force: true })
}

const q = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`

/** Lines run after the user's own shell startup file. */
function shellLines(dir: string, incognito: boolean): string {
  const lines = [
    `opencode() { XDG_DATA_HOME=${q(path.join(dir, 'opencode-data'))} command opencode "$@"; }`
  ]
  if (incognito) lines.push('unset HISTFILE', 'SAVEHIST=0 2>/dev/null || true')
  return lines.join('\n') + '\n'
}

/**
 * Shell arguments and environment for a terminal on another account. zsh and bash read the
 * user's own startup files first, then the extra lines. Other shells get the environment only.
 */
export function shellSetup(
  shell: string,
  account: string | undefined,
  terminalId: string
): { args: string[]; env: Record<string, string> } | null {
  const dir = accountDir(account, terminalId)
  if (!dir) return null
  const incognito = account === INCOGNITO
  fs.mkdirSync(path.join(dir, 'claude'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'codex'), { recursive: true })
  const env: Record<string, string> = {
    CLAUDE_CONFIG_DIR: path.join(dir, 'claude'),
    CODEX_HOME: path.join(dir, 'codex'),
    ATRIUMSHELL_ACCOUNT: incognito ? 'incognito' : account!
  }
  const name = path.basename(shell)
  const extra = shellLines(dir, incognito)

  if (name === 'zsh') {
    const zdot = path.join(dir, 'zsh')
    fs.mkdirSync(zdot, { recursive: true })
    const userZdot = process.env.ZDOTDIR || os.homedir()
    // Each file reads the user's own, then points zsh back at this folder for the next one.
    const pass = (file: string): string =>
      `ZDOTDIR=${q(userZdot)}\n[ -f "$ZDOTDIR/${file}" ] && . "$ZDOTDIR/${file}"\nZDOTDIR=${q(zdot)}\n`
    fs.writeFileSync(path.join(zdot, '.zshenv'), pass('.zshenv'))
    fs.writeFileSync(path.join(zdot, '.zprofile'), pass('.zprofile'))
    fs.writeFileSync(
      path.join(zdot, '.zshrc'),
      `ZDOTDIR=${q(userZdot)}\n[ -f "$ZDOTDIR/.zshrc" ] && . "$ZDOTDIR/.zshrc"\n${extra}`
    )
    env.ZDOTDIR = zdot
    return { args: [], env }
  }

  if (name === 'bash') {
    const rc = path.join(dir, 'bashrc')
    fs.writeFileSync(rc, `[ -f ~/.bashrc ] && . ~/.bashrc\n${extra}`)
    return { args: ['--rcfile', rc], env }
  }

  return { args: [], env }
}

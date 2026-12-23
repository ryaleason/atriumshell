import crypto from 'crypto'
import zlib from 'zlib'
import type { SessionData } from '../shared/types'

/**
 * The .agentdeck file format: a saved session (terminals, settings, output and what was
 * running) in one file.
 *
 *   bytes 0-3   "AGDK"
 *   byte  4     format version (1)
 *   byte  5     flags: 1 = encrypted
 *   then        gzip of the session as JSON, or, when encrypted:
 *               salt (16) | iv (12) | auth tag (16) | AES-256-GCM ciphertext of that gzip,
 *               with the key derived from the password by scrypt.
 */

const MAGIC = Buffer.from('AGDK')
const VERSION = 1
const FLAG_ENCRYPTED = 1

export type DecodeResult =
  | { ok: true; data: SessionData }
  | { ok: false; needsPassword: true; wrongPassword: boolean }
  | { ok: false; needsPassword: false; error: string }

function keyFor(password: string, salt: Buffer): Buffer {
  return crypto.scryptSync(password, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
}

export function encodeSession(data: SessionData, password?: string): Buffer {
  const packed = zlib.gzipSync(Buffer.from(JSON.stringify(data)))
  const header = Buffer.from([...MAGIC, VERSION, password ? FLAG_ENCRYPTED : 0])
  if (!password) return Buffer.concat([header, packed])
  const salt = crypto.randomBytes(16)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFor(password, salt), iv)
  const body = Buffer.concat([cipher.update(packed), cipher.final()])
  return Buffer.concat([header, salt, iv, cipher.getAuthTag(), body])
}

export function decodeSession(buf: Buffer, password?: string): DecodeResult {
  if (buf.length < 6 || !buf.subarray(0, 4).equals(MAGIC)) {
    return { ok: false, needsPassword: false, error: 'This is not an AgentDeck session file.' }
  }
  if (buf[4] > VERSION) {
    return {
      ok: false,
      needsPassword: false,
      error: 'This file was saved by a newer AgentDeck. Update AgentDeck to open it.'
    }
  }
  let packed = buf.subarray(6)
  if (buf[5] & FLAG_ENCRYPTED) {
    if (!password) return { ok: false, needsPassword: true, wrongPassword: false }
    const salt = packed.subarray(0, 16)
    const iv = packed.subarray(16, 28)
    const tag = packed.subarray(28, 44)
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', keyFor(password, salt), iv)
      decipher.setAuthTag(tag)
      packed = Buffer.concat([decipher.update(packed.subarray(44)), decipher.final()])
    } catch {
      return { ok: false, needsPassword: true, wrongPassword: true }
    }
  }
  try {
    const data = JSON.parse(zlib.gunzipSync(packed).toString('utf8'))
    if (data?.format !== 'agentdeck-session' || !data.workspace) throw new Error('bad')
    return { ok: true, data }
  } catch {
    return { ok: false, needsPassword: false, error: 'The file is damaged and cannot be read.' }
  }
}

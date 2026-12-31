import type { Role, SessionUser } from '../shared/types'

export const SESSION_COOKIE = 'hh_session'
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
// Cloudflare Workers rejects PBKDF2 with more than 100,000 iterations.
const PASSWORD_ITERATIONS = 100_000

const encoder = new TextEncoder()

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function randomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return bytesToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function randomCode(length = 6): string {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  let out = ''
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length]
  }
  return out
}

export async function uniqueCode(
  db: D1Database,
  table: 'requirements' | 'quotations' | 'projects',
  prefix: string,
): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = `${prefix}-${randomCode(6)}`
    const row = await db
      .prepare(`SELECT id FROM ${table} WHERE id = ?`)
      .bind(code)
      .first()
    if (!row) return code
  }
  return `${prefix}-${randomCode(10)}`
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function deriveKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: salt as unknown as BufferSource,
      iterations,
    },
    key,
    256,
  )
  return new Uint8Array(bits)
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16)
  crypto.getRandomValues(salt)
  const hash = await deriveKey(password, salt, PASSWORD_ITERATIONS)
  return `pbkdf2$${PASSWORD_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(hash)}`
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false
  const iterations = Number(parts[1])
  if (!Number.isFinite(iterations) || iterations < 1000) return false
  let salt: Uint8Array
  let expected: Uint8Array
  try {
    salt = base64ToBytes(parts[2]!)
    expected = base64ToBytes(parts[3]!)
  } catch {
    return false
  }
  let actual: Uint8Array
  try {
    actual = await deriveKey(password, salt, iterations)
  } catch {
    return false
  }
  if (actual.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < actual.length; i++) diff |= actual[i]! ^ expected[i]!
  return diff === 0
}

type SessionRow = {
  id: string
  role: string
  full_name: string
  email: string
  phone: string
}

export async function createSession(
  db: D1Database,
  userId: string,
): Promise<string> {
  const token = randomToken(32)
  const id = await sha256Hex(token)
  const now = Date.now()
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    db
      .prepare(
        'INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
      )
      .bind(id, userId, now + SESSION_TTL_MS, now),
  ])
  return token
}

export async function userFromSession(
  db: D1Database,
  token: string,
): Promise<SessionUser | null> {
  if (!token) return null
  const id = await sha256Hex(token)
  const row = await db
    .prepare(
      `SELECT u.id, u.role, u.full_name, u.email, u.phone
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > ?`,
    )
    .bind(id, Date.now())
    .first<SessionRow>()
  if (!row) return null
  return {
    id: row.id,
    role: (row.role === 'admin' ? 'admin' : 'customer') as Role,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
  }
}

export async function destroySession(
  db: D1Database,
  token: string,
): Promise<void> {
  const id = await sha256Hex(token)
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run()
}

import type { Context } from 'hono'
import type { Env } from './auth'
import { sendEmail } from './email'
import { base64ToBytes, bytesToBase64, randomCode } from './security'

export type AppContext = {
  Bindings: Env
  Variables: { db: D1Database; user: SessionUser }
}

import type { SessionUser } from '../shared/types'

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export function fail(status: number, message: string): never {
  throw new HttpError(status, message)
}

export async function readJson(
  c: Context<AppContext>,
): Promise<Record<string, unknown>> {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    fail(400, 'The request body is not valid JSON.')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    fail(400, 'The request body must be a JSON object.')
  }
  return body as Record<string, unknown>
}

type TextOptions = { min?: number; max: number; optional?: boolean }

export function text(
  value: unknown,
  label: string,
  options: TextOptions,
): string {
  if (value === undefined || value === null) {
    if (options.optional) return ''
    fail(400, `${label} is required.`)
  }
  if (typeof value !== 'string') fail(400, `${label} must be text.`)
  const trimmed = value.trim()
  if (!trimmed) {
    const min = options.min ?? (options.optional ? 0 : 1)
    if (options.optional && min === 0) return ''
    fail(400, `${label} is required.`)
  }
  const min = options.min ?? (options.optional ? 0 : 1)
  if (trimmed.length < min) {
    fail(400, `${label} must be at least ${min} characters.`)
  }
  if (trimmed.length > options.max) {
    fail(400, `${label} must be at most ${options.max} characters.`)
  }
  return trimmed
}

export function emailField(value: unknown, label = 'Email address'): string {
  const email = text(value, label, { max: 254 }).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    fail(400, 'Enter a valid email address.')
  }
  return email
}

export function phoneField(
  value: unknown,
  label = 'Phone number',
  optional = false,
): string {
  if (optional && (value === undefined || value === null || value === '')) {
    return ''
  }
  const phone = text(value, label, { max: 20 })
  if (!/^\+?[\d\s()-]+$/.test(phone)) {
    fail(400, 'Enter a valid phone number.')
  }
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) {
    fail(400, 'Enter a valid phone number (7 to 15 digits).')
  }
  return phone
}

export function passwordField(value: unknown, label = 'Password'): string {
  if (typeof value !== 'string' || !value) fail(400, `${label} is required.`)
  if (value.length < 8) fail(400, `${label} must be at least 8 characters.`)
  if (value.length > 100) fail(400, `${label} is too long.`)
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    fail(400, `${label} must include a letter and a number.`)
  }
  return value
}

export function intField(
  value: unknown,
  label: string,
  options: { min: number; max: number },
): number {
  const num =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : Number.NaN
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    fail(400, `${label} must be a whole number.`)
  }
  if (num < options.min || num > options.max) {
    fail(
      400,
      `${label} must be between ${options.min.toLocaleString('en-IN')} and ${options.max.toLocaleString('en-IN')}.`,
    )
  }
  return num
}

export function enumField<T extends string>(
  value: unknown,
  label: string,
  allowed: readonly T[],
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    fail(400, `Choose a valid ${label}.`)
  }
  return value as T
}

export function dateField(
  value: unknown,
  label: string,
  optional = false,
): string {
  if (optional && (value === undefined || value === null || value === '')) {
    return ''
  }
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    fail(400, `${label} must be a date in YYYY-MM-DD format.`)
  }
  const parsed = new Date(`${value}T00:00:00Z`)
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    fail(400, `${label} is not a valid date.`)
  }
  return value
}

export function likeParam(query: string): string {
  return `%${query.replace(/[\\%_]/g, '\\$&')}%`
}

export function pageParams(
  c: Context<AppContext>,
  defaultSize = 8,
  maxSize = 50,
): { page: number; pageSize: number; offset: number } {
  const rawPage = Number(c.req.query('page') || '1')
  const rawSize = Number(c.req.query('pageSize') || String(defaultSize))
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const pageSize =
    Number.isInteger(rawSize) && rawSize > 0 ? Math.min(maxSize, rawSize) : defaultSize
  return { page, pageSize, offset: (page - 1) * pageSize }
}

// ---------------------------------------------------------------------------
// File uploads
// ---------------------------------------------------------------------------

export const MAX_UPLOAD_BYTES = 1_250_000

const MIME_CHECKS: Record<string, (bytes: Uint8Array) => boolean> = {
  'application/pdf': (b) =>
    b.length > 5 &&
    b[0] === 0x25 &&
    b[1] === 0x50 &&
    b[2] === 0x44 &&
    b[3] === 0x46 &&
    b[4] === 0x2d,
  'image/png': (b) =>
    b.length > 8 &&
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47,
  'image/jpeg': (b) =>
    b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/gif': (b) =>
    b.length > 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46,
  'image/webp': (b) =>
    b.length > 12 &&
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50,
}

export type ParsedUpload = {
  name: string
  mime: string
  size: number
  data: string
}

export function parseUpload(
  value: unknown,
  options: { imagesOnly?: boolean } = {},
): ParsedUpload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    fail(400, 'The attachment is not valid.')
  }
  const raw = value as Record<string, unknown>
  const mime = typeof raw.mime === 'string' ? raw.mime.toLowerCase().trim() : ''
  if (!MIME_CHECKS[mime]) {
    fail(400, 'Only PDF, PNG, JPG, GIF and WebP files are allowed.')
  }
  if (options.imagesOnly && !mime.startsWith('image/')) {
    fail(400, 'Only image files (PNG, JPG, GIF, WebP) are allowed here.')
  }
  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    fail(400, 'The attachment needs a file name.')
  }
  const name =
    raw.name
      .trim()
      .replace(/[\\/\u0000-\u001f]/g, '_')
      .slice(0, 120) || 'attachment'
  if (typeof raw.data !== 'string' || !raw.data) {
    fail(400, 'The attachment is empty.')
  }
  const dataPart = (
    raw.data.includes(',') ? raw.data.slice(raw.data.indexOf(',') + 1) : raw.data
  ).replace(/\s+/g, '')
  if (dataPart.length > Math.ceil(MAX_UPLOAD_BYTES / 3) * 4 + 8) {
    fail(400, `"${name}" is too large. Each file must be 1.2 MB or smaller.`)
  }
  let bytes: Uint8Array
  try {
    bytes = base64ToBytes(dataPart)
  } catch {
    fail(400, 'The attachment is not valid base64 data.')
  }
  if (!bytes.length) fail(400, 'The attachment is empty.')
  if (bytes.length > MAX_UPLOAD_BYTES) {
    fail(400, `"${name}" is too large. Each file must be 1.2 MB or smaller.`)
  }
  if (!MIME_CHECKS[mime]!(bytes)) {
    fail(400, `The file "${name}" does not match its type (${mime}).`)
  }
  return { name, mime, size: bytes.length, data: bytesToBase64(bytes) }
}

export function fileHeaders(
  mime: string,
  filename: string,
  inline: boolean,
): Record<string, string> {
  const asciiName = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  return {
    'Content-Type': mime,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  }
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function notify(
  c: Context<AppContext>,
  userId: string,
  type: string,
  title: string,
  body: string,
  link = '',
): Promise<void> {
  const db = c.get('db')
  await db
    .prepare(
      `INSERT INTO notifications (id, user_id, type, title, body, link, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), userId, type, title, body, link, Date.now())
    .run()
  if (c.env.RESEND_API_KEY && c.env.MAIL_FROM) {
    const user = await db
      .prepare('SELECT email, full_name FROM users WHERE id = ?')
      .bind(userId)
      .first<{ email: string; full_name: string }>()
    if (user) {
      const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin
      await sendEmail(
        c.env,
        user.email,
        `[Helping Hands] ${title}`,
        `Hi ${user.full_name},\n\n${body}\n\nOpen Helping Hands: ${origin}${link}\n`,
      )
    }
  }
}

export async function notifyAdmins(
  c: Context<AppContext>,
  type: string,
  title: string,
  body: string,
  link = '',
): Promise<void> {
  const admins = await c
    .get('db')
    .prepare("SELECT id FROM users WHERE role = 'admin'")
    .all<{ id: string }>()
  for (const admin of admins.results) {
    await notify(c, admin.id, type, title, body, link)
  }
}

export function preview(value: string, max = 120): string {
  const clean = value.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

export { randomCode }

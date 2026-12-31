import type { Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { SessionInfo } from '../../shared/types'
import { DEFAULT_ADMIN_EMAIL } from '../../shared/types'
import { appOrigin, isLoopbackHost } from '../auth'
import { sendEmail } from '../email'
import {
  emailField,
  fail,
  notify,
  notifyAdmins,
  passwordField,
  phoneField,
  preview,
  readJson,
  text,
  type AppContext,
} from '../http'
import {
  toSessionUser,
  type UserRow,
} from '../mappers'
import {
  createSession,
  destroySession,
  hashPassword,
  randomToken,
  SESSION_COOKIE,
  SESSION_TTL_MS,
  sha256Hex,
  userFromSession,
  verifyPassword,
} from '../security'

export function registerAuthRoutes(app: Hono<AppContext>) {
  const startSession = async (c: Context<AppContext>, userId: string) => {
    const token = await createSession(c.get('db'), userId)
    const origin = appOrigin(c.req.raw, c.env) ?? new URL(c.req.url).origin
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: origin.startsWith('https://'),
      path: '/',
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
    })
  }

  app.use(
    '/api/auth/*',
    bodyLimit({
      maxSize: 64 * 1024,
      onError: (c) => c.json({ error: 'Request is too large.' }, 413),
    }),
  )

  app.get('/api/session', async (c) => {
    const db = c.get('db')
    const token = getCookie(c, SESSION_COOKIE)
    const user = token ? await userFromSession(db, token) : null
    const local = isLoopbackHost(new URL(c.req.url).hostname)
    const defaultAdminRow =
      local && !c.env.ADMIN_EMAIL
        ? await db
            .prepare('SELECT id FROM users WHERE email = ?')
            .bind(DEFAULT_ADMIN_EMAIL)
            .first()
        : null
    const info: SessionInfo = {
      user,
      database: true,
      local,
      emailConfigured: Boolean(c.env.RESEND_API_KEY && c.env.MAIL_FROM),
      defaultAdmin: Boolean(defaultAdminRow),
    }
    return c.json(info)
  })

  app.post('/api/auth/register', async (c) => {
    const db = c.get('db')
    const body = await readJson(c)
    const fullName = text(body.fullName, 'Full name', { min: 2, max: 80 })
    const email = emailField(body.email)
    const phone = phoneField(body.phone)
    const password = passwordField(body.password)
    if (body.confirmPassword !== password) {
      fail(400, 'Passwords do not match.')
    }
    const existing = await db
      .prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first()
    if (existing) {
      fail(409, 'An account with this email already exists. Try signing in instead.')
    }
    const id = crypto.randomUUID()
    const now = Date.now()
    const hash = await hashPassword(password)
    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO users (id, role, full_name, email, phone, password_hash, created_at, updated_at)
             VALUES (?, 'customer', ?, ?, ?, ?, ?, ?)`,
          )
          .bind(id, fullName, email, phone, hash, now, now),
        db
          .prepare(
            'INSERT INTO customer_profiles (user_id, updated_at) VALUES (?, ?)',
          )
          .bind(id, now),
      ])
    } catch (error) {
      if (String(error).includes('UNIQUE')) {
        fail(409, 'An account with this email already exists. Try signing in instead.')
      }
      throw error
    }
    await startSession(c, id)
    const user = { id, role: 'customer' as const, fullName, email, phone }
    await notify(
      c,
      id,
      'welcome',
      'Welcome to Helping Hands',
      'Your account is ready. Submit your first requirement and our team will send you a quotation.',
      '/app/requirements/new',
    )
    return c.json({ user }, 201)
  })

  app.post('/api/auth/login', async (c) => {
    const db = c.get('db')
    const body = await readJson(c)
    const email = emailField(body.email)
    const password = typeof body.password === 'string' ? body.password : ''
    if (!password) fail(400, 'Password is required.')
    const row = await db
      .prepare(
        'SELECT id, role, full_name, email, phone, password_hash FROM users WHERE email = ?',
      )
      .bind(email)
      .first<UserRow>()
    if (!row || !row.password_hash || !(await verifyPassword(password, row.password_hash))) {
      fail(401, 'Incorrect email or password.')
    }
    const portal =
      body.portal === 'admin'
        ? 'admin'
        : body.portal === 'customer'
          ? 'customer'
          : null
    if (portal === 'admin' && row.role !== 'admin') {
      fail(403, 'This account does not have admin access.')
    }
    if (portal === 'customer' && row.role === 'admin') {
      fail(403, 'Use the admin sign-in page for this account.')
    }
    await startSession(c, row.id)
    return c.json({ user: toSessionUser(row) })
  })

  app.post('/api/auth/logout', async (c) => {
    const db = c.get('db')
    const token = getCookie(c, SESSION_COOKIE)
    if (token) await destroySession(db, token)
    deleteCookie(c, SESSION_COOKIE, { path: '/' })
    return c.json({ ok: true })
  })

  app.post('/api/auth/forgot-password', async (c) => {
    const db = c.get('db')
    const body = await readJson(c)
    const email = emailField(body.email)
    const row = await db
      .prepare('SELECT id, full_name FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string; full_name: string }>()
    const generic =
      'If an account exists for this email, password reset instructions are ready.'
    if (!row) {
      return c.json({ ok: true, emailSent: false, message: generic })
    }
    const raw = randomToken(32)
    const hash = await sha256Hex(raw)
    const now = Date.now()
    await db.batch([
      db
        .prepare(
          'UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL',
        )
        .bind(now, row.id),
      db
        .prepare(
          'INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(crypto.randomUUID(), row.id, hash, now + 30 * 60 * 1000, now),
    ])
    const origin = appOrigin(c.req.raw, c.env) ?? new URL(c.req.url).origin
    const resetUrl = `${origin}/reset-password?token=${raw}`
    const sent = await sendEmail(
      c.env,
      email,
      '[Helping Hands] Reset your password',
      `Hi ${row.full_name},\n\nUse this link within 30 minutes to reset your password:\n${resetUrl}\n\nIf you did not ask for this, ignore this email.\n`,
    )
    return c.json({
      ok: true,
      emailSent: sent,
      message: sent
        ? 'We sent a password reset link to your email. The link is valid for 30 minutes.'
        : 'Email delivery is not configured, so here is your secure reset link. It is valid for 30 minutes.',
      ...(sent ? {} : { resetUrl }),
    })
  })

  app.post('/api/auth/reset-password', async (c) => {
    const db = c.get('db')
    const body = await readJson(c)
    const token = text(body.token, 'Reset token', { max: 200 })
    const password = passwordField(body.password, 'New password')
    if (body.confirmPassword !== password) {
      fail(400, 'Passwords do not match.')
    }
    const hash = await sha256Hex(token)
    const now = Date.now()
    const row = await db
      .prepare(
        'SELECT id, user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?',
      )
      .bind(hash, now)
      .first<{ id: string; user_id: string }>()
    if (!row) {
      fail(400, 'This reset link is invalid or has expired. Request a new one.')
    }
    const newHash = await hashPassword(password)
    await db.batch([
      db
        .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
        .bind(newHash, now, row.user_id),
      db
        .prepare('UPDATE password_resets SET used_at = ? WHERE id = ?')
        .bind(now, row.id),
      db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.user_id),
    ])
    return c.json({ ok: true })
  })

  app.post('/api/contact', async (c) => {
    const db = c.get('db')
    const body = await readJson(c)
    const name = text(body.name, 'Name', { min: 2, max: 80 })
    const email = emailField(body.email)
    const phone = phoneField(body.phone, 'Phone number', true)
    const subject = text(body.subject, 'Subject', { min: 3, max: 120 })
    const message = text(body.message, 'Message', { min: 10, max: 3000 })
    await db
      .prepare(
        'INSERT INTO contact_messages (id, name, email, phone, subject, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(crypto.randomUUID(), name, email, phone, subject, message, Date.now())
      .run()
    await notifyAdmins(
      c,
      'support_request',
      'New support request',
      `${name} (${email}): ${preview(subject, 80)} — ${preview(message, 100)}`,
      '',
    )
    return c.json({ ok: true }, 201)
  })
}

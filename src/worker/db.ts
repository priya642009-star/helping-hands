import { DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_PASSWORD } from '../shared/types'
import type { Env } from './auth'
import { hashPassword } from './security'

const schema = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('customer', 'admin')),
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS customer_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    company TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    used_at INTEGER,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS requirements (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    project_type TEXT NOT NULL DEFAULT 'personal',
    target_audience TEXT NOT NULL DEFAULT '',
    required_features TEXT NOT NULL DEFAULT '',
    design_style TEXT NOT NULL DEFAULT '',
    budget_min INTEGER,
    budget_max INTEGER,
    expected_delivery TEXT NOT NULL DEFAULT '',
    reference_links TEXT NOT NULL DEFAULT '',
    additional_instructions TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'submitted',
    admin_note TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS requirements_user ON requirements(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS requirements_status ON requirements(status, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS requirement_attachments (
    id TEXT PRIMARY KEY,
    requirement_id TEXT NOT NULL REFERENCES requirements(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    data TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS requirement_attachments_req ON requirement_attachments(requirement_id)`,
  `CREATE TABLE IF NOT EXISTS quotations (
    id TEXT PRIMARY KEY,
    requirement_id TEXT NOT NULL REFERENCES requirements(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    scope TEXT NOT NULL,
    cost INTEGER NOT NULL,
    timeline TEXT NOT NULL,
    payment_terms TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft',
    response_note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    sent_at INTEGER,
    responded_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS quotations_requirement ON quotations(requirement_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS quotations_user ON quotations(user_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    requirement_id TEXT NOT NULL REFERENCES requirements(id),
    quotation_id TEXT REFERENCES quotations(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'approved',
    priority TEXT NOT NULL DEFAULT 'medium',
    progress INTEGER NOT NULL DEFAULT 0,
    expected_completion TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    completed_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS projects_user ON projects(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS projects_requirement ON projects(requirement_id)`,
  `CREATE TABLE IF NOT EXISTS project_milestones (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    due_date TEXT,
    done INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS project_milestones_project ON project_milestones(project_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS project_updates (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    note TEXT NOT NULL DEFAULT '',
    screenshot_name TEXT,
    screenshot_mime TEXT,
    screenshot_size INTEGER,
    screenshot_data TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS project_updates_project ON project_updates(project_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS deliverables (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    data TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS deliverables_project ON deliverables(project_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT,
    sender_id TEXT NOT NULL,
    sender_role TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    attachment_name TEXT,
    attachment_mime TEXT,
    attachment_size INTEGER,
    attachment_data TEXT,
    read_by_customer INTEGER,
    read_by_admin INTEGER,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS messages_thread ON messages(user_id, project_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    link TEXT NOT NULL DEFAULT '',
    read_at INTEGER,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS feedback (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS feedback_project ON feedback(project_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
]

const ready = new WeakMap<D1Database, Promise<void>>()

export function ensureSchema(db: D1Database): Promise<void> {
  let pending = ready.get(db)
  if (!pending) {
    pending = db
      .batch(schema.map((sql) => db.prepare(sql)))
      .then(() => undefined)
      .catch((error) => {
        ready.delete(db)
        throw error
      })
    ready.set(db, pending)
  }
  return pending
}

type AdminRow = { id: string; role: string }

async function ensureAdmin(
  db: D1Database,
  env: Env,
  local: boolean,
): Promise<void> {
  const email = (env.ADMIN_EMAIL || '').trim().toLowerCase()
  const password = env.ADMIN_PASSWORD || ''
  if (email && password.length >= 8) {
    const existing = await db
      .prepare('SELECT id, role FROM users WHERE email = ?')
      .bind(email)
      .first<AdminRow>()
    if (existing) {
      if (existing.role !== 'admin') {
        await db
          .prepare(
            "UPDATE users SET role = 'admin', updated_at = ? WHERE id = ?",
          )
          .bind(Date.now(), existing.id)
          .run()
      }
      return
    }
    const now = Date.now()
    const hash = await hashPassword(password)
    await db
      .prepare(
        `INSERT OR IGNORE INTO users (id, role, full_name, email, phone, password_hash, created_at, updated_at)
         VALUES (?, 'admin', 'Administrator', ?, '', ?, ?, ?)`,
      )
      .bind(crypto.randomUUID(), email, hash, now, now)
      .run()
    return
  }
  // On a loopback (local) origin only, create a clearly named preview admin.
  if (!local) return
  const existing = await db
    .prepare('SELECT id FROM users WHERE email = ?')
    .bind(DEFAULT_ADMIN_EMAIL)
    .first()
  if (existing) return
  const now = Date.now()
  const hash = await hashPassword(DEFAULT_ADMIN_PASSWORD)
  await db
    .prepare(
      `INSERT OR IGNORE INTO users (id, role, full_name, email, phone, password_hash, created_at, updated_at)
       VALUES (?, 'admin', 'Administrator', ?, '', ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), DEFAULT_ADMIN_EMAIL, hash, now, now)
    .run()
}

type PendingPrepare = Promise<void> & { key?: string }
const prepared = new WeakMap<D1Database, PendingPrepare>()

/** Creates tables when needed and seeds the configured admin account. */
export function prepareDb(
  db: D1Database,
  env: Env,
  local: boolean,
): Promise<void> {
  const key = JSON.stringify([env.ADMIN_EMAIL || '', env.ADMIN_PASSWORD || '', local])
  const cached = prepared.get(db)
  if (cached && cached.key === key) return cached
  const pending = (async () => {
    await ensureSchema(db)
    await ensureAdmin(db, env, local)
  })() as PendingPrepare
  pending.key = key
  prepared.set(db, pending)
  pending.catch(() => prepared.delete(db))
  return pending
}

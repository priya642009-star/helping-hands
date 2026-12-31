import type { Hono } from 'hono'
import { fail, fileHeaders, type AppContext } from '../http'
import { base64ToBytes } from '../security'

type FileRow = {
  filename: string
  mime: string
  data: string
  owner_id: string
}

function fileResponse(row: FileRow, inline: boolean): Response {
  let bytes: Uint8Array
  try {
    bytes = base64ToBytes(row.data)
  } catch {
    fail(500, 'The stored file could not be read.')
  }
  return new Response(bytes.buffer as ArrayBuffer, {
    status: 200,
    headers: fileHeaders(row.mime, row.filename, inline),
  })
}

export function registerFileRoutes(app: Hono<AppContext>) {
  app.get('/api/files/requirement/:id', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const row = await db
      .prepare(
        `SELECT a.filename, a.mime, a.data, r.user_id AS owner_id
         FROM requirement_attachments a JOIN requirements r ON r.id = a.requirement_id
         WHERE a.id = ?`,
      )
      .bind(c.req.param('id'))
      .first<FileRow>()
    if (!row) fail(404, 'File not found.')
    if (user.role !== 'admin' && row.owner_id !== user.id) {
      fail(404, 'File not found.')
    }
    return fileResponse(row, false)
  })

  app.get('/api/files/message/:id', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const row = await db
      .prepare(
        `SELECT attachment_name AS filename, attachment_mime AS mime, attachment_data AS data, user_id AS owner_id
         FROM messages WHERE id = ? AND attachment_data IS NOT NULL`,
      )
      .bind(c.req.param('id'))
      .first<FileRow>()
    if (!row) fail(404, 'File not found.')
    if (user.role !== 'admin' && row.owner_id !== user.id) {
      fail(404, 'File not found.')
    }
    return fileResponse(row, false)
  })

  app.get('/api/files/deliverable/:id', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const row = await db
      .prepare(
        `SELECT d.filename, d.mime, d.data, p.user_id AS owner_id
         FROM deliverables d JOIN projects p ON p.id = d.project_id
         WHERE d.id = ?`,
      )
      .bind(c.req.param('id'))
      .first<FileRow>()
    if (!row) fail(404, 'File not found.')
    if (user.role !== 'admin' && row.owner_id !== user.id) {
      fail(404, 'File not found.')
    }
    return fileResponse(row, false)
  })

  app.get('/api/files/update/:id', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const row = await db
      .prepare(
        `SELECT u.screenshot_name AS filename, u.screenshot_mime AS mime, u.screenshot_data AS data, p.user_id AS owner_id
         FROM project_updates u JOIN projects p ON p.id = u.project_id
         WHERE u.id = ? AND u.screenshot_data IS NOT NULL`,
      )
      .bind(c.req.param('id'))
      .first<FileRow>()
    if (!row) fail(404, 'File not found.')
    if (user.role !== 'admin' && row.owner_id !== user.id) {
      fail(404, 'File not found.')
    }
    return fileResponse(row, row.mime.startsWith('image/'))
  })
}

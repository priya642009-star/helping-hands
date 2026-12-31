import type { Hono } from 'hono'
import { fail, readJson, type AppContext } from '../http'
import { toNotification, type NotificationRow } from '../mappers'

export function registerNotificationRoutes(app: Hono<AppContext>) {
  app.get('/api/notifications', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const [rows, unread] = await Promise.all([
      db
        .prepare(
          'SELECT id, type, title, body, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 60',
        )
        .bind(user.id)
        .all<NotificationRow>(),
      db
        .prepare(
          'SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL',
        )
        .bind(user.id)
        .first<{ n: number }>(),
    ])
    return c.json({
      notifications: rows.results.map(toNotification),
      unread: unread?.n || 0,
    })
  })

  app.post('/api/notifications/read', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const body = await readJson(c)
    const now = Date.now()
    if (body.all === true) {
      await db
        .prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL')
        .bind(now, user.id)
        .run()
      return c.json({ ok: true })
    }
    if (typeof body.id !== 'string' || !body.id) {
      fail(400, 'Choose a notification to mark as read.')
    }
    await db
      .prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL')
      .bind(now, body.id, user.id)
      .run()
    return c.json({ ok: true })
  })
}

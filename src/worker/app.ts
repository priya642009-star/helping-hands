import { isSameOriginRequest } from '@freebuff/auth'
import { Hono, type MiddlewareHandler } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { bodyLimit } from 'hono/body-limit'
import { getCookie } from 'hono/cookie'
import type { Role } from '../shared/types'
import { appOrigin, isLoopbackHost } from './auth'
import { prepareDb } from './db'
import { fail, HttpError, type AppContext } from './http'
import { registerAdminRoutes } from './routes/admin'
import { registerAuthRoutes } from './routes/auth'
import { registerCustomerRoutes } from './routes/customer'
import { registerFileRoutes } from './routes/files'
import { registerNotificationRoutes } from './routes/notifications'
import { SESSION_COOKIE, userFromSession } from './security'

export function createApp() {
  const app = new Hono<AppContext>()

  app.get('/api/health', (c) => c.json({ ok: true }))

  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    await next()
  })

  app.use(
    '/api/*',
    bodyLimit({
      maxSize: 12 * 1024 * 1024,
      onError: (c) => c.json({ error: 'Request is too large.' }, 413),
    }),
  )

  app.use('/api/*', async (c, next) => {
    if (!c.env.DB) {
      return c.json(
        { error: 'The database is not configured yet. Please try again later.' },
        503,
      )
    }
    const local = isLoopbackHost(new URL(c.req.url).hostname)
    await prepareDb(c.env.DB, c.env, local)
    c.set('db', c.env.DB)
    await next()
  })

  // Refuse state-changing requests that come from another origin.
  app.use('/api/*', async (c, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const origin = appOrigin(c.req.raw, c.env) ?? new URL(c.req.url).origin
      if (!isSameOriginRequest(c.req.raw, origin)) {
        return c.json({ error: 'Cross-origin request refused.' }, 403)
      }
    }
    await next()
  })

  const authenticate: MiddlewareHandler<AppContext> = async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE)
    const user = token ? await userFromSession(c.get('db'), token) : null
    if (!user) fail(401, 'Please sign in to continue.')
    c.set('user', user)
    await next()
  }

  const requireRole =
    (role: Role): MiddlewareHandler<AppContext> =>
    async (c, next) => {
      if (c.get('user').role !== role) {
        fail(
          403,
          role === 'admin'
            ? 'Admin access is required.'
            : 'This area is for customer accounts.',
        )
      }
      await next()
    }

  app.use('/api/app/*', authenticate, requireRole('customer'))
  app.use('/api/admin/*', authenticate, requireRole('admin'))
  app.use('/api/files/*', authenticate)
  app.use('/api/notifications', authenticate)
  app.use('/api/notifications/*', authenticate)

  registerAuthRoutes(app)
  registerNotificationRoutes(app)
  registerFileRoutes(app)
  registerCustomerRoutes(app)
  registerAdminRoutes(app)

  app.notFound((c) =>
    c.req.path === '/api' || c.req.path.startsWith('/api/')
      ? c.json({ error: 'Endpoint not found.' }, 404)
      : c.env.ASSETS.fetch(c.req.raw),
  )
  app.onError((error, c) => {
    if (error instanceof HttpError) {
      return c.json(
        { error: error.message },
        error.status as ContentfulStatusCode,
      )
    }
    console.error(
      'Unhandled API error:',
      error instanceof Error ? error.message : String(error),
    )
    return c.json({ error: 'Something went wrong. Please try again.' }, 500)
  })

  return app
}

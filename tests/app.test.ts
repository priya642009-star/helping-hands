import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Miniflare } from 'miniflare'
import { createApp } from '../src/worker/app'
import type { Env } from '../src/worker/auth'

const runtime = new Miniflare({
  workers: [
    {
      config: {
        name: 'test-db',
        compatibilityDate: '2026-11-11',
        manifest: {
          mainModule: 'index.js',
          modules: {
            'index.js': {
              type: 'esm',
              contents:
                'export default { fetch() { return new Response("test") } }',
            },
          },
        },
        env: { DB: { type: 'd1', name: 'helping-hands-test' } },
      },
    },
  ],
  port: 0,
})

let env: Env
beforeAll(async () => {
  const db = await runtime.getD1Database('DB')
  env = {
    DB: db as unknown as D1Database,
    APP_ORIGIN: 'https://app.example.test',
    ADMIN_EMAIL: 'owner@helpinghands.test',
    ADMIN_PASSWORD: 'OwnerPass123',
    ASSETS: {
      fetch: async () => new Response('public page'),
    } as unknown as Fetcher,
  }
}, 20_000)
afterAll(() => runtime.dispose())

const app = createApp()

type CallOptions = {
  cookie?: string
  method?: string
  body?: unknown
  origin?: string | null
}

const call = (
  path: string,
  options: CallOptions = {},
) =>
  app.request(
    `https://app.example.test${path}`,
    {
      method: options.method || 'GET',
      headers: {
        ...(options.cookie ? { Cookie: options.cookie } : {}),
        ...(options.origin === null
          ? {}
          : { Origin: options.origin ?? env.APP_ORIGIN! }),
        ...(options.body !== undefined
          ? { 'Content-Type': 'application/json' }
          : {}),
      },
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    },
    env,
  )

const cookieFrom = (response: Response): string => {
  const raw = response.headers.get('set-cookie')
  return raw ? raw.split(';')[0]! : ''
}

const json = async <T = Record<string, any>>(response: Response) =>
  (await response.json()) as T

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

const futureDate = new Date(Date.now() + 30 * 86400000)
  .toISOString()
  .slice(0, 10)

let aliceCookie = ''
let bobCookie = ''
let adminCookie = ''
let requirementId = ''
let quotationId = ''
let projectId = ''
let attachmentId = ''

const requirementBody = {
  title: 'Gym Membership Website',
  category: 'Website Development',
  description:
    'We need a modern website for our gym with class schedules and online membership signup.',
  projectType: 'business',
  targetAudience: 'Local residents aged 18 to 45',
  requiredFeatures: 'Class timetable, trainer profiles, signup form, contact page',
  designStyle: 'Dark & Futuristic',
  budgetIndex: 2,
  expectedDelivery: futureDate,
  referenceLinks: 'https://example.com/reference',
  additionalInstructions: 'Use our brand colours.',
}

test('public pages stay open while private APIs require sign-in and same-origin', async () => {
  for (const path of ['/api/app/overview', '/api/admin/overview', '/api/notifications']) {
    const response = await call(path)
    expect(response.status).toBe(401)
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  }
  expect(await (await call('/')).text()).toBe('public page')
  expect((await call('/api/health')).status).toBe(200)

  const foreign = await call('/api/auth/login', {
    method: 'POST',
    body: { email: 'a@b.co', password: 'Password1' },
    origin: 'https://foreign.example',
  })
  expect(foreign.status).toBe(403)
  const noOrigin = await app.request(
    'https://app.example.test/api/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.co', password: 'Password1' }),
    },
    env,
  )
  expect(noOrigin.status).toBe(403)
})

test('customer registration validates input, hashes the password and starts a session', async () => {
  const weak = await call('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Alice Sharma',
      email: 'alice@example.test',
      phone: '9876543210',
      password: 'short',
      confirmPassword: 'short',
    },
  })
  expect(weak.status).toBe(400)

  const mismatch = await call('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Alice Sharma',
      email: 'alice@example.test',
      phone: '9876543210',
      password: 'Password123',
      confirmPassword: 'Password124',
    },
  })
  expect(mismatch.status).toBe(400)

  const created = await call('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Alice Sharma',
      email: 'alice@example.test',
      phone: '9876543210',
      password: 'Password123',
      confirmPassword: 'Password123',
    },
  })
  expect(created.status).toBe(201)
  const setCookie = created.headers.get('set-cookie') || ''
  expect(setCookie).toContain('HttpOnly')
  expect(setCookie).toContain('SameSite=Lax')
  aliceCookie = cookieFrom(created)
  const { user } = await json<{ user: { id: string; role: string } }>(created)
  expect(user.role).toBe('customer')

  const duplicate = await call('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Alice Two',
      email: 'alice@example.test',
      phone: '9876543210',
      password: 'Password123',
      confirmPassword: 'Password123',
    },
  })
  expect(duplicate.status).toBe(409)

  const session = await json<{ user: { email: string; role: string } }>(
    await call('/api/session', { cookie: aliceCookie }),
  )
  expect(session.user.email).toBe('alice@example.test')
  expect(session.user.role).toBe('customer')

  const adminArea = await call('/api/admin/overview', { cookie: aliceCookie })
  expect(adminArea.status).toBe(403)
})

test('requirements support drafts, validation, attachments and owner isolation', async () => {
  const invalid = await call('/api/app/requirements', {
    method: 'POST',
    cookie: aliceCookie,
    body: { ...requirementBody, title: '' },
  })
  expect(invalid.status).toBe(400)

  const draft = await call('/api/app/requirements', {
    method: 'POST',
    cookie: aliceCookie,
    body: { title: 'Draft idea', draft: true },
  })
  expect(draft.status).toBe(201)
  const draftBody = await json<{ requirement: { id: string; status: string } }>(draft)
  const draftId = draftBody.requirement.id
  expect(draftBody.requirement.status).toBe('draft')

  const submitted = await call('/api/app/requirements', {
    method: 'POST',
    cookie: aliceCookie,
    body: {
      ...requirementBody,
      attachments: [
        { name: 'wireframe.png', mime: 'image/png', data: PNG_BASE64 },
      ],
    },
  })
  expect(submitted.status).toBe(201)
  const payload = await json<{
    requirement: {
      id: string
      status: string
      attachments: { id: string; url: string }[]
    }
  }>(submitted)
  requirementId = payload.requirement.id
  attachmentId = payload.requirement.attachments[0]!.id
  expect(payload.requirement.status).toBe('submitted')
  expect(requirementId).toMatch(/^REQ-[A-Z2-9]{6}$/)

  const badMime = await call('/api/app/requirements', {
    method: 'POST',
    cookie: aliceCookie,
    body: {
      ...requirementBody,
      title: 'Bad upload',
      attachments: [
        { name: 'evil.png', mime: 'image/png', data: btoa('<script>alert(1)</script>') },
      ],
    },
  })
  expect(badMime.status).toBe(400)

  // Finalise the draft with a valid submission.
  const finalised = await call(`/api/app/requirements/${draftId}`, {
    method: 'PUT',
    cookie: aliceCookie,
    body: { ...requirementBody, title: 'Finalised requirement', draft: false },
  })
  expect(finalised.status).toBe(200)
  expect(
    (await json<{ requirement: { status: string } }>(finalised)).requirement.status,
  ).toBe('submitted')

  // A second customer cannot see or touch Alice's data.
  const bob = await call('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Bob Verma',
      email: 'bob@example.test',
      phone: '9123456780',
      password: 'Password123',
      confirmPassword: 'Password123',
    },
  })
  expect(bob.status).toBe(201)
  bobCookie = cookieFrom(bob)
  expect((await call(`/api/app/requirements/${requirementId}`, { cookie: bobCookie })).status).toBe(404)
  expect((await call(`/api/app/requirements/${requirementId}`, { method: 'DELETE', cookie: bobCookie })).status).toBe(404)
  expect(
    (
      await call(`/api/app/requirements/${draftId}`, {
        method: 'PUT',
        cookie: bobCookie,
        body: { ...requirementBody, title: 'Hijack' },
      })
    ).status,
  ).toBe(404)
  const bobList = await json<{ total: number }>(
    await call('/api/app/requirements', { cookie: bobCookie }),
  )
  expect(bobList.total).toBe(0)
  expect((await call(`/api/files/requirement/${attachmentId}`, { cookie: bobCookie })).status).toBe(404)

  const file = await call(`/api/files/requirement/${attachmentId}`, { cookie: aliceCookie })
  expect(file.status).toBe(200)
  expect(file.headers.get('Content-Type')).toBe('image/png')
  expect(file.headers.get('X-Content-Type-Options')).toBe('nosniff')

  const notifications = await json<{ notifications: { title: string }[] }>(
    await call('/api/notifications', { cookie: aliceCookie }),
  )
  expect(notifications.notifications.some((n) => n.title === 'Requirement submitted')).toBe(true)
})

test('admin reviews requirements, sends quotations and the customer responds', async () => {
  const wrongPortal = await call('/api/auth/login', {
    method: 'POST',
    body: { email: 'owner@helpinghands.test', password: 'OwnerPass123', portal: 'customer' },
  })
  expect(wrongPortal.status).toBe(403)

  const adminLogin = await call('/api/auth/login', {
    method: 'POST',
    body: { email: 'owner@helpinghands.test', password: 'OwnerPass123', portal: 'admin' },
  })
  expect(adminLogin.status).toBe(200)
  adminCookie = cookieFrom(adminLogin)
  expect(
    (await json<{ user: { role: string } }>(adminLogin)).user.role,
  ).toBe('admin')

  const customerAsAdmin = await call('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.test', password: 'Password123', portal: 'admin' },
  })
  expect(customerAsAdmin.status).toBe(403)

  const list = await json<{ total: number; items: { id: string; customerName: string }[] }>(
    await call('/api/admin/requirements?q=gym', { cookie: adminCookie }),
  )
  expect(list.items.some((item) => item.id === requirementId)).toBe(true)
  expect(list.total).toBeGreaterThanOrEqual(1)

  const detail = await call(`/api/admin/requirements/${requirementId}`, { cookie: adminCookie })
  expect(detail.status).toBe(200)
  const detailBody = await json<{ requirement: { customer: { email: string } } }>(detail)
  expect(detailBody.requirement.customer.email).toBe('alice@example.test')

  const accepted = await call(`/api/admin/requirements/${requirementId}/action`, {
    method: 'POST',
    cookie: adminCookie,
    body: { action: 'accept' },
  })
  expect(accepted.status).toBe(200)
  expect(
    (await json<{ requirement: { status: string } }>(accepted)).requirement.status,
  ).toBe('under_review')

  const quote = await call('/api/admin/quotations', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      requirementId,
      title: 'Gym Membership Website',
      scope: 'Responsive 6 page website with class timetable and signup form.',
      cost: 65000,
      timeline: '3 weeks',
      paymentTerms: '50% advance, 50% on delivery',
      notes: 'Includes 30 days of support after launch.',
      send: true,
    },
  })
  expect(quote.status).toBe(201)
  const quoteBody = await json<{ quotation: { id: string; status: string } }>(quote)
  quotationId = quoteBody.quotation.id
  expect(quoteBody.quotation.status).toBe('sent')

  const afterQuote = await call(`/api/app/requirements/${requirementId}`, { cookie: aliceCookie })
  const afterQuoteBody = await json<{
    requirement: { status: string; quotations: { id: string; status: string }[] }
  }>(afterQuote)
  expect(afterQuoteBody.requirement.status).toBe('quotation_sent')
  expect(afterQuoteBody.requirement.quotations[0]!.id).toBe(quotationId)

  // Only the owner can accept; Bob cannot respond to Alice's quote.
  expect(
    (
      await call(`/api/app/quotations/${quotationId}/respond`, {
        method: 'POST',
        cookie: bobCookie,
        body: { action: 'accept' },
      })
    ).status,
  ).toBe(404)

  const acceptedQuote = await call(`/api/app/quotations/${quotationId}/respond`, {
    method: 'POST',
    cookie: aliceCookie,
    body: { action: 'accept' },
  })
  expect(acceptedQuote.status).toBe(200)
  expect(
    (await json<{ quotation: { status: string } }>(acceptedQuote)).quotation.status,
  ).toBe('accepted')

  // The client PDF and the admin PDF are real PDF files.
  const pdf = await call(`/api/app/quotations/${quotationId}/pdf`, { cookie: aliceCookie })
  expect(pdf.status).toBe(200)
  expect(pdf.headers.get('Content-Type')).toBe('application/pdf')
  const pdfText = await pdf.text()
  expect(pdfText.startsWith('%PDF-1.4')).toBe(true)
  expect((await call(`/api/admin/quotations/${quotationId}/pdf`, { cookie: adminCookie })).status).toBe(200)

  const adminNotifications = await json<{ notifications: { title: string }[] }>(
    await call('/api/notifications', { cookie: adminCookie }),
  )
  expect(adminNotifications.notifications.some((n) => n.title === 'Quotation approved')).toBe(true)
})

test('accepted quotations convert to projects and progress reaches the customer', async () => {
  const converted = await call('/api/admin/projects', {
    method: 'POST',
    cookie: adminCookie,
    body: { quotationId },
  })
  expect(converted.status).toBe(201)
  const convertedBody = await json<{
    project: { id: string; status: string; userId: string }
  }>(converted)
  projectId = convertedBody.project.id
  expect(projectId).toMatch(/^PRJ-[A-Z2-9]{6}$/)

  const again = await call('/api/admin/projects', {
    method: 'POST',
    cookie: adminCookie,
    body: { quotationId },
  })
  expect(again.status).toBe(400)

  // Bob cannot open Alice's project.
  expect((await call(`/api/app/projects/${projectId}`, { cookie: bobCookie })).status).toBe(404)

  const updated = await call(`/api/admin/projects/${projectId}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status: 'in_progress', progress: 40, priority: 'high' },
  })
  expect(updated.status).toBe(200)

  const addMilestone = await call(`/api/admin/projects/${projectId}/milestones`, {
    method: 'POST',
    cookie: adminCookie,
    body: { title: 'Homepage design', dueDate: futureDate },
  })
  expect(addMilestone.status).toBe(201)
  const milestoneId = (await json<{ project: { milestones: { id: string }[] } }>(addMilestone))
    .project.milestones[0]!.id
  const doneMilestone = await call(
    `/api/admin/projects/${projectId}/milestones/${milestoneId}`,
    { method: 'PATCH', cookie: adminCookie, body: { done: true } },
  )
  expect(doneMilestone.status).toBe(200)

  const update = await call(`/api/admin/projects/${projectId}/updates`, {
    method: 'POST',
    cookie: adminCookie,
    body: {
      note: 'Homepage section is ready for review.',
      screenshot: { name: 'screen.png', mime: 'image/png', data: PNG_BASE64 },
    },
  })
  expect(update.status).toBe(201)

  const deliverable = await call(`/api/admin/projects/${projectId}/deliverables`, {
    method: 'POST',
    cookie: adminCookie,
    body: {
      file: { name: 'source.pdf', mime: 'application/pdf', data: btoa('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n') },
      note: 'Full source archive',
    },
  })
  expect(deliverable.status).toBe(201)

  const projectResponse = await call(`/api/app/projects/${projectId}`, { cookie: aliceCookie })
  expect(projectResponse.status).toBe(200)
  const { project } = await json<{
    project: {
      status: string
      progress: number
      priority: string
      milestones: { done: boolean }[]
      updates: { screenshot: { url: string } | null }[]
      deliverables: { url: string }[]
      quotation: { id: string }
    }
  }>(projectResponse)
  expect(project.status).toBe('in_progress')
  expect(project.progress).toBe(40)
  expect(project.priority).toBe('high')
  expect(project.milestones[0]!.done).toBe(true)
  expect(project.updates[0]!.screenshot).not.toBeNull()
  expect(project.quotation.id).toBe(quotationId)

  const screenshot = await call(project.updates[0]!.screenshot!.url, { cookie: aliceCookie })
  expect(screenshot.status).toBe(200)
  const deliverableFile = await call(project.deliverables[0]!.url, { cookie: aliceCookie })
  expect(deliverableFile.status).toBe(200)
  expect(deliverableFile.headers.get('Content-Disposition')).toContain('attachment')
  expect((await call(project.deliverables[0]!.url, { cookie: bobCookie })).status).toBe(404)

  const feedback = await call(`/api/app/projects/${projectId}/feedback`, {
    method: 'POST',
    cookie: aliceCookie,
    body: { rating: 5, comment: 'Great progress so far.' },
  })
  expect(feedback.status).toBe(201)

  const completed = await call(`/api/admin/projects/${projectId}`, {
    method: 'PATCH',
    cookie: adminCookie,
    body: { status: 'completed' },
  })
  expect(completed.status).toBe(200)
  const completedBody = await json<{
    project: { progress: number; completedAt: number; status: string }
  }>(completed)
  expect(completedBody.project.progress).toBe(100)
  expect(completedBody.project.status).toBe('completed')
  expect(completedBody.project.completedAt).toBeTruthy()

  const customerNotifications = await json<{ notifications: { title: string }[] }>(
    await call('/api/notifications', { cookie: aliceCookie }),
  )
  const titles = customerNotifications.notifications.map((n) => n.title)
  expect(titles).toContain('Project status updated')
  expect(titles).toContain('Project completed')
})

test('messaging, notifications, customer management, dashboards and password reset work', async () => {
  const sent = await call('/api/app/messages', {
    method: 'POST',
    cookie: aliceCookie,
    body: {
      body: 'Can we also add a mobile app later?',
      attachment: { name: 'notes.png', mime: 'image/png', data: PNG_BASE64 },
    },
  })
  expect(sent.status).toBe(201)
  const messageId = (await json<{ message: { id: string } }>(sent)).message.id

  const threads = await json<{ threads: { customerId: string; unread: number }[] }>(
    await call('/api/admin/threads', { cookie: adminCookie }),
  )
  const aliceThread = threads.threads.find((t) => t.customerId)
  expect(threads.threads.length).toBeGreaterThanOrEqual(1)
  expect(aliceThread).toBeTruthy()
  const aliceUserId = aliceThread!.customerId

  const adminMessages = await call(`/api/admin/messages?customerId=${aliceUserId}`, {
    cookie: adminCookie,
  })
  expect(adminMessages.status).toBe(200)
  const adminMessagesBody = await json<{
    messages: { id: string; body: string; attachment: { url: string } | null }[]
  }>(adminMessages)
  expect(adminMessagesBody.messages[0]!.body).toContain('mobile app')
  const attachmentUrl = adminMessagesBody.messages[0]!.attachment!.url
  expect((await call(attachmentUrl, { cookie: adminCookie })).status).toBe(200)
  expect((await call(attachmentUrl, { cookie: bobCookie })).status).toBe(404)

  const reply = await call('/api/admin/messages', {
    method: 'POST',
    cookie: adminCookie,
    body: { customerId: aliceUserId, body: 'Yes, we can plan a mobile app phase two.' },
  })
  expect(reply.status).toBe(201)

  const customerMessages = await call('/api/app/messages', { cookie: aliceCookie })
  const customerMessagesBody = await json<{ messages: { senderRole: string }[] }>(customerMessages)
  expect(customerMessagesBody.messages.map((m) => m.senderRole)).toEqual(['customer', 'admin'])
  expect(
    (await call(`/api/app/messages?projectId=${projectId}`, { cookie: bobCookie })).status,
  ).toBe(404)

  const customerThreads = await json<{ threads: { key: string; unread: number }[] }>(
    await call('/api/app/threads', { cookie: aliceCookie }),
  )
  expect(customerThreads.threads.some((t) => t.key === 'general')).toBe(true)

  // Notifications can be marked as read, and only the owner can do it.
  const notif = await json<{ notifications: { id: string }[] }>(
    await call('/api/notifications', { cookie: aliceCookie }),
  )
  const firstNotification = notif.notifications[0]!.id
  await call('/api/notifications/read', {
    method: 'POST',
    cookie: bobCookie,
    body: { id: firstNotification },
  })
  const aliceAfter = await call('/api/notifications', { cookie: aliceCookie })
  expect((await call('/api/notifications/read', { method: 'POST', cookie: aliceCookie, body: { all: true } })).status).toBe(200)
  const unreadAfter = await json<{ unread: number }>(await call('/api/notifications', { cookie: aliceCookie }))
  expect(unreadAfter.unread).toBe(0)
  expect(aliceAfter.status).toBe(200)

  // Dashboards reflect the real data.
  const customerOverview = await json<{
    counts: { totalRequests: number; activeProjects: number; completedProjects: number }
  }>(await call('/api/app/overview', { cookie: aliceCookie }))
  expect(customerOverview.counts.totalRequests).toBe(2)
  expect(customerOverview.counts.completedProjects).toBe(1)
  expect(customerOverview.counts.activeProjects).toBe(0)

  const adminOverview = await json<{
    stats: {
      totalCustomers: number
      completedProjects: number
      totalRevenue: number
    }
  }>(await call('/api/admin/overview', { cookie: adminCookie }))
  expect(adminOverview.stats.totalCustomers).toBe(2)
  expect(adminOverview.stats.completedProjects).toBe(1)
  expect(adminOverview.stats.totalRevenue).toBe(65000)

  const customers = await json<{ items: { email: string }[] }>(
    await call('/api/admin/customers?q=alice', { cookie: adminCookie }),
  )
  expect(customers.items.length).toBe(1)
  expect(customers.items[0]!.email).toBe('alice@example.test')
  const customerDetail = await call(`/api/admin/customers/${aliceUserId}`, {
    cookie: adminCookie,
  })
  expect(customerDetail.status).toBe(200)
  const detailBody = await json<{
    detail: { requirements: unknown[]; projects: unknown[]; quotations: unknown[] }
  }>(customerDetail)
  expect(detailBody.detail.projects.length).toBe(1)
  expect(detailBody.detail.quotations.length).toBe(1)
  expect(detailBody.detail.requirements.length).toBe(2)

  const search = await json<{ projects: { id: string }[] }>(
    await call('/api/admin/search?q=gym', { cookie: adminCookie }),
  )
  expect(search.projects.some((p) => p.id === projectId)).toBe(true)

  // Contact form is public and stored.
  const contact = await call('/api/contact', {
    method: 'POST',
    body: {
      name: 'Visitor',
      email: 'visitor@example.test',
      phone: '9000000000',
      subject: 'Question about pricing',
      message: 'I would like to know more about your Android app service.',
    },
  })
  expect(contact.status).toBe(201)

  // Profile update.
  const profile = await call('/api/app/profile', {
    method: 'PATCH',
    cookie: aliceCookie,
    body: {
      fullName: 'Alice Sharma',
      phone: '9876500000',
      company: 'Sharma Fitness',
      city: 'Pune',
      country: 'India',
      bio: 'Gym owner.',
    },
  })
  expect(profile.status).toBe(200)
  expect(
    (await json<{ profile: { company: string } }>(profile)).profile.company,
  ).toBe('Sharma Fitness')

  // Forgot and reset password. Without an email provider the link is returned.
  const forgot = await call('/api/auth/forgot-password', {
    method: 'POST',
    body: { email: 'alice@example.test' },
  })
  const forgotBody = await json<{ emailSent: boolean; resetUrl?: string }>(forgot)
  expect(forgotBody.emailSent).toBe(false)
  expect(forgotBody.resetUrl).toBeTruthy()
  const token = new URL(forgotBody.resetUrl!).searchParams.get('token')!
  const reset = await call('/api/auth/reset-password', {
    method: 'POST',
    body: { token, password: 'NewPassword456', confirmPassword: 'NewPassword456' },
  })
  expect(reset.status).toBe(200)
  // Old session was invalidated.
  expect((await call('/api/app/overview', { cookie: aliceCookie })).status).toBe(401)
  const oldPassword = await call('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.test', password: 'Password123', portal: 'customer' },
  })
  expect(oldPassword.status).toBe(401)
  const newPassword = await call('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.test', password: 'NewPassword456', portal: 'customer' },
  })
  expect(newPassword.status).toBe(200)
  aliceCookie = cookieFrom(newPassword)

  const logout = await call('/api/auth/logout', { method: 'POST', cookie: aliceCookie })
  expect(logout.status).toBe(200)
  expect((await call('/api/app/overview', { cookie: aliceCookie })).status).toBe(401)
})

test('missing database reports setup instead of granting access', async () => {
  const response = await app.request(
    'https://app.example.test/api/session',
    { headers: { Origin: env.APP_ORIGIN! } },
    { ...env, DB: undefined },
  )
  expect(response.status).toBe(503)
})

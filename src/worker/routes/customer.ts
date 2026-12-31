import type { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import { formatINR } from '../../shared/format'
import {
  BUDGET_RANGES,
  PROJECT_STATUSES,
  REQUIREMENT_STATUSES,
  SERVICE_CATEGORIES,
  type ProjectStatus,
  type RequirementStatus,
  type Thread,
} from '../../shared/types'
import {
  PROJECT_SELECT,
  QUOTATION_SELECT,
  loadProjectDetail,
  loadQuotation,
  loadRequirementDetail,
} from '../data'
import {
  dateField,
  enumField,
  fail,
  intField,
  likeParam,
  notify,
  notifyAdmins,
  pageParams,
  parseUpload,
  passwordField,
  phoneField,
  preview,
  readJson,
  text,
  type AppContext,
  type ParsedUpload,
} from '../http'
import {
  toMessage,
  toProjectSummary,
  toQuotation,
  toRequirementSummary,
  type MessageRow,
  type ProjectRow,
  type QuotationRow,
  type RequirementRow,
} from '../mappers'
import { buildQuotationPdf } from '../pdf'
import {
  hashPassword,
  SESSION_COOKIE,
  sha256Hex,
  uniqueCode,
  verifyPassword,
} from '../security'

const PROJECT_STATUS_VALUES: ProjectStatus[] = PROJECT_STATUSES.map(
  (item) => item.value,
)

function parseRequirementInput(
  body: Record<string, unknown>,
  draft: boolean,
) {
  const title = draft
    ? text(body.title, 'Project title', { max: 120, optional: true }) ||
      'Untitled draft'
    : text(body.title, 'Project title', { min: 3, max: 120 })

  let category = ''
  if (draft) {
    category =
      typeof body.category === 'string' &&
      (SERVICE_CATEGORIES as readonly string[]).includes(body.category)
        ? body.category
        : ''
  } else {
    category = enumField(body.category, 'service category', SERVICE_CATEGORIES)
  }

  const description = draft
    ? text(body.description, 'Project description', { max: 5000, optional: true })
    : text(body.description, 'Project description', { min: 20, max: 5000 })

  let projectType = 'personal'
  if (body.projectType === 'business' || body.projectType === 'personal') {
    projectType = body.projectType
  } else if (!draft) {
    fail(400, 'Choose whether this is a business or personal project.')
  }

  const targetAudience = text(body.targetAudience, 'Target audience', {
    max: 300,
    optional: true,
  })
  const requiredFeatures = text(body.requiredFeatures, 'Required features', {
    max: 2000,
    optional: true,
  })
  const designStyle = text(body.designStyle, 'Preferred design style', {
    max: 80,
    optional: true,
  })

  let budgetMin: number | null = null
  let budgetMax: number | null = null
  if (
    body.budgetIndex !== undefined &&
    body.budgetIndex !== null &&
    body.budgetIndex !== ''
  ) {
    const index = intField(body.budgetIndex, 'Budget range', {
      min: 0,
      max: BUDGET_RANGES.length - 1,
    })
    const range = BUDGET_RANGES[index]!
    budgetMin = range.min
    budgetMax = range.max
  } else if (!draft) {
    fail(400, 'Choose a budget range.')
  }

  const expectedDelivery = draft
    ? dateField(body.expectedDelivery, 'Expected delivery date', true)
    : dateField(body.expectedDelivery, 'Expected delivery date')
  if (
    !draft &&
    expectedDelivery < new Date().toISOString().slice(0, 10)
  ) {
    fail(400, 'The expected delivery date cannot be in the past.')
  }

  const referenceLinks = text(body.referenceLinks, 'Reference links', {
    max: 1000,
    optional: true,
  })
  const additionalInstructions = text(
    body.additionalInstructions,
    'Additional instructions',
    { max: 2000, optional: true },
  )

  let attachments: ParsedUpload[] = []
  if (body.attachments !== undefined && body.attachments !== null) {
    if (!Array.isArray(body.attachments)) {
      fail(400, 'Attachments must be a list of files.')
    }
    if (body.attachments.length > 4) {
      fail(400, 'You can attach up to 4 files.')
    }
    attachments = body.attachments.map((item) => parseUpload(item))
  }

  let keepAttachmentIds: string[] = []
  if (body.keepAttachmentIds !== undefined && body.keepAttachmentIds !== null) {
    if (!Array.isArray(body.keepAttachmentIds)) {
      fail(400, 'keepAttachmentIds must be a list.')
    }
    keepAttachmentIds = body.keepAttachmentIds.filter(
      (item): item is string => typeof item === 'string',
    )
  }

  return {
    title,
    category,
    description,
    projectType,
    targetAudience,
    requiredFeatures,
    designStyle,
    budgetMin,
    budgetMax,
    expectedDelivery,
    referenceLinks,
    additionalInstructions,
    attachments,
    keepAttachmentIds,
  }
}

export function registerCustomerRoutes(app: Hono<AppContext>) {
  app.get('/api/app/overview', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const [
      totalRow,
      pendingRow,
      activeRow,
      completedRow,
      unreadMessagesRow,
      unreadNotificationsRow,
      recentRequirements,
      recentProjects,
      awaitingQuotes,
    ] = await Promise.all([
      db
        .prepare("SELECT COUNT(*) AS n FROM requirements WHERE user_id = ? AND status != 'draft'")
        .bind(user.id)
        .first<{ n: number }>(),
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM requirements WHERE user_id = ? AND status IN ('submitted', 'under_review', 'clarification_requested', 'quotation_sent')",
        )
        .bind(user.id)
        .first<{ n: number }>(),
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM projects WHERE user_id = ? AND status NOT IN ('completed', 'cancelled')",
        )
        .bind(user.id)
        .first<{ n: number }>(),
      db
        .prepare("SELECT COUNT(*) AS n FROM projects WHERE user_id = ? AND status = 'completed'")
        .bind(user.id)
        .first<{ n: number }>(),
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM messages WHERE user_id = ? AND sender_role = 'admin' AND read_by_customer IS NULL",
        )
        .bind(user.id)
        .first<{ n: number }>(),
      db
        .prepare(
          'SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL',
        )
        .bind(user.id)
        .first<{ n: number }>(),
      db
        .prepare(
          "SELECT r.*, (SELECT p.id FROM projects p WHERE p.requirement_id = r.id LIMIT 1) AS project_id FROM requirements r WHERE r.user_id = ? AND r.status != 'draft' ORDER BY r.created_at DESC, r.id DESC LIMIT 4",
        )
        .bind(user.id)
        .all<RequirementRow>(),
      db
        .prepare(
          `${PROJECT_SELECT} WHERE p.user_id = ? ORDER BY p.updated_at DESC, p.id DESC LIMIT 3`,
        )
        .bind(user.id)
        .all<ProjectRow>(),
      db
        .prepare(
          `${QUOTATION_SELECT} WHERE q.user_id = ? AND q.status = 'sent' ORDER BY q.sent_at DESC, q.id DESC LIMIT 3`,
        )
        .bind(user.id)
        .all<QuotationRow>(),
    ])
    return c.json({
      counts: {
        totalRequests: totalRow?.n || 0,
        pendingRequests: pendingRow?.n || 0,
        activeProjects: activeRow?.n || 0,
        completedProjects: completedRow?.n || 0,
      },
      unreadMessages: unreadMessagesRow?.n || 0,
      unreadNotifications: unreadNotificationsRow?.n || 0,
      recentRequirements: recentRequirements.results.map(toRequirementSummary),
      recentProjects: recentProjects.results.map(toProjectSummary),
      awaitingQuotes: awaitingQuotes.results.map(toQuotation),
    })
  })

  // -------------------------------------------------------------------------
  // Requirements
  // -------------------------------------------------------------------------

  app.get('/api/app/requirements', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const status = c.req.query('status') || ''
    const q = (c.req.query('q') || '').trim().slice(0, 100)
    const { page, pageSize, offset } = pageParams(c, 6, 20)
    const where = ['r.user_id = ?']
    const params: unknown[] = [user.id]
    if ((REQUIREMENT_STATUSES as readonly string[]).includes(status)) {
      where.push('r.status = ?')
      params.push(status)
    }
    if (q) {
      where.push(
        "(r.title LIKE ? ESCAPE '\\' OR r.id LIKE ? ESCAPE '\\' OR r.category LIKE ? ESCAPE '\\')",
      )
      const like = likeParam(q)
      params.push(like, like, like)
    }
    const clause = where.join(' AND ')
    const totalRow = await db
      .prepare(`SELECT COUNT(*) AS n FROM requirements r WHERE ${clause}`)
      .bind(...params)
      .first<{ n: number }>()
    const rows = await db
      .prepare(
        `SELECT r.* FROM requirements r WHERE ${clause} ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`,
      )
      .bind(...params, pageSize, offset)
      .all<RequirementRow>()
    return c.json({
      items: rows.results.map(toRequirementSummary),
      total: totalRow?.n || 0,
      page,
      pageSize,
    })
  })

  app.post('/api/app/requirements', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const body = await readJson(c)
    const draft = body.draft === true
    const input = parseRequirementInput(body, draft)
    const id = await uniqueCode(db, 'requirements', 'REQ')
    const now = Date.now()
    const status = draft ? 'draft' : 'submitted'
    const statements = [
      db
        .prepare(
          `INSERT INTO requirements (id, user_id, title, category, description, project_type, target_audience, required_features, design_style, budget_min, budget_max, expected_delivery, reference_links, additional_instructions, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          user.id,
          input.title,
          input.category,
          input.description,
          input.projectType,
          input.targetAudience,
          input.requiredFeatures,
          input.designStyle,
          input.budgetMin,
          input.budgetMax,
          input.expectedDelivery,
          input.referenceLinks,
          input.additionalInstructions,
          status,
          now,
          now,
        ),
      ...input.attachments.map((file) =>
        db
          .prepare(
            `INSERT INTO requirement_attachments (id, requirement_id, user_id, filename, mime, size, data, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            crypto.randomUUID(),
            id,
            user.id,
            file.name,
            file.mime,
            file.size,
            file.data,
            now,
          ),
      ),
    ]
    await db.batch(statements)
    if (!draft) {
      await notifyAdmins(
        c,
        'new_requirement',
        'New requirement submitted',
        `${user.fullName} submitted "${input.title}" (${id}).`,
        `/admin/requirements/${id}`,
      )
      await notify(
        c,
        user.id,
        'requirement_submitted',
        'Requirement submitted',
        `We received "${input.title}" (${id}). Our team will review it and send you a quotation soon.`,
        `/app/requirements/${id}`,
      )
    }
    const requirement = await loadRequirementDetail(db, id, user.id)
    return c.json({ requirement }, 201)
  })

  app.get('/api/app/requirements/:id', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const requirement = await loadRequirementDetail(
      db,
      c.req.param('id'),
      user.id,
    )
    if (!requirement) fail(404, 'Requirement not found.')
    requirement.quotations = requirement.quotations.filter(
      (quote) => quote.status !== 'draft',
    )
    return c.json({ requirement })
  })

  app.put('/api/app/requirements/:id', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const id = c.req.param('id')
    const row = await db
      .prepare(
        'SELECT id, status, created_at FROM requirements WHERE id = ? AND user_id = ?',
      )
      .bind(id, user.id)
      .first<{ id: string; status: string; created_at: number }>()
    if (!row) fail(404, 'Requirement not found.')
    if (row.status !== 'draft' && row.status !== 'clarification_requested') {
      fail(
        400,
        'Only drafts or requirements awaiting clarification can be edited.',
      )
    }
    const body = await readJson(c)
    const draft = row.status === 'draft' && body.draft === true
    const input = parseRequirementInput(body, draft)

    const existing = await db
      .prepare(
        'SELECT id FROM requirement_attachments WHERE requirement_id = ? AND user_id = ?',
      )
      .bind(id, user.id)
      .all<{ id: string }>()
    const existingIds = new Set(existing.results.map((item) => item.id))
    const keepIds = input.keepAttachmentIds.filter((item) => existingIds.has(item))
    if (keepIds.length + input.attachments.length > 4) {
      fail(400, 'You can attach up to 4 files.')
    }
    const removeIds = existing.results
      .map((item) => item.id)
      .filter((item) => !keepIds.includes(item))

    const now = Date.now()
    const status = draft ? 'draft' : 'submitted'
    const statements = [
      db
        .prepare(
          `UPDATE requirements SET title = ?, category = ?, description = ?, project_type = ?, target_audience = ?, required_features = ?, design_style = ?, budget_min = ?, budget_max = ?, expected_delivery = ?, reference_links = ?, additional_instructions = ?, status = ?, admin_note = NULL, updated_at = ? WHERE id = ? AND user_id = ?`,
        )
        .bind(
          input.title,
          input.category,
          input.description,
          input.projectType,
          input.targetAudience,
          input.requiredFeatures,
          input.designStyle,
          input.budgetMin,
          input.budgetMax,
          input.expectedDelivery,
          input.referenceLinks,
          input.additionalInstructions,
          status,
          now,
          id,
          user.id,
        ),
      ...removeIds.map((attachmentId) =>
        db
          .prepare(
            'DELETE FROM requirement_attachments WHERE id = ? AND requirement_id = ? AND user_id = ?',
          )
          .bind(attachmentId, id, user.id),
      ),
      ...input.attachments.map((file) =>
        db
          .prepare(
            `INSERT INTO requirement_attachments (id, requirement_id, user_id, filename, mime, size, data, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            crypto.randomUUID(),
            id,
            user.id,
            file.name,
            file.mime,
            file.size,
            file.data,
            now,
          ),
      ),
    ]
    await db.batch(statements)
    if (!draft) {
      await notifyAdmins(
        c,
        'new_requirement',
        'New requirement submitted',
        `${user.fullName} submitted "${input.title}" (${id}).`,
        `/admin/requirements/${id}`,
      )
      await notify(
        c,
        user.id,
        'requirement_submitted',
        row.status === 'draft' ? 'Requirement submitted' : 'Requirement resubmitted',
        `We received "${input.title}" (${id}). Our team will review it and send you a quotation soon.`,
        `/app/requirements/${id}`,
      )
    }
    const requirement = await loadRequirementDetail(db, id, user.id)
    return c.json({ requirement })
  })

  app.delete('/api/app/requirements/:id', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const id = c.req.param('id')
    const row = await db
      .prepare('SELECT status FROM requirements WHERE id = ? AND user_id = ?')
      .bind(id, user.id)
      .first<{ status: string }>()
    if (!row) fail(404, 'Requirement not found.')
    if (row.status !== 'draft') {
      fail(400, 'Only drafts can be deleted. Submitted requirements cannot be removed.')
    }
    await db.batch([
      db
        .prepare(
          'DELETE FROM requirement_attachments WHERE requirement_id = ? AND user_id = ?',
        )
        .bind(id, user.id),
      db
        .prepare('DELETE FROM requirements WHERE id = ? AND user_id = ?')
        .bind(id, user.id),
    ])
    return c.json({ ok: true })
  })

  // -------------------------------------------------------------------------
  // Quotations
  // -------------------------------------------------------------------------

  app.get('/api/app/quotations', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const rows = await db
      .prepare(
        `${QUOTATION_SELECT} WHERE q.user_id = ? AND q.status != 'draft' ORDER BY q.created_at DESC, q.id DESC`,
      )
      .bind(user.id)
      .all<QuotationRow>()
    return c.json({ quotations: rows.results.map(toQuotation) })
  })

  app.get('/api/app/quotations/:id/pdf', async (c) => {
    const db = c.get('db')
    const quote = await loadQuotation(db, c.req.param('id'), c.get('user').id)
    if (!quote || quote.status === 'draft') {
      fail(404, 'Quotation not found.')
    }
    return new Response(buildQuotationPdf(quote), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${quote.id}.pdf"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  })

  app.post('/api/app/quotations/:id/respond', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const quote = await loadQuotation(db, c.req.param('id'), user.id)
    if (!quote) fail(404, 'Quotation not found.')
    if (quote.status !== 'sent') {
      fail(400, 'This quotation is not awaiting your response.')
    }
    const body = await readJson(c)
    const action = enumField(body.action, 'action', [
      'accept',
      'reject',
      'request_modification',
    ] as const)
    const note = text(body.note, 'Note', { max: 1000, optional: true })
    if (action === 'request_modification' && note.length < 5) {
      fail(400, 'Tell us what you want to change (at least 5 characters).')
    }
    const now = Date.now()
    const nextStatus =
      action === 'accept'
        ? 'accepted'
        : action === 'reject'
          ? 'rejected'
          : 'modification_requested'
    const requirementStatus = action === 'accept' ? 'approved' : 'under_review'
    await db.batch([
      db
        .prepare(
          'UPDATE quotations SET status = ?, response_note = ?, responded_at = ?, updated_at = ? WHERE id = ? AND user_id = ?',
        )
        .bind(nextStatus, note, now, now, quote.id, user.id),
      db
        .prepare(
          'UPDATE requirements SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?',
        )
        .bind(requirementStatus, now, quote.requirementId, user.id),
    ])
    if (action === 'accept') {
      await notifyAdmins(
        c,
        'quotation_approved',
        'Quotation approved',
        `${user.fullName} accepted quotation ${quote.id} (${formatINR(quote.cost)}) for "${quote.title}". You can now convert it into a project.`,
        `/admin/requirements/${quote.requirementId}`,
      )
      await notify(
        c,
        user.id,
        'quotation_accepted',
        'Quotation accepted',
        `You accepted quotation ${quote.id}. We will start your project shortly.`,
        `/app/requirements/${quote.requirementId}`,
      )
    } else if (action === 'reject') {
      await notifyAdmins(
        c,
        'quotation_rejected',
        'Quotation rejected',
        `${user.fullName} rejected quotation ${quote.id} for "${quote.title}".`,
        `/admin/requirements/${quote.requirementId}`,
      )
    } else {
      await notifyAdmins(
        c,
        'quotation_changes',
        'Quotation changes requested',
        `${user.fullName} requested changes to quotation ${quote.id}: ${preview(note)}`,
        `/admin/requirements/${quote.requirementId}`,
      )
    }
    const quotation = await loadQuotation(db, quote.id, user.id)
    return c.json({ quotation })
  })

  // -------------------------------------------------------------------------
  // Projects
  // -------------------------------------------------------------------------

  app.get('/api/app/projects', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const status = c.req.query('status') || ''
    const q = (c.req.query('q') || '').trim().slice(0, 100)
    const { page, pageSize, offset } = pageParams(c, 6, 20)
    const where = ['p.user_id = ?']
    const params: unknown[] = [user.id]
    if (PROJECT_STATUS_VALUES.includes(status as ProjectStatus)) {
      where.push('p.status = ?')
      params.push(status)
    }
    if (q) {
      where.push(
        "(p.title LIKE ? ESCAPE '\\' OR p.id LIKE ? ESCAPE '\\' OR p.category LIKE ? ESCAPE '\\')",
      )
      const like = likeParam(q)
      params.push(like, like, like)
    }
    const clause = where.join(' AND ')
    const totalRow = await db
      .prepare(`SELECT COUNT(*) AS n FROM projects p WHERE ${clause}`)
      .bind(...params)
      .first<{ n: number }>()
    const rows = await db
      .prepare(
        `${PROJECT_SELECT} WHERE ${clause} ORDER BY p.updated_at DESC, p.id DESC LIMIT ? OFFSET ?`,
      )
      .bind(...params, pageSize, offset)
      .all<ProjectRow>()
    return c.json({
      items: rows.results.map(toProjectSummary),
      total: totalRow?.n || 0,
      page,
      pageSize,
    })
  })

  app.get('/api/app/projects/:id', async (c) => {
    const project = await loadProjectDetail(
      c.get('db'),
      c.req.param('id'),
      c.get('user').id,
    )
    if (!project) fail(404, 'Project not found.')
    return c.json({ project })
  })

  app.post('/api/app/projects/:id/feedback', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const project = await loadProjectDetail(db, c.req.param('id'), user.id)
    if (!project) fail(404, 'Project not found.')
    const body = await readJson(c)
    const rating = intField(body.rating, 'Rating', { min: 1, max: 5 })
    const comment = text(body.comment, 'Feedback', { max: 2000, optional: true })
    await db
      .prepare(
        'INSERT INTO feedback (id, project_id, user_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(crypto.randomUUID(), project.id, user.id, rating, comment, Date.now())
      .run()
    await notifyAdmins(
      c,
      'feedback',
      'New project feedback',
      `${user.fullName} rated "${project.title}" ${rating}/5.${comment ? ` ${preview(comment)}` : ''}`,
      `/admin/projects/${project.id}`,
    )
    return c.json({ ok: true }, 201)
  })

  // -------------------------------------------------------------------------
  // Messages
  // -------------------------------------------------------------------------

  app.get('/api/app/threads', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const [rows, projects] = await Promise.all([
      db
        .prepare(
          'SELECT id, project_id, body, attachment_name, sender_role, read_by_customer, created_at FROM messages WHERE user_id = ? ORDER BY created_at DESC, id DESC',
        )
        .bind(user.id)
        .all<MessageRow>(),
      db
        .prepare('SELECT id, title FROM projects WHERE user_id = ? ORDER BY created_at DESC')
        .bind(user.id)
        .all<{ id: string; title: string }>(),
    ])
    const threads = new Map<string, Thread>()
    threads.set('general', {
      key: 'general',
      projectId: null,
      projectTitle: 'General enquiry',
      lastMessage: '',
      lastAt: null,
      unread: 0,
    })
    for (const project of projects.results) {
      threads.set(project.id, {
        key: project.id,
        projectId: project.id,
        projectTitle: project.title,
        lastMessage: '',
        lastAt: null,
        unread: 0,
      })
    }
    for (const row of rows.results) {
      const key = row.project_id || 'general'
      let thread = threads.get(key)
      if (!thread) {
        thread = {
          key,
          projectId: row.project_id,
          projectTitle: 'Project',
          lastMessage: '',
          lastAt: null,
          unread: 0,
        }
        threads.set(key, thread)
      }
      if (thread.lastAt === null) {
        thread.lastAt = row.created_at
        thread.lastMessage =
          row.body || (row.attachment_name ? 'Sent an attachment' : '')
      }
      if (row.sender_role === 'admin' && row.read_by_customer === null) {
        thread.unread++
      }
    }
    return c.json({
      threads: [...threads.values()].sort(
        (a, b) => (b.lastAt || 0) - (a.lastAt || 0),
      ),
    })
  })

  app.get('/api/app/messages', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const projectId = (c.req.query('projectId') || '').trim()
    if (projectId) {
      const project = await db
        .prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?')
        .bind(projectId, user.id)
        .first()
      if (!project) fail(404, 'Project not found.')
    }
    const rows = projectId
      ? await db
          .prepare(
            'SELECT id, user_id, project_id, sender_id, sender_role, body, attachment_name, attachment_mime, attachment_size, read_by_customer, read_by_admin, created_at FROM messages WHERE user_id = ? AND project_id = ? ORDER BY created_at ASC, id ASC',
          )
          .bind(user.id, projectId)
          .all<MessageRow>()
      : await db
          .prepare(
            'SELECT id, user_id, project_id, sender_id, sender_role, body, attachment_name, attachment_mime, attachment_size, read_by_customer, read_by_admin, created_at FROM messages WHERE user_id = ? AND project_id IS NULL ORDER BY created_at ASC, id ASC',
          )
          .bind(user.id)
          .all<MessageRow>()
    const now = Date.now()
    if (projectId) {
      await db
        .prepare(
          "UPDATE messages SET read_by_customer = ? WHERE user_id = ? AND project_id = ? AND sender_role = 'admin' AND read_by_customer IS NULL",
        )
        .bind(now, user.id, projectId)
        .run()
    } else {
      await db
        .prepare(
          "UPDATE messages SET read_by_customer = ? WHERE user_id = ? AND project_id IS NULL AND sender_role = 'admin' AND read_by_customer IS NULL",
        )
        .bind(now, user.id)
        .run()
    }
    return c.json({
      projectId: projectId || null,
      messages: rows.results.map((row) => toMessage(row, 'customer')),
    })
  })

  app.post('/api/app/messages', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const body = await readJson(c)
    const projectIdRaw = body.projectId
    let projectId: string | null = null
    if (typeof projectIdRaw === 'string' && projectIdRaw.trim()) {
      projectId = projectIdRaw.trim()
      const project = await db
        .prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?')
        .bind(projectId, user.id)
        .first()
      if (!project) fail(404, 'Project not found.')
    }
    const messageBody = text(body.body, 'Message', { max: 4000, optional: true })
    const attachment =
      body.attachment !== undefined && body.attachment !== null
        ? parseUpload(body.attachment)
        : null
    if (!messageBody && !attachment) {
      fail(400, 'Write a message or attach a file.')
    }
    const id = crypto.randomUUID()
    const now = Date.now()
    await db
      .prepare(
        `INSERT INTO messages (id, user_id, project_id, sender_id, sender_role, body, attachment_name, attachment_mime, attachment_size, attachment_data, read_by_customer, read_by_admin, created_at)
         VALUES (?, ?, ?, ?, 'customer', ?, ?, ?, ?, ?, ?, NULL, ?)`,
      )
      .bind(
        id,
        user.id,
        projectId,
        user.id,
        messageBody,
        attachment?.name ?? null,
        attachment?.mime ?? null,
        attachment?.size ?? null,
        attachment?.data ?? null,
        now,
        now,
      )
      .run()
    await notifyAdmins(
      c,
      'new_message',
      `New message from ${user.fullName}`,
      preview(messageBody || attachment?.name || 'Attachment', 140),
      `/admin/messages?customer=${user.id}${projectId ? `&project=${projectId}` : ''}`,
    )
    return c.json(
      {
        message: toMessage(
          {
            id,
            user_id: user.id,
            project_id: projectId,
            sender_id: user.id,
            sender_role: 'customer',
            body: messageBody,
            attachment_name: attachment?.name ?? null,
            attachment_mime: attachment?.mime ?? null,
            attachment_size: attachment?.size ?? null,
            read_by_customer: now,
            read_by_admin: null,
            created_at: now,
          },
          'customer',
        ),
      },
      201,
    )
  })

  // -------------------------------------------------------------------------
  // Profile
  // -------------------------------------------------------------------------

  const loadProfile = async (db: D1Database, userId: string) => {
    const [userRow, profileRow] = await Promise.all([
      db
        .prepare('SELECT id, full_name, email, phone, created_at FROM users WHERE id = ?')
        .bind(userId)
        .first<{
          id: string
          full_name: string
          email: string
          phone: string
          created_at: number
        }>(),
      db
        .prepare('SELECT company, city, country, bio FROM customer_profiles WHERE user_id = ?')
        .bind(userId)
        .first<{ company: string; city: string; country: string; bio: string }>(),
    ])
    return {
      fullName: userRow?.full_name || '',
      email: userRow?.email || '',
      phone: userRow?.phone || '',
      joinedAt: userRow?.created_at || 0,
      company: profileRow?.company || '',
      city: profileRow?.city || '',
      country: profileRow?.country || '',
      bio: profileRow?.bio || '',
    }
  }

  app.get('/api/app/profile', async (c) => {
    const profile = await loadProfile(c.get('db'), c.get('user').id)
    return c.json({ profile })
  })

  app.patch('/api/app/profile', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const body = await readJson(c)
    const fullName = text(body.fullName, 'Full name', { min: 2, max: 80 })
    const phone = phoneField(body.phone, 'Phone number', true)
    const company = text(body.company, 'Company', { max: 120, optional: true })
    const city = text(body.city, 'City', { max: 80, optional: true })
    const country = text(body.country, 'Country', { max: 80, optional: true })
    const bio = text(body.bio, 'About you', { max: 1000, optional: true })
    const now = Date.now()
    await db.batch([
      db
        .prepare('UPDATE users SET full_name = ?, phone = ?, updated_at = ? WHERE id = ?')
        .bind(fullName, phone, now, user.id),
      db
        .prepare(
          `INSERT INTO customer_profiles (user_id, company, city, country, bio, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET company = excluded.company, city = excluded.city, country = excluded.country, bio = excluded.bio, updated_at = excluded.updated_at`,
        )
        .bind(user.id, company, city, country, bio, now),
    ])
    const profile = await loadProfile(db, user.id)
    return c.json({ profile })
  })

  app.post('/api/app/profile/password', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const body = await readJson(c)
    const currentPassword =
      typeof body.currentPassword === 'string' ? body.currentPassword : ''
    if (!currentPassword) fail(400, 'Current password is required.')
    const row = await db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .bind(user.id)
      .first<{ password_hash: string }>()
    if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
      fail(400, 'Current password is incorrect.')
    }
    const newPassword = passwordField(body.newPassword, 'New password')
    if (body.confirmPassword !== undefined && body.confirmPassword !== newPassword) {
      fail(400, 'New passwords do not match.')
    }
    const newHash = await hashPassword(newPassword)
    const now = Date.now()
    const token = getCookie(c, SESSION_COOKIE)
    const currentSessionId = token ? await sha256Hex(token) : ''
    await db.batch([
      db
        .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
        .bind(newHash, now, user.id),
      db
        .prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?')
        .bind(user.id, currentSessionId),
    ])
    return c.json({ ok: true })
  })

  // -------------------------------------------------------------------------
  // Global search (customer scope)
  // -------------------------------------------------------------------------

  app.get('/api/app/search', async (c) => {
    const db = c.get('db')
    const user = c.get('user')
    const q = (c.req.query('q') || '').trim().slice(0, 100)
    if (q.length < 2) {
      return c.json({ requirements: [], projects: [], quotations: [] })
    }
    const like = likeParam(q)
    const [requirements, projects, quotations] = await Promise.all([
      db
        .prepare(
          "SELECT r.* FROM requirements r WHERE r.user_id = ? AND (r.title LIKE ? ESCAPE '\\' OR r.id LIKE ? ESCAPE '\\' OR r.category LIKE ? ESCAPE '\\') ORDER BY r.created_at DESC LIMIT 5",
        )
        .bind(user.id, like, like, like)
        .all<RequirementRow>(),
      db
        .prepare(
          `${PROJECT_SELECT} WHERE p.user_id = ? AND (p.title LIKE ? ESCAPE '\\' OR p.id LIKE ? ESCAPE '\\' OR p.category LIKE ? ESCAPE '\\') ORDER BY p.updated_at DESC LIMIT 5`,
        )
        .bind(user.id, like, like, like)
        .all<ProjectRow>(),
      db
        .prepare(
          `${QUOTATION_SELECT} WHERE q.user_id = ? AND q.status != 'draft' AND (q.title LIKE ? ESCAPE '\\' OR q.id LIKE ? ESCAPE '\\') ORDER BY q.created_at DESC LIMIT 5`,
        )
        .bind(user.id, like, like)
        .all<QuotationRow>(),
    ])
    return c.json({
      requirements: requirements.results.map(toRequirementSummary),
      projects: projects.results.map(toProjectSummary),
      quotations: quotations.results.map(toQuotation),
    })
  })
}


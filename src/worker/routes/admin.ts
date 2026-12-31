import type { Hono } from 'hono'
import { formatINR } from '../../shared/format'
import {
  PROJECT_PRIORITIES,
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  SERVICE_CATEGORIES,
  type CustomerDetail,
  type CustomerSummary,
  type ProjectStatus,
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
  pageParams,
  parseUpload,
  preview,
  readJson,
  text,
  type AppContext,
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
import { uniqueCode } from '../security'

const PROJECT_STATUS_VALUES: ProjectStatus[] = PROJECT_STATUSES.map(
  (item) => item.value,
)

export function registerAdminRoutes(app: Hono<AppContext>) {
  // -------------------------------------------------------------------------
  // Overview
  // -------------------------------------------------------------------------

  app.get('/api/admin/overview', async (c) => {
    const db = c.get('db')
    const [
      customers,
      newRequirements,
      pendingQuotations,
      activeProjects,
      completedProjects,
      revenue,
      recentRequirements,
      activeList,
      pendingQuoteList,
    ] = await Promise.all([
      db
        .prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'customer'")
        .first<{ n: number }>(),
      db
        .prepare("SELECT COUNT(*) AS n FROM requirements WHERE status = 'submitted'")
        .first<{ n: number }>(),
      db
        .prepare("SELECT COUNT(*) AS n FROM quotations WHERE status IN ('sent', 'modification_requested')")
        .first<{ n: number }>(),
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM projects WHERE status NOT IN ('completed', 'cancelled')",
        )
        .first<{ n: number }>(),
      db
        .prepare("SELECT COUNT(*) AS n FROM projects WHERE status = 'completed'")
        .first<{ n: number }>(),
      db
        .prepare("SELECT COALESCE(SUM(cost), 0) AS n FROM quotations WHERE status = 'accepted'")
        .first<{ n: number }>(),
      db
        .prepare(
          `SELECT r.*, u.full_name AS customer_name, u.email AS customer_email,
            (SELECT p.id FROM projects p WHERE p.requirement_id = r.id LIMIT 1) AS project_id
           FROM requirements r JOIN users u ON u.id = r.user_id
           WHERE r.status != 'draft' ORDER BY r.created_at DESC, r.id DESC LIMIT 5`,
        )
        .all<RequirementRow>(),
      db
        .prepare(
          `${PROJECT_SELECT} WHERE p.status NOT IN ('completed', 'cancelled') ORDER BY p.updated_at DESC, p.id DESC LIMIT 5`,
        )
        .all<ProjectRow>(),
      db
        .prepare(
          `${QUOTATION_SELECT} WHERE q.status IN ('sent', 'modification_requested') ORDER BY COALESCE(q.sent_at, q.updated_at) DESC LIMIT 5`,
        )
        .all<QuotationRow>(),
    ])
    return c.json({
      stats: {
        totalCustomers: customers?.n || 0,
        newRequirements: newRequirements?.n || 0,
        pendingQuotations: pendingQuotations?.n || 0,
        activeProjects: activeProjects?.n || 0,
        completedProjects: completedProjects?.n || 0,
        totalRevenue: revenue?.n || 0,
      },
      recentRequirements: recentRequirements.results.map(toRequirementSummary),
      activeProjects: activeList.results.map(toProjectSummary),
      pendingQuotations: pendingQuoteList.results.map(toQuotation),
    })
  })

  // -------------------------------------------------------------------------
  // Requirements
  // -------------------------------------------------------------------------

  app.get('/api/admin/requirements', async (c) => {
    const db = c.get('db')
    const q = (c.req.query('q') || '').trim().slice(0, 100)
    const status = c.req.query('status') || ''
    const category = c.req.query('category') || ''
    const sort = c.req.query('sort') || 'newest'
    const { page, pageSize, offset } = pageParams(c, 8, 50)

    const where = ["r.status != 'draft'"]
    const params: unknown[] = []
    if (status && status !== 'all') {
      if (
        ['submitted', 'under_review', 'clarification_requested', 'quotation_sent', 'approved', 'rejected', 'converted'].includes(status)
      ) {
        where.push('r.status = ?')
        params.push(status)
      }
    }
    if (category && (SERVICE_CATEGORIES as readonly string[]).includes(category)) {
      where.push('r.category = ?')
      params.push(category)
    }
    if (q) {
      where.push(
        "(r.title LIKE ? ESCAPE '\\' OR r.id LIKE ? ESCAPE '\\' OR r.category LIKE ? ESCAPE '\\' OR u.full_name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')",
      )
      const like = likeParam(q)
      params.push(like, like, like, like, like)
    }
    const orderBy =
      {
        newest: 'r.created_at DESC, r.id DESC',
        oldest: 'r.created_at ASC, r.id ASC',
        budget_high: 'COALESCE(r.budget_max, r.budget_min) DESC, r.created_at DESC',
        budget_low: 'r.budget_min ASC, r.created_at DESC',
        title: 'r.title COLLATE NOCASE ASC',
      }[sort] || 'r.created_at DESC, r.id DESC'
    const clause = where.join(' AND ')
    const totalRow = await db
      .prepare(
        `SELECT COUNT(*) AS n FROM requirements r JOIN users u ON u.id = r.user_id WHERE ${clause}`,
      )
      .bind(...params)
      .first<{ n: number }>()
    const rows = await db
      .prepare(
        `SELECT r.*, u.full_name AS customer_name, u.email AS customer_email,
          (SELECT p.id FROM projects p WHERE p.requirement_id = r.id LIMIT 1) AS project_id
         FROM requirements r JOIN users u ON u.id = r.user_id
         WHERE ${clause} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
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

  app.get('/api/admin/requirements/:id', async (c) => {
    const requirement = await loadRequirementDetail(c.get('db'), c.req.param('id'))
    if (!requirement || requirement.status === 'draft') {
      fail(404, 'Requirement not found.')
    }
    return c.json({ requirement })
  })

  app.post('/api/admin/requirements/:id/action', async (c) => {
    const db = c.get('db')
    const id = c.req.param('id')
    const requirement = await loadRequirementDetail(db, id)
    if (!requirement || requirement.status === 'draft') {
      fail(404, 'Requirement not found.')
    }
    const body = await readJson(c)
    const action = enumField(body.action, 'action', [
      'accept',
      'reject',
      'request_clarification',
      'under_review',
    ] as const)
    const note = text(body.note, 'Note', { max: 500, optional: true })
    const now = Date.now()

    if (requirement.status === 'converted') {
      fail(400, 'This requirement is already converted into a project.')
    }

    if (action === 'accept') {
      if (!['submitted', 'under_review', 'clarification_requested'].includes(requirement.status)) {
        fail(
          400,
          'This requirement already has a quotation. Review the existing quotations instead.',
        )
      }
      await db
        .prepare("UPDATE requirements SET status = 'under_review', admin_note = NULL, updated_at = ? WHERE id = ?")
        .bind(now, id)
        .run()
      await notify(
        c,
        requirement.userId,
        'requirement_accepted',
        'Requirement accepted',
        `Good news! "${requirement.title}" (${id}) has been accepted for review. We will send you a quotation shortly.`,
        `/app/requirements/${id}`,
      )
    } else if (action === 'reject') {
      await db
        .prepare("UPDATE requirements SET status = 'rejected', admin_note = ?, updated_at = ? WHERE id = ?")
        .bind(note || null, now, id)
        .run()
      await notify(
        c,
        requirement.userId,
        'requirement_rejected',
        'Requirement rejected',
        `We could not take "${requirement.title}" (${id}) forward.${note ? ` Reason: ${note}` : ''} You can contact us for more details.`,
        `/app/requirements/${id}`,
      )
    } else if (action === 'request_clarification') {
      if (note.length < 5) {
        fail(400, 'Write what you need clarified (at least 5 characters).')
      }
      await db
        .prepare("UPDATE requirements SET status = 'clarification_requested', admin_note = ?, updated_at = ? WHERE id = ?")
        .bind(note, now, id)
        .run()
      await notify(
        c,
        requirement.userId,
        'requirement_clarification',
        'More details needed',
        `We need a clarification for "${requirement.title}" (${id}): ${note}`,
        `/app/requirements/${id}`,
      )
    } else {
      await db
        .prepare("UPDATE requirements SET status = 'under_review', updated_at = ? WHERE id = ?")
        .bind(now, id)
        .run()
    }
    return c.json({
      requirement: await loadRequirementDetail(db, id),
    })
  })

  // -------------------------------------------------------------------------
  // Quotations
  // -------------------------------------------------------------------------

  app.get('/api/admin/quotations', async (c) => {
    const db = c.get('db')
    const q = (c.req.query('q') || '').trim().slice(0, 100)
    const status = c.req.query('status') || ''
    const { page, pageSize, offset } = pageParams(c, 8, 50)
    const where = ['1 = 1']
    const params: unknown[] = []
    if (status && status !== 'all') {
      where.push('q.status = ?')
      params.push(status)
    }
    if (q) {
      where.push(
        "(q.id LIKE ? ESCAPE '\\' OR q.title LIKE ? ESCAPE '\\' OR u.full_name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')",
      )
      const like = likeParam(q)
      params.push(like, like, like, like)
    }
    const clause = where.join(' AND ')
    const totalRow = await db
      .prepare(
        `SELECT COUNT(*) AS n FROM quotations q JOIN users u ON u.id = q.user_id WHERE ${clause}`,
      )
      .bind(...params)
      .first<{ n: number }>()
    const rows = await db
      .prepare(
        `${QUOTATION_SELECT} WHERE ${clause} ORDER BY q.updated_at DESC, q.id DESC LIMIT ? OFFSET ?`,
      )
      .bind(...params, pageSize, offset)
      .all<QuotationRow>()
    return c.json({
      items: rows.results.map(toQuotation),
      total: totalRow?.n || 0,
      page,
      pageSize,
    })
  })

  app.post('/api/admin/quotations', async (c) => {
    const db = c.get('db')
    const body = await readJson(c)
    const requirementId = text(body.requirementId, 'Requirement', { max: 60 })
    const requirement = await loadRequirementDetail(db, requirementId)
    if (!requirement || requirement.status === 'draft') {
      fail(404, 'Requirement not found.')
    }
    if (requirement.status === 'converted') {
      fail(400, 'This requirement is already a project.')
    }
    if (requirement.status === 'rejected') {
      fail(400, 'This requirement was rejected. Reopen it before sending a quotation.')
    }
    const title = text(body.title, 'Project title', { min: 3, max: 160 })
    const scope = text(body.scope, 'Scope of work', { min: 10, max: 5000 })
    const cost = intField(body.cost, 'Development cost', { min: 100, max: 100_000_000 })
    const timeline = text(body.timeline, 'Estimated delivery timeline', { min: 2, max: 200 })
    const paymentTerms = text(body.paymentTerms, 'Payment terms', { min: 2, max: 1000 })
    const notes = text(body.notes, 'Additional notes', { max: 2000, optional: true })
    const send = body.send === true
    const id = await uniqueCode(db, 'quotations', 'QTN')
    const now = Date.now()
    const statements = [
      db
        .prepare(
          `INSERT INTO quotations (id, requirement_id, user_id, title, scope, cost, timeline, payment_terms, notes, status, created_at, updated_at, sent_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          requirement.id,
          requirement.userId,
          title,
          scope,
          cost,
          timeline,
          paymentTerms,
          notes,
          send ? 'sent' : 'draft',
          now,
          now,
          send ? now : null,
        ),
    ]
    if (send) {
      statements.push(
        db
          .prepare("UPDATE requirements SET status = 'quotation_sent', admin_note = NULL, updated_at = ? WHERE id = ?")
          .bind(now, requirement.id),
      )
    }
    await db.batch(statements)
    if (send) {
      await notify(
        c,
        requirement.userId,
        'quotation_received',
        'Quotation received',
        `A quotation (${id}) for "${title}" is ready for review. Development cost: ${formatINR(cost)}.`,
        '/app/quotations',
      )
    }
    return c.json({ quotation: await loadQuotation(db, id) }, 201)
  })

  app.patch('/api/admin/quotations/:id', async (c) => {
    const db = c.get('db')
    const id = c.req.param('id')
    const quote = await loadQuotation(db, id)
    if (!quote) fail(404, 'Quotation not found.')
    if (quote.status === 'accepted') {
      fail(400, 'Accepted quotations cannot be edited.')
    }
    const body = await readJson(c)
    const title = text(body.title, 'Project title', { min: 3, max: 160 })
    const scope = text(body.scope, 'Scope of work', { min: 10, max: 5000 })
    const cost = intField(body.cost, 'Development cost', { min: 100, max: 100_000_000 })
    const timeline = text(body.timeline, 'Estimated delivery timeline', { min: 2, max: 200 })
    const paymentTerms = text(body.paymentTerms, 'Payment terms', { min: 2, max: 1000 })
    const notes = text(body.notes, 'Additional notes', { max: 2000, optional: true })
    const send = body.send === true
    const now = Date.now()
    if (send) {
      await db.batch([
        db
          .prepare(
            "UPDATE quotations SET title = ?, scope = ?, cost = ?, timeline = ?, payment_terms = ?, notes = ?, status = 'sent', sent_at = ?, responded_at = NULL, response_note = '', updated_at = ? WHERE id = ?",
          )
          .bind(title, scope, cost, timeline, paymentTerms, notes, now, now, id),
        db
          .prepare("UPDATE requirements SET status = 'quotation_sent', admin_note = NULL, updated_at = ? WHERE id = ?")
          .bind(now, quote.requirementId),
      ])
      await notify(
        c,
        quote.userId,
        'quotation_received',
        'Quotation updated',
        `A revised quotation (${id}) for "${title}" is ready for review. Development cost: ${formatINR(cost)}.`,
        '/app/quotations',
      )
    } else {
      await db
        .prepare(
          'UPDATE quotations SET title = ?, scope = ?, cost = ?, timeline = ?, payment_terms = ?, notes = ?, updated_at = ? WHERE id = ?',
        )
        .bind(title, scope, cost, timeline, paymentTerms, notes, now, id)
        .run()
    }
    return c.json({ quotation: await loadQuotation(db, id) })
  })

  app.get('/api/admin/quotations/:id/pdf', async (c) => {
    const quote = await loadQuotation(c.get('db'), c.req.param('id'))
    if (!quote) fail(404, 'Quotation not found.')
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

  // -------------------------------------------------------------------------
  // Projects
  // -------------------------------------------------------------------------

  app.get('/api/admin/projects', async (c) => {
    const db = c.get('db')
    const q = (c.req.query('q') || '').trim().slice(0, 100)
    const status = c.req.query('status') || ''
    const sort = c.req.query('sort') || 'newest'
    const { page, pageSize, offset } = pageParams(c, 8, 50)
    const where = ['1 = 1']
    const params: unknown[] = []
    if (PROJECT_STATUS_VALUES.includes(status as ProjectStatus)) {
      where.push('p.status = ?')
      params.push(status)
    }
    if (q) {
      where.push(
        "(p.title LIKE ? ESCAPE '\\' OR p.id LIKE ? ESCAPE '\\' OR u.full_name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')",
      )
      const like = likeParam(q)
      params.push(like, like, like, like)
    }
    const orderBy =
      {
        newest: 'p.created_at DESC, p.id DESC',
        oldest: 'p.created_at ASC',
        updated: 'p.updated_at DESC',
        progress: 'p.progress DESC',
      }[sort] || 'p.created_at DESC, p.id DESC'
    const clause = where.join(' AND ')
    const totalRow = await db
      .prepare(
        `SELECT COUNT(*) AS n FROM projects p JOIN users u ON u.id = p.user_id WHERE ${clause}`,
      )
      .bind(...params)
      .first<{ n: number }>()
    const rows = await db
      .prepare(
        `${PROJECT_SELECT} WHERE ${clause} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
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

  app.post('/api/admin/projects', async (c) => {
    const db = c.get('db')
    const body = await readJson(c)
    const quotationId = text(body.quotationId, 'Quotation', { max: 60 })
    const quote = await loadQuotation(db, quotationId)
    if (!quote) fail(404, 'Quotation not found.')
    if (quote.status !== 'accepted') {
      fail(400, 'Only an accepted quotation can be converted into a project.')
    }
    if (quote.projectId) fail(400, 'This quotation is already linked to a project.')
    const requirement = await db
      .prepare('SELECT * FROM requirements WHERE id = ?')
      .bind(quote.requirementId)
      .first<RequirementRow>()
    if (!requirement) fail(404, 'Requirement not found.')
    const existing = await db
      .prepare('SELECT id FROM projects WHERE requirement_id = ?')
      .bind(requirement.id)
      .first()
    if (existing) fail(400, 'A project already exists for this requirement.')
    const id = await uniqueCode(db, 'projects', 'PRJ')
    const now = Date.now()
    await db.batch([
      db
        .prepare(
          `INSERT INTO projects (id, requirement_id, quotation_id, user_id, title, category, description, status, priority, progress, expected_completion, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', 'medium', 0, NULL, ?, ?)`,
        )
        .bind(
          id,
          requirement.id,
          quote.id,
          requirement.user_id,
          quote.title || requirement.title,
          requirement.category,
          quote.scope,
          now,
          now,
        ),
      db
        .prepare("UPDATE requirements SET status = 'converted', updated_at = ? WHERE id = ?")
        .bind(now, requirement.id),
    ])
    await notify(
      c,
      requirement.user_id,
      'project_created',
      'Project created',
      `Your project "${quote.title}" (${id}) is now active. Track progress from your dashboard.`,
      `/app/projects/${id}`,
    )
    return c.json({ project: await loadProjectDetail(db, id) }, 201)
  })

  app.get('/api/admin/projects/:id', async (c) => {
    const project = await loadProjectDetail(c.get('db'), c.req.param('id'))
    if (!project) fail(404, 'Project not found.')
    return c.json({ project })
  })

  app.patch('/api/admin/projects/:id', async (c) => {
    const db = c.get('db')
    const id = c.req.param('id')
    const project = await loadProjectDetail(db, id)
    if (!project) fail(404, 'Project not found.')
    const body = await readJson(c)
    const now = Date.now()
    const sets: string[] = ['updated_at = ?']
    const values: unknown[] = [now]

    let nextStatus = project.status
    if (body.status !== undefined) {
      nextStatus = enumField(body.status, 'project status', PROJECT_STATUS_VALUES)
    }
    let nextProgress = project.progress
    if (body.progress !== undefined) {
      nextProgress = intField(body.progress, 'Progress', { min: 0, max: 100 })
      sets.push('progress = ?')
      values.push(nextProgress)
    } else if (nextStatus !== project.status && nextStatus === 'completed') {
      nextProgress = 100
      sets.push('progress = ?')
      values.push(100)
    }
    if (body.priority !== undefined) {
      const priority = enumField(body.priority, 'priority', PROJECT_PRIORITIES)
      sets.push('priority = ?')
      values.push(priority)
    }
    if (body.expectedCompletion !== undefined) {
      const expected = dateField(body.expectedCompletion, 'Expected completion date', true)
      sets.push('expected_completion = ?')
      values.push(expected || null)
    }
    if (body.title !== undefined) {
      const title = text(body.title, 'Project title', { min: 3, max: 160 })
      sets.push('title = ?')
      values.push(title)
    }
    if (body.description !== undefined) {
      const description = text(body.description, 'Project description', { max: 5000, optional: true })
      sets.push('description = ?')
      values.push(description)
    }
    if (nextStatus !== project.status) {
      sets.push('status = ?')
      values.push(nextStatus)
      if (nextStatus === 'completed') {
        sets.push('completed_at = ?')
        values.push(now)
      } else if (project.status === 'completed') {
        sets.push('completed_at = NULL')
      }
    }
    if (sets.length === 1) {
      return c.json({ project })
    }
    await db
      .prepare(`UPDATE projects SET ${sets.join(', ')} WHERE id = ?`)
      .bind(...values, id)
      .run()
    if (nextStatus !== project.status) {
      if (nextStatus === 'completed') {
        await notify(
          c,
          project.userId,
          'project_completed',
          'Project completed',
          `"${project.title}" (${id}) is complete. Review and download your deliverables now.`,
          `/app/projects/${id}`,
        )
      } else {
        await notify(
          c,
          project.userId,
          'project_status',
          'Project status updated',
          `"${project.title}" (${id}) is now: ${PROJECT_STATUS_LABELS[nextStatus]}.`,
          `/app/projects/${id}`,
        )
      }
    }
    return c.json({ project: await loadProjectDetail(db, id) })
  })

  app.post('/api/admin/projects/:id/milestones', async (c) => {
    const db = c.get('db')
    const projectId = c.req.param('id')
    const project = await loadProjectDetail(db, projectId)
    if (!project) fail(404, 'Project not found.')
    const body = await readJson(c)
    const title = text(body.title, 'Milestone title', { min: 2, max: 120 })
    const description = text(body.description, 'Milestone description', { max: 1000, optional: true })
    const dueDate = dateField(body.dueDate, 'Due date', true)
    const now = Date.now()
    await db.batch([
      db
        .prepare(
          'INSERT INTO project_milestones (id, project_id, title, description, due_date, done, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
        )
        .bind(crypto.randomUUID(), projectId, title, description, dueDate || null, now),
      db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').bind(now, projectId),
    ])
    return c.json({ project: await loadProjectDetail(db, projectId) }, 201)
  })

  app.patch('/api/admin/projects/:id/milestones/:mid', async (c) => {
    const db = c.get('db')
    const projectId = c.req.param('id')
    const mid = c.req.param('mid')
    const project = await loadProjectDetail(db, projectId)
    if (!project) fail(404, 'Project not found.')
    const milestone = project.milestones.find((item) => item.id === mid)
    if (!milestone) fail(404, 'Milestone not found.')
    const body = await readJson(c)
    const sets: string[] = []
    const values: unknown[] = []
    if (body.title !== undefined) {
      sets.push('title = ?')
      values.push(text(body.title, 'Milestone title', { min: 2, max: 120 }))
    }
    if (body.description !== undefined) {
      sets.push('description = ?')
      values.push(text(body.description, 'Milestone description', { max: 1000, optional: true }))
    }
    if (body.dueDate !== undefined) {
      sets.push('due_date = ?')
      values.push(dateField(body.dueDate, 'Due date', true) || null)
    }
    if (body.done !== undefined) {
      if (typeof body.done !== 'boolean') fail(400, 'done must be true or false.')
      sets.push('done = ?')
      values.push(body.done ? 1 : 0)
      sets.push('completed_at = ?')
      values.push(body.done ? Date.now() : null)
    }
    if (!sets.length) return c.json({ project })
    await db
      .prepare(`UPDATE project_milestones SET ${sets.join(', ')} WHERE id = ? AND project_id = ?`)
      .bind(...values, mid, projectId)
      .run()
    await db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').bind(Date.now(), projectId).run()
    return c.json({ project: await loadProjectDetail(db, projectId) })
  })

  app.delete('/api/admin/projects/:id/milestones/:mid', async (c) => {
    const db = c.get('db')
    const projectId = c.req.param('id')
    const project = await loadProjectDetail(db, projectId)
    if (!project) fail(404, 'Project not found.')
    const result = await db
      .prepare('DELETE FROM project_milestones WHERE id = ? AND project_id = ? RETURNING id')
      .bind(c.req.param('mid'), projectId)
      .first()
    if (!result) fail(404, 'Milestone not found.')
    return c.json({ project: await loadProjectDetail(db, projectId) })
  })

  app.post('/api/admin/projects/:id/updates', async (c) => {
    const db = c.get('db')
    const projectId = c.req.param('id')
    const project = await loadProjectDetail(db, projectId)
    if (!project) fail(404, 'Project not found.')
    const body = await readJson(c)
    const note = text(body.note, 'Update note', { max: 2000, optional: true })
    const screenshot =
      body.screenshot !== undefined && body.screenshot !== null
        ? parseUpload(body.screenshot, { imagesOnly: true })
        : null
    if (!note && !screenshot) fail(400, 'Add a note or a screenshot.')
    const now = Date.now()
    await db.batch([
      db
        .prepare(
          `INSERT INTO project_updates (id, project_id, note, screenshot_name, screenshot_mime, screenshot_size, screenshot_data, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          crypto.randomUUID(),
          projectId,
          note,
          screenshot?.name ?? null,
          screenshot?.mime ?? null,
          screenshot?.size ?? null,
          screenshot?.data ?? null,
          now,
        ),
      db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').bind(now, projectId),
    ])
    await notify(
      c,
      project.userId,
      'project_update',
      'New project update',
      `"${project.title}" has a new update: ${preview(note || 'New screenshot shared')}`,
      `/app/projects/${projectId}`,
    )
    return c.json({ project: await loadProjectDetail(db, projectId) }, 201)
  })

  app.post('/api/admin/projects/:id/deliverables', async (c) => {
    const db = c.get('db')
    const projectId = c.req.param('id')
    const project = await loadProjectDetail(db, projectId)
    if (!project) fail(404, 'Project not found.')
    const body = await readJson(c)
    const file = parseUpload(body.file)
    const note = text(body.note, 'Deliverable note', { max: 500, optional: true })
    const now = Date.now()
    await db.batch([
      db
        .prepare(
          `INSERT INTO deliverables (id, project_id, filename, mime, size, data, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(crypto.randomUUID(), projectId, file.name, file.mime, file.size, file.data, note, now),
      db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').bind(now, projectId),
    ])
    await notify(
      c,
      project.userId,
      'deliverable_ready',
      'New deliverable available',
      `"${file.name}" is ready to download for "${project.title}".`,
      `/app/projects/${projectId}`,
    )
    return c.json({ project: await loadProjectDetail(db, projectId) }, 201)
  })

  // -------------------------------------------------------------------------
  // Customers
  // -------------------------------------------------------------------------

  type CustomerRow = {
    id: string
    full_name: string
    email: string
    phone: string
    created_at: number
    company: string
    city: string
    requirement_count: number
    project_count: number
    total_value: number
  }

  app.get('/api/admin/customers', async (c) => {
    const db = c.get('db')
    const q = (c.req.query('q') || '').trim().slice(0, 100)
    const { page, pageSize, offset } = pageParams(c, 8, 50)
    const where = ["u.role = 'customer'"]
    const params: unknown[] = []
    if (q) {
      where.push(
        "(u.full_name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\' OR u.phone LIKE ? ESCAPE '\\' OR cp.company LIKE ? ESCAPE '\\')",
      )
      const like = likeParam(q)
      params.push(like, like, like, like)
    }
    const clause = where.join(' AND ')
    const totalRow = await db
      .prepare(
        `SELECT COUNT(*) AS n FROM users u LEFT JOIN customer_profiles cp ON cp.user_id = u.id WHERE ${clause}`,
      )
      .bind(...params)
      .first<{ n: number }>()
    const rows = await db
      .prepare(
        `SELECT u.id, u.full_name, u.email, u.phone, u.created_at,
           COALESCE(cp.company, '') AS company, COALESCE(cp.city, '') AS city,
           (SELECT COUNT(*) FROM requirements r WHERE r.user_id = u.id AND r.status != 'draft') AS requirement_count,
           (SELECT COUNT(*) FROM projects p WHERE p.user_id = u.id) AS project_count,
           (SELECT COALESCE(SUM(q.cost), 0) FROM quotations q WHERE q.user_id = u.id AND q.status = 'accepted') AS total_value
         FROM users u LEFT JOIN customer_profiles cp ON cp.user_id = u.id
         WHERE ${clause} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
      )
      .bind(...params, pageSize, offset)
      .all<CustomerRow>()
    const items: CustomerSummary[] = rows.results.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      company: row.company,
      city: row.city,
      createdAt: row.created_at,
      requirementCount: row.requirement_count,
      projectCount: row.project_count,
      totalValue: row.total_value,
    }))
    return c.json({
      items,
      total: totalRow?.n || 0,
      page,
      pageSize,
    })
  })

  app.get('/api/admin/threads', async (c) => {
    const db = c.get('db')
    type ThreadRow = {
      user_id: string
      project_id: string | null
      body: string
      attachment_name: string | null
      sender_role: string
      read_by_admin: number | null
      created_at: number
      customer_name: string
      customer_email: string
      project_title: string | null
    }
    const rows = await db
      .prepare(
        `SELECT m.user_id, m.project_id, m.body, m.attachment_name, m.sender_role, m.read_by_admin, m.created_at,
           u.full_name AS customer_name, u.email AS customer_email, p.title AS project_title
         FROM messages m
         JOIN users u ON u.id = m.user_id
         LEFT JOIN projects p ON p.id = m.project_id
         ORDER BY m.created_at DESC, m.id DESC`,
      )
      .all<ThreadRow>()
    const threads = new Map<string, Thread>()
    for (const row of rows.results) {
      const key = `${row.user_id}:${row.project_id || 'general'}`
      let thread = threads.get(key)
      if (!thread) {
        thread = {
          key,
          projectId: row.project_id,
          customerId: row.user_id,
          customerName: row.customer_name,
          customerEmail: row.customer_email,
          projectTitle:
            row.project_title || (row.project_id ? 'Project' : 'General enquiry'),
          lastMessage:
            row.body || (row.attachment_name ? 'Sent an attachment' : ''),
          lastAt: row.created_at,
          unread: 0,
        }
        threads.set(key, thread)
      }
      if (row.sender_role === 'customer' && row.read_by_admin === null) {
        thread.unread++
      }
    }
    return c.json({ threads: [...threads.values()] })
  })

  app.get('/api/admin/messages', async (c) => {
    const db = c.get('db')
    const customerId = (c.req.query('customerId') || '').trim()
    const projectId = (c.req.query('projectId') || '').trim()
    if (!customerId) fail(400, 'Choose a customer to open the conversation.')
    const customer = await db
      .prepare("SELECT id, full_name, email FROM users WHERE id = ? AND role = 'customer'")
      .bind(customerId)
      .first<{ id: string; full_name: string; email: string }>()
    if (!customer) fail(404, 'Customer not found.')
    let project: { id: string; title: string } | null = null
    if (projectId) {
      const row = await db
        .prepare('SELECT id, title FROM projects WHERE id = ? AND user_id = ?')
        .bind(projectId, customer.id)
        .first<{ id: string; title: string }>()
      if (!row) fail(404, 'Project not found for this customer.')
      project = row
    }
    const rows = projectId
      ? await db
          .prepare(
            'SELECT id, user_id, project_id, sender_id, sender_role, body, attachment_name, attachment_mime, attachment_size, read_by_customer, read_by_admin, created_at FROM messages WHERE user_id = ? AND project_id = ? ORDER BY created_at ASC, id ASC',
          )
          .bind(customer.id, projectId)
          .all<MessageRow>()
      : await db
          .prepare(
            'SELECT id, user_id, project_id, sender_id, sender_role, body, attachment_name, attachment_mime, attachment_size, read_by_customer, read_by_admin, created_at FROM messages WHERE user_id = ? AND project_id IS NULL ORDER BY created_at ASC, id ASC',
          )
          .bind(customer.id)
          .all<MessageRow>()
    const now = Date.now()
    if (projectId) {
      await db
        .prepare(
          "UPDATE messages SET read_by_admin = ? WHERE user_id = ? AND project_id = ? AND sender_role = 'customer' AND read_by_admin IS NULL",
        )
        .bind(now, customer.id, projectId)
        .run()
    } else {
      await db
        .prepare(
          "UPDATE messages SET read_by_admin = ? WHERE user_id = ? AND project_id IS NULL AND sender_role = 'customer' AND read_by_admin IS NULL",
        )
        .bind(now, customer.id)
        .run()
    }
    return c.json({
      customer: {
        id: customer.id,
        fullName: customer.full_name,
        email: customer.email,
      },
      project: project ? { id: project.id, title: project.title } : null,
      messages: rows.results.map((row) => toMessage(row, 'admin')),
    })
  })

  app.post('/api/admin/messages', async (c) => {
    const db = c.get('db')
    const admin = c.get('user')
    const body = await readJson(c)
    const customerId = text(body.customerId, 'Customer', { max: 60 })
    const customer = await db
      .prepare("SELECT id, full_name FROM users WHERE id = ? AND role = 'customer'")
      .bind(customerId)
      .first<{ id: string; full_name: string }>()
    if (!customer) fail(404, 'Customer not found.')
    const projectIdRaw = body.projectId
    let projectId: string | null = null
    if (typeof projectIdRaw === 'string' && projectIdRaw.trim()) {
      projectId = projectIdRaw.trim()
      const project = await db
        .prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?')
        .bind(projectId, customer.id)
        .first()
      if (!project) fail(404, 'Project not found for this customer.')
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
         VALUES (?, ?, ?, ?, 'admin', ?, ?, ?, ?, ?, NULL, ?, ?)`,
      )
      .bind(
        id,
        customer.id,
        projectId,
        admin.id,
        messageBody,
        attachment?.name ?? null,
        attachment?.mime ?? null,
        attachment?.size ?? null,
        attachment?.data ?? null,
        now,
        now,
      )
      .run()
    await notify(
      c,
      customer.id,
      'new_message',
      'New message from Helping Hands',
      preview(messageBody || attachment?.name || 'Attachment', 140),
      `/app/messages?project=${projectId || ''}`,
    )
    return c.json(
      {
        message: toMessage(
          {
            id,
            user_id: customer.id,
            project_id: projectId,
            sender_id: admin.id,
            sender_role: 'admin',
            body: messageBody,
            attachment_name: attachment?.name ?? null,
            attachment_mime: attachment?.mime ?? null,
            attachment_size: attachment?.size ?? null,
            read_by_customer: null,
            read_by_admin: now,
            created_at: now,
          },
          'admin',
        ),
      },
      201,
    )
  })

  app.get('/api/admin/customers/:id', async (c) => {
    const db = c.get('db')
    const id = c.req.param('id')
    const userRow = await db
      .prepare(
        `SELECT u.id, u.full_name, u.email, u.phone, u.created_at,
           COALESCE(cp.company, '') AS company, COALESCE(cp.city, '') AS city,
           COALESCE(cp.country, '') AS country, COALESCE(cp.bio, '') AS bio
         FROM users u LEFT JOIN customer_profiles cp ON cp.user_id = u.id
         WHERE u.id = ? AND u.role = 'customer'`,
      )
      .bind(id)
      .first<{
        id: string
        full_name: string
        email: string
        phone: string
        created_at: number
        company: string
        city: string
        country: string
        bio: string
      }>()
    if (!userRow) fail(404, 'Customer not found.')
    const [requirements, projects, quotations] = await Promise.all([
      db
        .prepare(
          `SELECT r.*, u.full_name AS customer_name, u.email AS customer_email,
            (SELECT p.id FROM projects p WHERE p.requirement_id = r.id LIMIT 1) AS project_id
           FROM requirements r JOIN users u ON u.id = r.user_id
           WHERE r.user_id = ? AND r.status != 'draft' ORDER BY r.created_at DESC, r.id DESC`,
        )
        .bind(id)
        .all<RequirementRow>(),
      db
        .prepare(`${PROJECT_SELECT} WHERE p.user_id = ? ORDER BY p.created_at DESC, p.id DESC`)
        .bind(id)
        .all<ProjectRow>(),
      db
        .prepare(
          `${QUOTATION_SELECT} WHERE q.user_id = ? AND q.status != 'draft' ORDER BY q.created_at DESC, q.id DESC`,
        )
        .bind(id)
        .all<QuotationRow>(),
    ])
    const totalValue = quotations.results
      .filter((row) => row.status === 'accepted')
      .reduce((sum, row) => sum + row.cost, 0)
    const detail: CustomerDetail = {
      customer: {
        id: userRow.id,
        fullName: userRow.full_name,
        email: userRow.email,
        phone: userRow.phone,
        company: userRow.company,
        city: userRow.city,
        country: userRow.country,
        bio: userRow.bio,
        createdAt: userRow.created_at,
        requirementCount: requirements.results.length,
        projectCount: projects.results.length,
        totalValue,
      },
      requirements: requirements.results.map(toRequirementSummary),
      projects: projects.results.map(toProjectSummary),
      quotations: quotations.results.map(toQuotation),
    }
    return c.json({ detail })
  })

  // -------------------------------------------------------------------------
  // Global search (admin scope)
  // -------------------------------------------------------------------------

  app.get('/api/admin/search', async (c) => {
    const db = c.get('db')
    const q = (c.req.query('q') || '').trim().slice(0, 100)
    if (q.length < 2) {
      return c.json({ requirements: [], projects: [], customers: [] })
    }
    const like = likeParam(q)
    const [requirements, projects, customers] = await Promise.all([
      db
        .prepare(
          `SELECT r.*, u.full_name AS customer_name, u.email AS customer_email,
            (SELECT p.id FROM projects p WHERE p.requirement_id = r.id LIMIT 1) AS project_id
           FROM requirements r JOIN users u ON u.id = r.user_id
           WHERE r.status != 'draft' AND (r.title LIKE ? ESCAPE '\\' OR r.id LIKE ? ESCAPE '\\' OR u.full_name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')
           ORDER BY r.created_at DESC LIMIT 5`,
        )
        .bind(like, like, like, like)
        .all<RequirementRow>(),
      db
        .prepare(
          `${PROJECT_SELECT} WHERE p.title LIKE ? ESCAPE '\\' OR p.id LIKE ? ESCAPE '\\' OR u.full_name LIKE ? ESCAPE '\\' ORDER BY p.updated_at DESC LIMIT 5`,
        )
        .bind(like, like, like)
        .all<ProjectRow>(),
      db
        .prepare(
          `SELECT u.id, u.full_name, u.email, u.phone, u.created_at, COALESCE(cp.company, '') AS company, COALESCE(cp.city, '') AS city,
             (SELECT COUNT(*) FROM requirements r WHERE r.user_id = u.id AND r.status != 'draft') AS requirement_count,
             (SELECT COUNT(*) FROM projects p WHERE p.user_id = u.id) AS project_count,
             (SELECT COALESCE(SUM(q.cost), 0) FROM quotations q WHERE q.user_id = u.id AND q.status = 'accepted') AS total_value
           FROM users u LEFT JOIN customer_profiles cp ON cp.user_id = u.id
           WHERE u.role = 'customer' AND (u.full_name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\') LIMIT 5`,
        )
        .bind(like, like)
        .all<CustomerRow>(),
    ])
    const customerItems: CustomerSummary[] = customers.results.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      company: row.company,
      city: row.city,
      createdAt: row.created_at,
      requirementCount: row.requirement_count,
      projectCount: row.project_count,
      totalValue: row.total_value,
    }))
    return c.json({
      requirements: requirements.results.map(toRequirementSummary),
      projects: projects.results.map(toProjectSummary),
      customers: customerItems,
    })
  })
}

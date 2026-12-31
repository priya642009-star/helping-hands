import type {
  ProjectDetail,
  ProjectSummary,
  Quotation,
  RequirementDetail,
} from '../shared/types'
import {
  toMilestone,
  toProjectSummary,
  toQuotation,
  toRequirementSummary,
  type MilestoneRow,
  type ProjectRow,
  type QuotationRow,
  type RequirementRow,
} from './mappers'

export const QUOTATION_SELECT = `SELECT q.*, r.title AS requirement_title, r.status AS requirement_status,
  u.full_name AS customer_name, u.email AS customer_email,
  (SELECT p.id FROM projects p WHERE p.quotation_id = q.id LIMIT 1) AS project_id
  FROM quotations q
  JOIN requirements r ON r.id = q.requirement_id
  JOIN users u ON u.id = q.user_id`

export const PROJECT_SELECT = `SELECT p.*, u.full_name AS customer_name, u.email AS customer_email
  FROM projects p JOIN users u ON u.id = p.user_id`

type AttachmentRow = {
  id: string
  filename: string
  mime: string
  size: number
}

type CustomerRow = {
  id: string
  full_name: string
  email: string
  phone: string
  created_at: number | null
}

export async function loadQuotation(
  db: D1Database,
  id: string,
  ownerId?: string | null,
): Promise<Quotation | null> {
  const params: unknown[] = [id]
  let sql = `${QUOTATION_SELECT} WHERE q.id = ?`
  if (ownerId) {
    sql += ' AND q.user_id = ?'
    params.push(ownerId)
  }
  const row = await db
    .prepare(sql)
    .bind(...params)
    .first<QuotationRow>()
  return row ? toQuotation(row) : null
}

export async function loadRequirementDetail(
  db: D1Database,
  id: string,
  ownerId?: string | null,
): Promise<RequirementDetail | null> {
  const params: unknown[] = [id]
  let sql = `SELECT r.*, u.full_name AS customer_name, u.email AS customer_email,
    (SELECT p.id FROM projects p WHERE p.requirement_id = r.id LIMIT 1) AS project_id
    FROM requirements r JOIN users u ON u.id = r.user_id WHERE r.id = ?`
  if (ownerId) {
    sql += ' AND r.user_id = ?'
    params.push(ownerId)
  }
  const row = await db
    .prepare(sql)
    .bind(...params)
    .first<RequirementRow>()
  if (!row) return null

  const [attachments, quotations, project, customer] = await Promise.all([
    db
      .prepare(
        'SELECT id, filename, mime, size FROM requirement_attachments WHERE requirement_id = ? ORDER BY created_at ASC',
      )
      .bind(id)
      .all<AttachmentRow>(),
    db
      .prepare(`${QUOTATION_SELECT} WHERE q.requirement_id = ? ORDER BY q.created_at DESC, q.id DESC`)
      .bind(id)
      .all<QuotationRow>(),
    db
      .prepare(`${PROJECT_SELECT} WHERE p.requirement_id = ? LIMIT 1`)
      .bind(id)
      .first<ProjectRow>(),
    ownerId
      ? Promise.resolve(null)
      : db
          .prepare(
            'SELECT id, full_name, email, phone, created_at FROM users WHERE id = ?',
          )
          .bind(row.user_id)
          .first<CustomerRow>(),
  ])

  const detail: RequirementDetail = {
    ...toRequirementSummary(row),
    userId: row.user_id,
    description: row.description,
    projectType: row.project_type,
    targetAudience: row.target_audience,
    requiredFeatures: row.required_features,
    designStyle: row.design_style,
    referenceLinks: row.reference_links,
    additionalInstructions: row.additional_instructions,
    adminNote: row.admin_note || '',
    attachments: attachments.results.map((item) => ({
      id: item.id,
      name: item.filename,
      mime: item.mime,
      size: item.size,
      url: `/api/files/requirement/${item.id}`,
    })),
    quotations: quotations.results.map(toQuotation),
    project: project ? toProjectSummary(project) : null,
    ...(customer
      ? {
          customer: {
            id: customer.id,
            fullName: customer.full_name,
            email: customer.email,
            phone: customer.phone,
            createdAt: customer.created_at || 0,
          },
        }
      : {}),
  }
  return detail
}

type ProjectUpdateRow = {
  id: string
  note: string
  created_at: number
  screenshot_name: string | null
  screenshot_size: number | null
}

type DeliverableRow = {
  id: string
  filename: string
  mime: string
  size: number
  note: string
  created_at: number
}

type FeedbackRow = {
  id: string
  project_id: string
  rating: number
  comment: string
  created_at: number
  customer_name: string
}

export async function loadProjectDetail(
  db: D1Database,
  id: string,
  ownerId?: string | null,
): Promise<ProjectDetail | null> {
  const params: unknown[] = [id]
  let sql = `${PROJECT_SELECT} WHERE p.id = ?`
  if (ownerId) {
    sql += ' AND p.user_id = ?'
    params.push(ownerId)
  }
  const row = await db
    .prepare(sql)
    .bind(...params)
    .first<ProjectRow>()
  if (!row) return null

  const [milestones, updates, deliverables, feedback, quotation] =
    await Promise.all([
      db
        .prepare(
          'SELECT * FROM project_milestones WHERE project_id = ? ORDER BY created_at ASC, id ASC',
        )
        .bind(id)
        .all<MilestoneRow>(),
      db
        .prepare(
          'SELECT id, note, created_at, screenshot_name, screenshot_size FROM project_updates WHERE project_id = ? ORDER BY created_at DESC, id DESC',
        )
        .bind(id)
        .all<ProjectUpdateRow>(),
      db
        .prepare(
          'SELECT id, filename, mime, size, note, created_at FROM deliverables WHERE project_id = ? ORDER BY created_at DESC, id DESC',
        )
        .bind(id)
        .all<DeliverableRow>(),
      db
        .prepare(
          `SELECT f.id, f.project_id, f.rating, f.comment, f.created_at, u.full_name AS customer_name
           FROM feedback f JOIN users u ON u.id = f.user_id
           WHERE f.project_id = ? ORDER BY f.created_at DESC, f.id DESC`,
        )
        .bind(id)
        .all<FeedbackRow>(),
      row.quotation_id
        ? loadQuotation(db, row.quotation_id)
        : Promise.resolve(null),
    ])

  return {
    ...toProjectSummary(row),
    description: row.description,
    milestones: milestones.results.map(toMilestone),
    updates: updates.results.map((item) => ({
      id: item.id,
      note: item.note,
      createdAt: item.created_at,
      screenshot: item.screenshot_name
        ? {
            name: item.screenshot_name,
            size: item.screenshot_size || 0,
            url: `/api/files/update/${item.id}`,
          }
        : null,
    })),
    deliverables: deliverables.results.map((item) => ({
      id: item.id,
      name: item.filename,
      mime: item.mime,
      size: item.size,
      note: item.note,
      createdAt: item.created_at,
      url: `/api/files/deliverable/${item.id}`,
    })),
    feedback: feedback.results.map((item) => ({
      id: item.id,
      projectId: item.project_id,
      rating: item.rating,
      comment: item.comment,
      createdAt: item.created_at,
      customerName: item.customer_name,
    })),
    quotation,
  }
}

import type {
  Message,
  Milestone,
  Priority,
  ProjectStatus,
  ProjectSummary,
  Quotation,
  QuotationStatus,
  RequirementStatus,
  RequirementSummary,
  Role,
  SessionUser,
} from '../shared/types'

export type UserRow = {
  id: string
  role: string
  full_name: string
  email: string
  phone: string
  password_hash?: string
  created_at?: number
  updated_at?: number
}

export const toSessionUser = (row: UserRow): SessionUser => ({
  id: row.id,
  role: (row.role === 'admin' ? 'admin' : 'customer') as Role,
  fullName: row.full_name,
  email: row.email,
  phone: row.phone,
})

export type RequirementRow = {
  id: string
  user_id: string
  title: string
  category: string
  description: string
  project_type: string
  target_audience: string
  required_features: string
  design_style: string
  budget_min: number | null
  budget_max: number | null
  expected_delivery: string
  reference_links: string
  additional_instructions: string
  status: string
  admin_note: string | null
  created_at: number
  updated_at: number
  customer_name?: string
  customer_email?: string
  project_id?: string | null
}

export const toRequirementSummary = (
  row: RequirementRow,
): RequirementSummary => ({
  id: row.id,
  title: row.title,
  category: row.category,
  status: row.status as RequirementStatus,
  budgetMin: row.budget_min,
  budgetMax: row.budget_max,
  expectedDelivery: row.expected_delivery,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  ...(row.customer_name !== undefined ? { customerName: row.customer_name } : {}),
  ...(row.customer_email !== undefined
    ? { customerEmail: row.customer_email }
    : {}),
  ...(row.project_id !== undefined ? { projectId: row.project_id } : {}),
})

export type QuotationRow = {
  id: string
  requirement_id: string
  user_id: string
  title: string
  scope: string
  cost: number
  timeline: string
  payment_terms: string
  notes: string
  status: string
  response_note: string
  created_at: number
  updated_at: number
  sent_at: number | null
  responded_at: number | null
  customer_name?: string
  customer_email?: string
  requirement_title?: string
  requirement_status?: string
  project_id?: string | null
}

export const toQuotation = (row: QuotationRow): Quotation => ({
  id: row.id,
  requirementId: row.requirement_id,
  userId: row.user_id,
  title: row.title,
  scope: row.scope,
  cost: row.cost,
  timeline: row.timeline,
  paymentTerms: row.payment_terms,
  notes: row.notes,
  status: row.status as QuotationStatus,
  responseNote: row.response_note || '',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  sentAt: row.sent_at,
  respondedAt: row.responded_at,
  ...(row.customer_name !== undefined ? { customerName: row.customer_name } : {}),
  ...(row.customer_email !== undefined
    ? { customerEmail: row.customer_email }
    : {}),
  ...(row.requirement_title !== undefined
    ? { requirementTitle: row.requirement_title }
    : {}),
  ...(row.requirement_status !== undefined
    ? { requirementStatus: row.requirement_status as RequirementStatus }
    : {}),
  ...(row.project_id !== undefined ? { projectId: row.project_id } : {}),
})

export type ProjectRow = {
  id: string
  requirement_id: string
  quotation_id: string | null
  user_id: string
  title: string
  category: string
  description: string
  status: string
  priority: string
  progress: number
  expected_completion: string | null
  created_at: number
  updated_at: number
  completed_at: number | null
  customer_name?: string
  customer_email?: string
}

export const toProjectSummary = (row: ProjectRow): ProjectSummary => ({
  id: row.id,
  userId: row.user_id,
  requirementId: row.requirement_id,
  quotationId: row.quotation_id,
  title: row.title,
  category: row.category,
  status: row.status as ProjectStatus,
  priority: (row.priority || 'medium') as Priority,
  progress: row.progress,
  expectedCompletion: row.expected_completion || '',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  completedAt: row.completed_at,
  ...(row.customer_name !== undefined ? { customerName: row.customer_name } : {}),
  ...(row.customer_email !== undefined
    ? { customerEmail: row.customer_email }
    : {}),
})

export type MilestoneRow = {
  id: string
  project_id: string
  title: string
  description: string
  due_date: string | null
  done: number
  created_at: number
  completed_at: number | null
}

export const toMilestone = (row: MilestoneRow): Milestone => ({
  id: row.id,
  title: row.title,
  description: row.description,
  dueDate: row.due_date || '',
  done: row.done === 1,
  createdAt: row.created_at,
  completedAt: row.completed_at,
})

export type MessageRow = {
  id: string
  user_id: string
  project_id: string | null
  sender_id: string
  sender_role: string
  body: string
  attachment_name: string | null
  attachment_mime: string | null
  attachment_size: number | null
  attachment_data?: string | null
  read_by_customer: number | null
  read_by_admin: number | null
  created_at: number
}

export const toMessage = (row: MessageRow, viewer: Role): Message => ({
  id: row.id,
  body: row.body,
  senderRole: (row.sender_role === 'admin' ? 'admin' : 'customer') as Role,
  createdAt: row.created_at,
  read:
    viewer === 'customer'
      ? row.read_by_customer !== null
      : row.read_by_admin !== null,
  attachment: row.attachment_name
    ? {
        id: row.id,
        name: row.attachment_name,
        mime: row.attachment_mime || 'application/octet-stream',
        size: row.attachment_size || 0,
        url: `/api/files/message/${row.id}`,
      }
    : null,
})

export type NotificationRow = {
  id: string
  type: string
  title: string
  body: string
  link: string
  read_at: number | null
  created_at: number
}

export const toNotification = (row: NotificationRow) => ({
  id: row.id,
  type: row.type,
  title: row.title,
  body: row.body,
  link: row.link,
  read: row.read_at !== null,
  createdAt: row.created_at,
})

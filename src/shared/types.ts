export const BRAND_NAME = 'Helping Hands'
export const BRAND_TAGLINE = 'Your Vision. Our Code. Your Success.'
export const DEFAULT_ADMIN_EMAIL = 'admin@helpinghands.in'
export const DEFAULT_ADMIN_PASSWORD = 'Admin@12345'

export type Role = 'customer' | 'admin'

export type SessionUser = {
  id: string
  role: Role
  fullName: string
  email: string
  phone: string
}

export type SessionInfo = {
  user: SessionUser | null
  database: boolean
  local: boolean
  emailConfigured: boolean
  defaultAdmin: boolean
}

export const SERVICE_CATEGORIES = [
  'Website Development',
  'Android App Development',
  'Custom APK Development',
  'UI/UX Design',
  'Business Software Solutions',
  'Custom Digital Projects',
] as const
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number]

export const BUDGET_RANGES = [
  { label: 'Under ₹25,000', min: 0, max: 25000 },
  { label: '₹25,000 – ₹50,000', min: 25000, max: 50000 },
  { label: '₹50,000 – ₹1,00,000', min: 50000, max: 100000 },
  { label: '₹1,00,000 – ₹2,50,000', min: 100000, max: 250000 },
  { label: '₹2,50,000 – ₹5,00,000', min: 250000, max: 500000 },
  { label: 'Above ₹5,00,000', min: 500000, max: null },
] as const

export const DESIGN_STYLES = [
  'Modern & Minimal',
  'Dark & Futuristic',
  'Corporate & Professional',
  'Elegant & Premium',
  'Playful & Colorful',
  'Not sure yet',
] as const

export const REQUIREMENT_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'clarification_requested',
  'quotation_sent',
  'approved',
  'rejected',
  'converted',
] as const
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number]
export const REQUIREMENT_STATUS_LABELS: Record<RequirementStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under Review',
  clarification_requested: 'Clarification Needed',
  quotation_sent: 'Quotation Sent',
  approved: 'Approved',
  rejected: 'Rejected',
  converted: 'Project Created',
}

export const QUOTATION_STATUSES = [
  'draft',
  'sent',
  'accepted',
  'rejected',
  'modification_requested',
] as const
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number]
export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  draft: 'Draft',
  sent: 'Awaiting Response',
  accepted: 'Accepted',
  rejected: 'Rejected',
  modification_requested: 'Changes Requested',
}

export const PROJECT_STATUSES = [
  { value: 'requirement_submitted', label: 'Requirement Submitted' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'quotation_sent', label: 'Quotation Sent' },
  { value: 'awaiting_approval', label: 'Awaiting Approval' },
  { value: 'approved', label: 'Approved' },
  { value: 'development_started', label: 'Development Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'testing', label: 'Testing' },
  { value: 'ready_for_delivery', label: 'Ready for Delivery' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]['value']
export const PROJECT_STATUS_LABELS = Object.fromEntries(
  PROJECT_STATUSES.map((status) => [status.value, status.label]),
) as Record<ProjectStatus, string>

export const PROJECT_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const
export type Priority = (typeof PROJECT_PRIORITIES)[number]
export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}

export type AttachmentMeta = {
  id: string
  name: string
  mime: string
  size: number
  url: string
}

export type RequirementSummary = {
  id: string
  title: string
  category: string
  status: RequirementStatus
  budgetMin: number | null
  budgetMax: number | null
  expectedDelivery: string
  createdAt: number
  updatedAt: number
  customerName?: string
  customerEmail?: string
  projectId?: string | null
}

export type Quotation = {
  id: string
  requirementId: string
  userId: string
  title: string
  scope: string
  cost: number
  timeline: string
  paymentTerms: string
  notes: string
  status: QuotationStatus
  responseNote: string
  createdAt: number
  updatedAt: number
  sentAt: number | null
  respondedAt: number | null
  customerName?: string
  customerEmail?: string
  requirementTitle?: string
  requirementStatus?: RequirementStatus
  projectId?: string | null
}

export type RequirementDetail = RequirementSummary & {
  userId: string
  description: string
  projectType: string
  targetAudience: string
  requiredFeatures: string
  designStyle: string
  referenceLinks: string
  additionalInstructions: string
  adminNote: string
  attachments: AttachmentMeta[]
  quotations: Quotation[]
  project: ProjectSummary | null
  customer?: {
    id: string
    fullName: string
    email: string
    phone: string
    createdAt: number
  } | null
}

export type ProjectSummary = {
  id: string
  userId: string
  requirementId: string
  quotationId: string | null
  title: string
  category: string
  status: ProjectStatus
  priority: Priority
  progress: number
  expectedCompletion: string
  createdAt: number
  updatedAt: number
  completedAt: number | null
  customerName?: string
  customerEmail?: string
}

export type Milestone = {
  id: string
  title: string
  description: string
  dueDate: string
  done: boolean
  createdAt: number
  completedAt: number | null
}

export type ProjectUpdateItem = {
  id: string
  note: string
  createdAt: number
  screenshot: { name: string; size: number; url: string } | null
}

export type Deliverable = {
  id: string
  name: string
  mime: string
  size: number
  note: string
  createdAt: number
  url: string
}

export type Feedback = {
  id: string
  projectId: string
  rating: number
  comment: string
  createdAt: number
  customerName?: string
}

export type ProjectDetail = ProjectSummary & {
  description: string
  milestones: Milestone[]
  updates: ProjectUpdateItem[]
  deliverables: Deliverable[]
  feedback: Feedback[]
  quotation: Quotation | null
}

export type NotificationItem = {
  id: string
  type: string
  title: string
  body: string
  link: string
  read: boolean
  createdAt: number
}

export type Message = {
  id: string
  body: string
  senderRole: Role
  createdAt: number
  read: boolean
  attachment: AttachmentMeta | null
}

export type Thread = {
  key: string
  projectId: string | null
  customerId?: string
  customerName?: string
  customerEmail?: string
  projectTitle: string
  lastMessage: string
  lastAt: number | null
  unread: number
}

export type CustomerSummary = {
  id: string
  fullName: string
  email: string
  phone: string
  company: string
  city: string
  createdAt: number
  requirementCount: number
  projectCount: number
  totalValue: number
}

export type CustomerProfile = {
  company: string
  city: string
  country: string
  bio: string
}

export type CustomerDetail = {
  customer: CustomerSummary & { country: string; bio: string }
  requirements: RequirementSummary[]
  projects: ProjectSummary[]
  quotations: Quotation[]
}

export type SearchResults = {
  requirements: RequirementSummary[]
  projects: ProjectSummary[]
  quotations?: Quotation[]
  customers?: CustomerSummary[]
}

export type OverviewCounts = {
  totalRequests: number
  pendingRequests: number
  activeProjects: number
  completedProjects: number
}

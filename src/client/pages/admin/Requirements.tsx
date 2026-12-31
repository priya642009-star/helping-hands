import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  formatBudget,
  formatBytes,
  formatDate,
  formatDateTime,
  formatINR,
} from '../../../shared/format'
import {
  REQUIREMENT_STATUS_LABELS,
  SERVICE_CATEGORIES,
  type Quotation,
  type RequirementDetail,
  type RequirementSummary,
} from '../../../shared/types'
import { api, errorMessage, refreshBadges } from '../../api'
import { Icon } from '../../components/icons'
import { QuotationDetails } from '../../components/QuotationCard'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Notice,
  PageHeader,
  Pagination,
  QuotationBadge,
  RequirementBadge,
  Select,
  Textarea,
  useToast,
} from '../../components/ui'
import { Link, navigate } from '../../router'

const PAGE_SIZE = 8

const STATUS_FILTERS = [
  'submitted',
  'under_review',
  'clarification_requested',
  'quotation_sent',
  'approved',
  'rejected',
  'converted',
] as const

const SORTS: { value: string; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'budget_high', label: 'Budget: high to low' },
  { value: 'budget_low', label: 'Budget: low to high' },
  { value: 'title', label: 'Title A–Z' },
]

export function AdminRequirementsPage() {
  const [items, setItems] = useState<RequirementSummary[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('newest')
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(query.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [query])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (debounced) params.set('q', debounced)
      if (status) params.set('status', status)
      if (category) params.set('category', category)
      params.set('sort', sort)
      params.set('page', String(page))
      params.set('pageSize', String(PAGE_SIZE))
      const data = await api<{
        items: RequirementSummary[]
        total: number
        page: number
        pageSize: number
      }>(`/api/admin/requirements?${params.toString()}`)
      setItems(data.items)
      setTotal(data.total)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [debounced, status, category, sort, page])

  useEffect(() => {
    void load()
  }, [load])

  const hasFilters = Boolean(debounced || status || category || sort !== 'newest')

  function clearFilters() {
    setQuery('')
    setStatus('')
    setCategory('')
    setSort('newest')
    setPage(1)
  }

  return (
    <>
      <PageHeader
        title="Requirements"
        subtitle="Review customer requirements, accept or reject them and send quotations."
      />
      <div className="toolbar">
        <Input
          className="search-input"
          type="search"
          placeholder="Search by ID, title, customer name or email…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search requirements"
        />
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value)
            setPage(1)
          }}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {STATUS_FILTERS.map((item) => (
            <option key={item} value={item}>
              {REQUIREMENT_STATUS_LABELS[item]}
            </option>
          ))}
        </Select>
        <Select
          value={category}
          onChange={(event) => {
            setCategory(event.target.value)
            setPage(1)
          }}
          aria-label="Filter by category"
        >
          <option value="">All categories</option>
          {SERVICE_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
        <Select
          value={sort}
          onChange={(event) => {
            setSort(event.target.value)
            setPage(1)
          }}
          aria-label="Sort requirements"
        >
          {SORTS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </Select>
        <span className="toolbar-count">
          {total} requirement{total === 1 ? '' : 's'}
        </span>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      {loading ? (
        <LoadingBlock text="Loading requirements…" />
      ) : items.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="clipboard"
            title="No requirements found"
            text={
              hasFilters
                ? 'No requirements match these filters. Try clearing them.'
                : 'Customer requirements will appear here as soon as they are submitted.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Requirement ID</th>
                  <th>Customer</th>
                  <th>Project Title</th>
                  <th>Category</th>
                  <th>Budget</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((requirement) => (
                  <tr key={requirement.id}>
                    <td>
                      <span className="code-chip">{requirement.id}</span>
                    </td>
                    <td>
                      <div>{requirement.customerName}</div>
                      <div className="cell-sub">{requirement.customerEmail}</div>
                    </td>
                    <td>
                      <div className="table-title">{requirement.title}</div>
                    </td>
                    <td>{requirement.category}</td>
                    <td className="nowrap">
                      {formatBudget(requirement.budgetMin, requirement.budgetMax)}
                    </td>
                    <td className="nowrap">{formatDate(requirement.createdAt)}</td>
                    <td>
                      <RequirementBadge status={requirement.status} />
                    </td>
                    <td>
                      <Link
                        to={`/admin/requirements/${requirement.id}`}
                        className="btn btn-secondary btn-sm"
                      >
                        View <Icon name="arrowRight" size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
        </>
      )}
    </>
  )
}

function QuotationFormModal({
  open,
  requirement,
  existing,
  onClose,
  onSaved,
}: {
  open: boolean
  requirement: RequirementDetail
  existing: Quotation | null
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const [form, setForm] = useState({
    title: '',
    scope: '',
    cost: '',
    timeline: '',
    paymentTerms: '',
    notes: '',
  })
  const [busy, setBusy] = useState<'save' | 'send' | null>(null)

  useEffect(() => {
    if (!open) return
    if (existing) {
      setForm({
        title: existing.title,
        scope: existing.scope,
        cost: String(existing.cost),
        timeline: existing.timeline,
        paymentTerms: existing.paymentTerms,
        notes: existing.notes,
      })
    } else {
      const featureText = requirement.requiredFeatures
        ? `\n\nKey features:\n${requirement.requiredFeatures}`
        : ''
      const description =
        requirement.description || `As discussed for ${requirement.title}.`
      setForm({
        title: requirement.title,
        scope: `${description}${featureText}`.slice(0, 4000),
        cost: '',
        timeline: '',
        paymentTerms: '50% advance to start, 50% on delivery',
        notes: requirement.designStyle
          ? `Preferred design style: ${requirement.designStyle}`
          : '',
      })
    }
  }, [open, existing, requirement])

  function update(key: keyof typeof form, value: string) {
    setForm((previous) => ({ ...previous, [key]: value }))
  }

  async function submit(send: boolean) {
    if (busy) return
    if (form.title.trim().length < 3) {
      toast('error', 'Enter a project title (at least 3 characters).')
      return
    }
    if (form.scope.trim().length < 10) {
      toast('error', 'Describe the scope of work (at least 10 characters).')
      return
    }
    const cost = Number(form.cost)
    if (!Number.isInteger(cost) || cost < 100) {
      toast('error', 'Enter a development cost in INR (a whole number, at least 100).')
      return
    }
    if (form.timeline.trim().length < 2) {
      toast('error', 'Enter an estimated delivery timeline.')
      return
    }
    if (form.paymentTerms.trim().length < 2) {
      toast('error', 'Enter payment terms.')
      return
    }
    setBusy(send ? 'send' : 'save')
    try {
      const body = {
        title: form.title,
        scope: form.scope,
        cost,
        timeline: form.timeline,
        paymentTerms: form.paymentTerms,
        notes: form.notes,
        send,
        ...(existing ? {} : { requirementId: requirement.id }),
      }
      const data = await api<{ quotation: Quotation }>(
        existing ? `/api/admin/quotations/${existing.id}` : '/api/admin/quotations',
        { method: existing ? 'PATCH' : 'POST', body },
      )
      toast(
        'success',
        send
          ? `Quotation ${data.quotation.id} sent to ${requirement.customer?.fullName || 'the customer'}.`
          : `Quotation ${data.quotation.id} saved as draft.`,
      )
      refreshBadges()
      onSaved()
      onClose()
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onClose()
      }}
      title={existing ? `Edit quotation ${existing.id}` : 'Create quotation'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy !== null}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            loading={busy === 'save'}
            disabled={busy !== null}
            onClick={() => void submit(false)}
          >
            {existing ? 'Save changes' : 'Save as draft'}
          </Button>
          <Button
            loading={busy === 'send'}
            disabled={busy !== null}
            onClick={() => void submit(true)}
          >
            <Icon name="send" size={15} />{' '}
            {existing ? 'Save & notify customer' : 'Send to customer'}
          </Button>
        </>
      }
    >
      <p className="dialog-text">
        For {requirement.customer?.fullName || 'the customer'} · {requirement.id} ·{' '}
        {requirement.title}. Sending a quotation marks the requirement as “Quotation
        Sent” and notifies the customer.
      </p>
      <div className="form-grid">
        <Field label="Project title" required className="span-2">
          <Input
            value={form.title}
            onChange={(event) => update('title', event.target.value)}
            maxLength={160}
          />
        </Field>
        <Field
          label="Scope of work"
          required
          className="span-2"
          hint={`${form.scope.length}/5000 characters`}
        >
          <Textarea
            value={form.scope}
            onChange={(event) => update('scope', event.target.value)}
            rows={5}
            maxLength={5000}
          />
        </Field>
        <Field label="Development cost (INR)" required>
          <Input
            type="number"
            min={100}
            step={1}
            value={form.cost}
            onChange={(event) => update('cost', event.target.value)}
            placeholder="e.g. 65000"
          />
        </Field>
        <Field label="Estimated delivery timeline" required>
          <Input
            value={form.timeline}
            onChange={(event) => update('timeline', event.target.value)}
            placeholder="e.g. 3 weeks"
            maxLength={200}
          />
        </Field>
        <Field label="Payment terms" required className="span-2">
          <Input
            value={form.paymentTerms}
            onChange={(event) => update('paymentTerms', event.target.value)}
            maxLength={1000}
          />
        </Field>
        <Field label="Additional notes" className="span-2">
          <Textarea
            value={form.notes}
            onChange={(event) => update('notes', event.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="Optional notes for the customer."
          />
        </Field>
      </div>
    </Modal>
  )
}

export function AdminRequirementDetailPage({ id }: { id: string }) {
  const { toast } = useToast()
  const [requirement, setRequirement] = useState<RequirementDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [noteModal, setNoteModal] = useState<'clarify' | 'reject' | null>(null)
  const [note, setNote] = useState('')
  const [quoteModal, setQuoteModal] = useState<{
    open: boolean
    existing: Quotation | null
  }>({ open: false, existing: null })
  const [convertTarget, setConvertTarget] = useState<Quotation | null>(null)

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      try {
        const data = await api<{ requirement: RequirementDetail }>(
          `/api/admin/requirements/${encodeURIComponent(id)}`,
        )
        setRequirement(data.requirement)
        setError('')
      } catch (err) {
        setError(errorMessage(err))
      } finally {
        setLoading(false)
      }
    },
    [id],
  )

  useEffect(() => {
    void load()
  }, [load])

  async function runAction(
    action: 'accept' | 'reject' | 'request_clarification' | 'under_review',
    actionNote = '',
  ) {
    if (busy) return
    setBusy(true)
    try {
      const data = await api<{ requirement: RequirementDetail }>(
        `/api/admin/requirements/${encodeURIComponent(id)}/action`,
        { method: 'POST', body: { action, note: actionNote } },
      )
      setRequirement(data.requirement)
      setNoteModal(null)
      setNote('')
      const messages: Record<string, string> = {
        accept: 'Requirement accepted and customer notified.',
        reject: 'Requirement rejected and customer notified.',
        request_clarification: 'Clarification request sent to the customer.',
        under_review: 'Requirement moved back to review.',
      }
      toast('success', messages[action] || 'Requirement updated.')
      refreshBadges()
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function convertToProject() {
    if (!convertTarget || busy) return
    setBusy(true)
    try {
      const data = await api<{ project: { id: string } }>('/api/admin/projects', {
        method: 'POST',
        body: { quotationId: convertTarget.id },
      })
      toast('success', `Project ${data.project.id} created. The customer was notified.`)
      refreshBadges()
      setConvertTarget(null)
      navigate(`/admin/projects/${data.project.id}`)
    } catch (err) {
      toast('error', errorMessage(err))
      setConvertTarget(null)
      setBusy(false)
    }
  }

  const back = (
    <Link to="/admin/requirements" className="back-link">
      <Icon name="arrowLeft" size={15} /> Back to requirements
    </Link>
  )

  if (loading) return <LoadingBlock text="Loading requirement…" />
  if (error || !requirement) {
    return (
      <>
        {back}
        <Notice tone="error">{error || 'Requirement not found.'}</Notice>
      </>
    )
  }

  const acceptedQuote = requirement.quotations.find(
    (quote) => quote.status === 'accepted' && !quote.projectId,
  )
  const closed = requirement.status === 'converted'
  const canQuote =
    requirement.status !== 'converted' && requirement.status !== 'rejected'
  const canReview = ['submitted', 'under_review', 'clarification_requested'].includes(
    requirement.status,
  )

  return (
    <>
      {back}
      <section className="panel detail-head">
        <div className="detail-head-main">
          <div className="quote-heading">
            <span className="code-chip">{requirement.id}</span>
            <RequirementBadge status={requirement.status} />
            <span className="list-sub">
              Submitted {formatDateTime(requirement.createdAt)}
            </span>
          </div>
          <h1 className="detail-title">{requirement.title}</h1>
          <p className="list-sub">
            {requirement.category} · {requirement.projectType === 'business' ? 'Business project' : 'Personal project'}
          </p>
        </div>
        {requirement.project && (
          <div className="page-actions">
            <Link
              to={`/admin/projects/${requirement.project.id}`}
              className="btn btn-primary"
            >
              <Icon name="folder" size={15} /> Open project
            </Link>
          </div>
        )}
      </section>

      {requirement.status === 'clarification_requested' && (
        <Notice tone="warn">
          <strong>Waiting for the customer.</strong>
          {requirement.adminNote && <div>Requested: {requirement.adminNote}</div>}
        </Notice>
      )}
      {requirement.status === 'rejected' && (
        <Notice tone="error">
          <strong>This requirement was rejected.</strong>
          {requirement.adminNote && <div>Reason: {requirement.adminNote}</div>}
          <div>Accept it again to reopen the requirement for review.</div>
        </Notice>
      )}
      {requirement.status === 'approved' && acceptedQuote && (
        <Notice tone="success">
          The customer accepted quotation {acceptedQuote.id} (
          {formatINR(acceptedQuote.cost)}). Convert it into a project to start
          development tracking.
        </Notice>
      )}

      <div className="detail-grid">
        <div className="stack">
          <section className="panel">
            <h2 className="panel-title">Requirement details</h2>
            <div className="meta-grid">
              <Meta label="Service category" value={requirement.category} />
              <Meta
                label="Project type"
                value={
                  requirement.projectType === 'business'
                    ? 'Business project'
                    : 'Personal project'
                }
              />
              <Meta
                label="Budget range"
                value={formatBudget(requirement.budgetMin, requirement.budgetMax)}
              />
              <Meta
                label="Expected delivery"
                value={
                  requirement.expectedDelivery
                    ? formatDate(requirement.expectedDelivery)
                    : '—'
                }
              />
              <Meta
                label="Target audience"
                value={requirement.targetAudience || '—'}
              />
              <Meta label="Design style" value={requirement.designStyle || '—'} />
            </div>
            <div className="detail-section">
              <div className="meta-label">Project description</div>
              <div className="prose">{requirement.description || '—'}</div>
            </div>
            <div className="detail-section">
              <div className="meta-label">Required features</div>
              <div className="prose">{requirement.requiredFeatures || '—'}</div>
            </div>
            {requirement.referenceLinks && (
              <div className="detail-section">
                <div className="meta-label">Reference links</div>
                <div className="prose">{requirement.referenceLinks}</div>
              </div>
            )}
            {requirement.additionalInstructions && (
              <div className="detail-section">
                <div className="meta-label">Additional instructions</div>
                <div className="prose">{requirement.additionalInstructions}</div>
              </div>
            )}
          </section>

          {requirement.attachments.length > 0 && (
            <section className="panel">
              <h2 className="panel-title">Attachments</h2>
              <div className="file-list">
                {requirement.attachments.map((file) => (
                  <a
                    key={file.id}
                    className="file-row"
                    href={file.url}
                    download={file.name}
                  >
                    <span className="file-row-icon">
                      <Icon name="file" size={18} />
                    </span>
                    <span className="file-row-main">
                      <strong>{file.name}</strong>
                      <small>
                        {file.mime} · {formatBytes(file.size)}
                      </small>
                    </span>
                    <Icon name="download" size={17} />
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Quotations</h2>
              {canQuote && (
                <Button
                  size="sm"
                  onClick={() => setQuoteModal({ open: true, existing: null })}
                >
                  <Icon name="plus" size={15} /> New quotation
                </Button>
              )}
            </div>
            {requirement.quotations.length === 0 ? (
              <EmptyState
                icon="wallet"
                title="No quotations yet"
                text="Create a quotation with scope, cost, timeline and payment terms."
                action={
                  canQuote ? (
                    <Button
                      onClick={() => setQuoteModal({ open: true, existing: null })}
                    >
                      Create quotation
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="stack">
                {requirement.quotations.map((quote) => (
                  <article className="quote-card" key={quote.id}>
                    <div className="quote-top">
                      <div>
                        <div className="quote-heading">
                          <span className="code-chip">{quote.id}</span>
                          <QuotationBadge status={quote.status} />
                        </div>
                        <h4 className="quote-title">{quote.title}</h4>
                        <div className="list-sub">
                          Created {formatDate(quote.createdAt)} · Sent{' '}
                          {quote.sentAt ? formatDateTime(quote.sentAt) : 'not sent'}
                          {quote.respondedAt
                            ? ` · Customer responded ${formatDateTime(quote.respondedAt)}`
                            : ''}
                        </div>
                      </div>
                      <div className="quote-actions">
                        <a
                          className="btn btn-secondary btn-sm"
                          href={`/api/admin/quotations/${quote.id}/pdf`}
                          download={`${quote.id}.pdf`}
                        >
                          <Icon name="download" size={15} /> PDF
                        </a>
                        {quote.status !== 'accepted' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setQuoteModal({ open: true, existing: quote })
                            }
                          >
                            <Icon name="edit" size={15} /> Edit / send
                          </Button>
                        )}
                        {quote.status === 'accepted' && !quote.projectId && !closed && (
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() => setConvertTarget(quote)}
                          >
                            <Icon name="folder" size={15} /> Convert to project
                          </Button>
                        )}
                        {quote.projectId && (
                          <Link
                            to={`/admin/projects/${quote.projectId}`}
                            className="btn btn-secondary btn-sm"
                          >
                            View project
                          </Link>
                        )}
                      </div>
                    </div>
                    <QuotationDetails quote={quote} />
                    {quote.status === 'modification_requested' && (
                      <Notice tone="warn">
                        The customer asked for changes. Edit the quotation and send it
                        again.
                      </Notice>
                    )}
                    {quote.status === 'accepted' && quote.responseNote && (
                      <div className="list-sub">Customer note: {quote.responseNote}</div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="stack">
          <section className="panel">
            <h2 className="panel-title">Admin actions</h2>
            <div className="action-stack">
              {canReview && (
                <Button block loading={busy} onClick={() => void runAction('accept')}>
                  <Icon name="checkCircle" size={16} /> Accept request
                </Button>
              )}
              {canQuote && (
                <Button
                  variant="secondary"
                  block
                  onClick={() => setQuoteModal({ open: true, existing: null })}
                >
                  <Icon name="wallet" size={16} />{' '}
                  {requirement.quotations.length > 0
                    ? 'Send another quotation'
                    : 'Send quotation'}
                </Button>
              )}
              {acceptedQuote && !closed && (
                <Button
                  variant="success"
                  block
                  onClick={() => setConvertTarget(acceptedQuote)}
                >
                  <Icon name="folder" size={16} /> Convert to project
                </Button>
              )}
              {!closed && (
                <>
                  <Button
                    variant="secondary"
                    block
                    onClick={() => {
                      setNote('')
                      setNoteModal('clarify')
                    }}
                  >
                    <Icon name="info" size={16} /> Request clarification
                  </Button>
                  <Button
                    variant="ghost"
                    block
                    className="btn-danger-text"
                    onClick={() => {
                      setNote('')
                      setNoteModal('reject')
                    }}
                  >
                    <Icon name="close" size={16} /> Reject request
                  </Button>
                </>
              )}
              {closed && (
                <Notice tone="success">
                  This requirement is now a project. Manage delivery from the project
                  workspace.
                </Notice>
              )}
            </div>
          </section>

          {requirement.customer && (
            <section className="panel">
              <h2 className="panel-title">Customer</h2>
              <div className="customer-mini">
                <strong>{requirement.customer.fullName}</strong>
                <a href={`mailto:${requirement.customer.email}`} className="inline-link">
                  {requirement.customer.email}
                </a>
                <span>{requirement.customer.phone || 'No phone number'}</span>
                <span className="list-sub">
                  Customer since {formatDate(requirement.customer.createdAt)}
                </span>
              </div>
              <div className="action-stack">
                <Link
                  to={`/admin/customers/${requirement.customer.id}`}
                  className="btn btn-secondary btn-block"
                >
                  <Icon name="user" size={16} /> View customer profile
                </Link>
                <Link
                  to={`/admin/messages?customer=${encodeURIComponent(requirement.customer.id)}`}
                  className="btn btn-secondary btn-block"
                >
                  <Icon name="message" size={16} /> Message customer
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>

      <Modal
        open={noteModal !== null}
        onClose={() => {
          if (!busy) setNoteModal(null)
        }}
        title={noteModal === 'clarify' ? 'Request clarification' : 'Reject requirement'}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setNoteModal(null)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              variant={noteModal === 'reject' ? 'danger' : 'primary'}
              loading={busy}
              onClick={() => {
                if (noteModal === 'clarify' && note.trim().length < 5) {
                  toast('error', 'Write what you need clarified (at least 5 characters).')
                  return
                }
                void runAction(
                  noteModal === 'clarify' ? 'request_clarification' : 'reject',
                  note.trim(),
                )
              }}
            >
              {noteModal === 'clarify' ? 'Send request' : 'Reject requirement'}
            </Button>
          </>
        }
      >
        <p className="dialog-text">
          {noteModal === 'clarify'
            ? 'The customer will receive a notification and can update and resubmit the requirement.'
            : 'The customer will be notified that this requirement was rejected. You can add an optional reason.'}
        </p>
        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={4}
          maxLength={500}
          placeholder={
            noteModal === 'clarify'
              ? 'For example: Please confirm the number of pages and share your logo.'
              : 'Optional reason for rejection'
          }
        />
      </Modal>

      <QuotationFormModal
        open={quoteModal.open}
        requirement={requirement}
        existing={quoteModal.existing}
        onClose={() => setQuoteModal({ open: false, existing: null })}
        onSaved={() => void load(true)}
      />

      <ConfirmDialog
        open={convertTarget !== null}
        title="Convert quotation into a project?"
        message={
          convertTarget
            ? `Project "${convertTarget.title}" will be created at ${formatINR(convertTarget.cost)}. The requirement is marked as converted and the customer can track progress.`
            : ''
        }
        confirmLabel="Create project"
        tone="success"
        busy={busy}
        onCancel={() => setConvertTarget(null)}
        onConfirm={() => void convertToProject()}
      />
    </>
  )
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="meta-label">{label}</div>
      <div className="meta-value">{value}</div>
    </div>
  )
}

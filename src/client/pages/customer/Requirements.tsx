import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  formatBudget,
  formatDate,
  formatBytes,
} from '../../../shared/format'
import {
  BUDGET_RANGES,
  DESIGN_STYLES,
  REQUIREMENT_STATUSES,
  REQUIREMENT_STATUS_LABELS,
  SERVICE_CATEGORIES,
  type RequirementDetail,
  type RequirementStatus,
  type RequirementSummary,
} from '../../../shared/types'
import {
  api,
  errorMessage,
  fileToUpload,
  refreshBadges,
} from '../../api'
import { Icon } from '../../components/icons'
import { QuotationCard } from '../../components/QuotationCard'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  FileDrop,
  Input,
  LoadingBlock,
  Notice,
  PageHeader,
  Pagination,
  RequirementBadge,
  Select,
  Textarea,
  useToast,
} from '../../components/ui'
import { Link, navigate, type Location } from '../../router'

const PAGE_SIZE = 6

export function CustomerRequirementsPage() {
  const { toast } = useToast()
  const [items, setItems] = useState<RequirementSummary[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<RequirementSummary | null>(null)
  const [busy, setBusy] = useState(false)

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
      params.set('page', String(page))
      params.set('pageSize', String(PAGE_SIZE))
      const data = await api<{
        items: RequirementSummary[]
        total: number
        page: number
        pageSize: number
      }>(`/api/app/requirements?${params.toString()}`)
      setItems(data.items)
      setTotal(data.total)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [debounced, status, page])

  useEffect(() => {
    void load()
  }, [load])

  async function removeDraft() {
    if (!deleteTarget) return
    setBusy(true)
    try {
      await api(`/api/app/requirements/${deleteTarget.id}`, { method: 'DELETE' })
      toast('success', `Draft ${deleteTarget.id} deleted.`)
      setDeleteTarget(null)
      if (items.length === 1 && page > 1) setPage(page - 1)
      else await load()
      refreshBadges()
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="My Requirements"
        subtitle="Every requirement you submitted, including drafts and quotations."
        actions={
          <Link to="/app/requirements/new" className="btn btn-primary">
            <Icon name="plus" size={16} /> New Requirement
          </Link>
        }
      />

      <div className="toolbar">
        <Input
          className="search-input"
          type="search"
          placeholder="Search by title, ID or category…"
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
          {REQUIREMENT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {REQUIREMENT_STATUS_LABELS[item]}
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
            title={
              debounced || status
                ? 'No requirements match your filters'
                : 'No requirements yet'
            }
            text={
              debounced || status
                ? 'Try a different search or status filter.'
                : 'Tell us what you want to build. It takes about two minutes.'
            }
            action={
              debounced || status ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery('')
                    setStatus('')
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Link to="/app/requirements/new" className="btn btn-primary">
                  <Icon name="plus" size={16} /> Submit your first requirement
                </Link>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="req-grid">
            {items.map((requirement) => (
              <article className="req-card" key={requirement.id}>
                <div className="req-card-top">
                  <span className="code-chip">{requirement.id}</span>
                  <RequirementBadge status={requirement.status} />
                </div>
                <h3 className="req-title">
                  <Link to={`/app/requirements/${requirement.id}`}>
                    {requirement.title}
                  </Link>
                </h3>
                <div className="req-meta">
                  <span>
                    <Icon name="folder" size={14} /> {requirement.category || 'Not selected'}
                  </span>
                  <span>
                    <Icon name="calendar" size={14} /> {formatDate(requirement.createdAt)}
                  </span>
                  <span>
                    <Icon name="wallet" size={14} />{' '}
                    {formatBudget(requirement.budgetMin, requirement.budgetMax)}
                  </span>
                </div>
                <div className="req-actions">
                  <Link
                    to={`/app/requirements/${requirement.id}`}
                    className="btn btn-secondary btn-sm"
                  >
                    View Details <Icon name="arrowRight" size={14} />
                  </Link>
                  {requirement.status === 'draft' && (
                    <Link
                      to={`/app/requirements/${requirement.id}/edit`}
                      className="btn btn-ghost btn-sm"
                    >
                      <Icon name="edit" size={14} /> Edit draft
                    </Link>
                  )}
                  {requirement.status === 'clarification_requested' && (
                    <Link
                      to={`/app/requirements/${requirement.id}/edit`}
                      className="btn btn-ghost btn-sm"
                    >
                      <Icon name="edit" size={14} /> Update
                    </Link>
                  )}
                  {requirement.status === 'draft' && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm btn-danger-text"
                      onClick={() => setDeleteTarget(requirement)}
                    >
                      <Icon name="trash" size={14} /> Delete
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onChange={setPage}
          />
        </>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this draft?"
        message={
          deleteTarget
            ? `Draft ${deleteTarget.id} "${deleteTarget.title}" and its attachments will be removed permanently.`
            : ''
        }
        confirmLabel="Delete draft"
        tone="danger"
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void removeDraft()}
      />
    </>
  )
}

export function CustomerRequirementDetailPage({ id }: { id: string }) {
  const { toast } = useToast()
  const [requirement, setRequirement] = useState<RequirementDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      try {
        const data = await api<{ requirement: RequirementDetail }>(
          `/api/app/requirements/${encodeURIComponent(id)}`,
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

  async function deleteDraft() {
    setBusy(true)
    try {
      await api(`/api/app/requirements/${encodeURIComponent(id)}`, { method: 'DELETE' })
      toast('success', 'Draft deleted.')
      refreshBadges()
      navigate('/app/requirements', { replace: true })
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingBlock text="Loading requirement…" />
  if (error || !requirement) {
    return (
      <>
        <BackLink />
        <Notice tone="error">{error || 'Requirement not found.'}</Notice>
      </>
    )
  }

  const editable =
    requirement.status === 'draft' || requirement.status === 'clarification_requested'

  return (
    <>
      <BackLink />
      <div className="panel detail-head">
        <div className="detail-head-main">
          <div className="quote-heading">
            <span className="code-chip">{requirement.id}</span>
            <RequirementBadge status={requirement.status} />
            <span className="list-sub">Submitted {formatDate(requirement.createdAt)}</span>
          </div>
          <h1 className="detail-title">{requirement.title}</h1>
          <p className="list-sub">{requirement.category || 'Category not selected'}</p>
        </div>
        <div className="page-actions">
          {editable && (
            <Link
              to={`/app/requirements/${requirement.id}/edit`}
              className="btn btn-primary"
            >
              <Icon name="edit" size={15} />
              {requirement.status === 'draft' ? 'Edit draft' : 'Edit & resubmit'}
            </Link>
          )}
          {requirement.status === 'draft' && (
            <Button
              variant="ghost"
              className="btn-danger-text"
              onClick={() => setConfirmDelete(true)}
            >
              <Icon name="trash" size={15} /> Delete
            </Button>
          )}
          {requirement.project && (
            <Link to={`/app/projects/${requirement.project.id}`} className="btn btn-secondary">
              <Icon name="folder" size={15} /> View project
            </Link>
          )}
        </div>
      </div>

      {requirement.status === 'clarification_requested' && (
        <Notice tone="warn">
          <strong>We need a little more information.</strong>
          {requirement.adminNote && <div>{requirement.adminNote}</div>}
          <div>
            Update your requirement and submit it again so we can continue the review.
          </div>
        </Notice>
      )}
      {requirement.status === 'rejected' && (
        <Notice tone="error">
          <strong>This requirement was not accepted.</strong>
          {requirement.adminNote && <div>Reason: {requirement.adminNote}</div>}
          <div>You can submit a new requirement or message our team for details.</div>
        </Notice>
      )}
      {requirement.status === 'approved' && !requirement.project && (
        <Notice tone="success">
          You accepted a quotation. Our team will convert it into an active project
          shortly.
        </Notice>
      )}

      <div className="stack">
        <section className="panel">
          <h2 className="panel-title">Requirement details</h2>
          <div className="meta-grid">
            <Meta label="Service category" value={requirement.category || '—'} />
            <Meta
              label="Project type"
              value={requirement.projectType === 'business' ? 'Business project' : 'Personal project'}
            />
            <Meta
              label="Budget range"
              value={formatBudget(requirement.budgetMin, requirement.budgetMax)}
            />
            <Meta
              label="Expected delivery"
              value={requirement.expectedDelivery ? formatDate(requirement.expectedDelivery) : '—'}
            />
            <Meta label="Target audience" value={requirement.targetAudience || '—'} />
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
            {requirement.quotations.length > 0 && (
              <span className="list-sub">
                {requirement.quotations.length} quotation
                {requirement.quotations.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
          {requirement.status === 'draft' ? (
            <EmptyState
              icon="wallet"
              title="Submit this draft to receive a quotation"
              text="Our team reviews every submitted requirement before sending a quotation."
            />
          ) : requirement.quotations.length === 0 ? (
            <EmptyState
              icon="wallet"
              title="No quotations yet"
              text="Our team is reviewing your requirement. Your quotation will appear here."
            />
          ) : (
            <div className="stack">
              {requirement.quotations.map((quote) => (
                <QuotationCard
                  key={quote.id}
                  quote={quote}
                  onChanged={() => {
                    void load(true)
                    refreshBadges()
                  }}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this draft?"
        message={`Draft ${requirement.id} and its attachments will be removed permanently.`}
        confirmLabel="Delete draft"
        tone="danger"
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void deleteDraft()}
      />
    </>
  )
}

function BackLink() {
  return (
    <Link to="/app/requirements" className="back-link">
      <Icon name="arrowLeft" size={15} /> Back to requirements
    </Link>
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

type RequirementFormState = {
  title: string
  category: string
  projectType: 'business' | 'personal'
  description: string
  targetAudience: string
  requiredFeatures: string
  designStyle: string
  budgetIndex: string
  expectedDelivery: string
  referenceLinks: string
  additionalInstructions: string
}

const emptyForm: RequirementFormState = {
  title: '',
  category: '',
  projectType: 'personal',
  description: '',
  targetAudience: '',
  requiredFeatures: '',
  designStyle: '',
  budgetIndex: '',
  expectedDelivery: '',
  referenceLinks: '',
  additionalInstructions: '',
}

export function CustomerRequirementFormPage({
  id,
  location,
}: {
  id: string | null
  location: Location
}) {
  const { toast } = useToast()
  const today = useMemo(() => new Date().toISOString().slice(0, 10), [])
  const [form, setForm] = useState<RequirementFormState>(() => {
    const category = location.query.get('category') || ''
    return {
      ...emptyForm,
      category: (SERVICE_CATEGORIES as readonly string[]).includes(category)
        ? category
        : '',
    }
  })
  const [files, setFiles] = useState<File[]>([])
  const [existing, setExisting] = useState<RequirementDetail['attachments']>([])
  const [loading, setLoading] = useState(Boolean(id))
  const [loadError, setLoadError] = useState('')
  const [busyAction, setBusyAction] = useState<'draft' | 'submit' | null>(null)

  useEffect(() => {
    if (!id) return
    let live = true
    api<{ requirement: RequirementDetail }>(
      `/api/app/requirements/${encodeURIComponent(id)}`,
    )
      .then((data) => {
        if (!live) return
        const req = data.requirement
        if (req.status !== 'draft' && req.status !== 'clarification_requested') {
          setLoadError('Only drafts or requirements awaiting clarification can be edited.')
          return
        }
        const budgetIndex = BUDGET_RANGES.findIndex(
          (range) => range.min === req.budgetMin && range.max === req.budgetMax,
        )
        setExisting(req.attachments)
        setForm({
          title: req.title === 'Untitled draft' ? '' : req.title,
          category: req.category,
          projectType: req.projectType === 'business' ? 'business' : 'personal',
          description: req.description,
          targetAudience: req.targetAudience,
          requiredFeatures: req.requiredFeatures,
          designStyle: req.designStyle,
          budgetIndex: budgetIndex >= 0 ? String(budgetIndex) : '',
          expectedDelivery: req.expectedDelivery,
          referenceLinks: req.referenceLinks,
          additionalInstructions: req.additionalInstructions,
        })
      })
      .catch((err) => {
        if (live) setLoadError(errorMessage(err))
      })
      .finally(() => {
        if (live) setLoading(false)
      })
    return () => {
      live = false
    }
  }, [id])

  function update<K extends keyof RequirementFormState>(
    key: K,
    value: RequirementFormState[K],
  ) {
    setForm((previous) => ({ ...previous, [key]: value }))
  }

  function validate(): string {
    if (form.title.trim().length < 3) return 'Enter a project title (at least 3 characters).'
    if (!form.category) return 'Choose a service category.'
    if (form.description.trim().length < 20) {
      return 'Describe your project in at least 20 characters.'
    }
    if (form.budgetIndex === '') return 'Choose a budget range.'
    if (!form.expectedDelivery) return 'Choose an expected delivery date.'
    if (form.expectedDelivery < today) {
      return 'The expected delivery date cannot be in the past.'
    }
    if (existing.length + files.length > 4) return 'You can attach up to 4 files.'
    return ''
  }

  async function save(draft: boolean) {
    if (busyAction) return
    if (!draft) {
      const problem = validate()
      if (problem) {
        toast('error', problem)
        return
      }
    }
    setBusyAction(draft ? 'draft' : 'submit')
    try {
      const uploads = await Promise.all(files.map((file) => fileToUpload(file)))
      const payload = {
        title: form.title,
        category: form.category,
        projectType: form.projectType,
        description: form.description,
        targetAudience: form.targetAudience,
        requiredFeatures: form.requiredFeatures,
        designStyle: form.designStyle,
        budgetIndex: form.budgetIndex === '' ? undefined : Number(form.budgetIndex),
        expectedDelivery: form.expectedDelivery,
        referenceLinks: form.referenceLinks,
        additionalInstructions: form.additionalInstructions,
        attachments: uploads,
        keepAttachmentIds: existing.map((file) => file.id),
        draft,
      }
      const data = await api<{ requirement: RequirementDetail }>(
        id ? `/api/app/requirements/${encodeURIComponent(id)}` : '/api/app/requirements',
        { method: id ? 'PUT' : 'POST', body: payload },
      )
      refreshBadges()
      if (draft) {
        toast('success', `Draft saved (${data.requirement.id}). You can finish it later.`)
      } else {
        toast('success', `Requirement submitted. Your reference ID is ${data.requirement.id}.`)
      }
      navigate(`/app/requirements/${data.requirement.id}`, { replace: true })
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusyAction(null)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void save(false)
  }

  if (loading) return <LoadingBlock text="Loading requirement…" />
  if (loadError) {
    return (
      <>
        <BackLink />
        <Notice tone="error">{loadError}</Notice>
      </>
    )
  }

  return (
    <>
      <Link
        to={id ? `/app/requirements/${id}` : '/app/requirements'}
        className="back-link"
      >
        <Icon name="arrowLeft" size={15} />{' '}
        {id ? 'Back to requirement' : 'Back to requirements'}
      </Link>
      <PageHeader
        title={id ? 'Edit requirement' : 'New requirement'}
        subtitle={
          id
            ? 'Update your details and submit again, or keep it as a draft.'
            : 'Share what you need. The more detail you give, the faster we can send an accurate quotation.'
        }
      />

      <form className="stack" onSubmit={submit} noValidate>
        <section className="panel">
          <h2 className="panel-title">Project basics</h2>
          <div className="form-grid">
            <Field
              label="Project title"
              required
              className="span-2"
              hint="For example: “Gym membership website with online signup”."
            >
              <Input
                value={form.title}
                onChange={(event) => update('title', event.target.value)}
                placeholder="Give your project a clear title"
                maxLength={120}
              />
            </Field>
            <Field label="Service category" required>
              <Select
                value={form.category}
                onChange={(event) => update('category', event.target.value)}
              >
                <option value="">Select a service</option>
                {SERVICE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Project type" required>
              <Select
                value={form.projectType}
                onChange={(event) =>
                  update('projectType', event.target.value as 'business' | 'personal')
                }
              >
                <option value="personal">Personal project</option>
                <option value="business">Business project</option>
              </Select>
            </Field>
            <Field
              label="Project description"
              required
              className="span-2"
              hint={`${form.description.length}/5000 characters · at least 20 characters`}
            >
              <Textarea
                value={form.description}
                onChange={(event) => update('description', event.target.value)}
                placeholder="What are you building? What problem should it solve? What should it do?"
                rows={5}
                maxLength={5000}
              />
            </Field>
          </div>
        </section>

        <section className="panel">
          <h2 className="panel-title">Project details</h2>
          <div className="form-grid">
            <Field label="Target audience" hint="Who will use this product?">
              <Input
                value={form.targetAudience}
                onChange={(event) => update('targetAudience', event.target.value)}
                placeholder="For example: Local customers aged 18–45"
                maxLength={300}
              />
            </Field>
            <Field label="Preferred design style">
              <Select
                value={form.designStyle}
                onChange={(event) => update('designStyle', event.target.value)}
              >
                <option value="">No preference</option>
                {DESIGN_STYLES.map((style) => (
                  <option key={style} value={style}>
                    {style}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Required features"
              className="span-2"
              hint="List the main features you need, one per line if you like."
            >
              <Textarea
                value={form.requiredFeatures}
                onChange={(event) => update('requiredFeatures', event.target.value)}
                placeholder="For example: class timetable, trainer profiles, online signup, payment page, admin panel…"
                rows={4}
                maxLength={2000}
              />
            </Field>
            <Field label="Budget range in INR" required>
              <Select
                value={form.budgetIndex}
                onChange={(event) => update('budgetIndex', event.target.value)}
              >
                <option value="">Select a budget range</option>
                {BUDGET_RANGES.map((range, index) => (
                  <option key={range.label} value={String(index)}>
                    {range.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Expected delivery date" required>
              <Input
                type="date"
                min={today}
                value={form.expectedDelivery}
                onChange={(event) => update('expectedDelivery', event.target.value)}
              />
            </Field>
            <Field
              label="Reference website or app links"
              className="span-2"
              hint="Optional. Share links to products you like."
            >
              <Textarea
                value={form.referenceLinks}
                onChange={(event) => update('referenceLinks', event.target.value)}
                placeholder="https://example.com — I like the layout of this site"
                rows={2}
                maxLength={1000}
              />
            </Field>
            <Field label="Additional instructions" className="span-2">
              <Textarea
                value={form.additionalInstructions}
                onChange={(event) => update('additionalInstructions', event.target.value)}
                placeholder="Anything else we should know? Brand colours, deadlines, existing systems…"
                rows={3}
                maxLength={2000}
              />
            </Field>
          </div>
        </section>

        <section className="panel">
          <h2 className="panel-title">File attachments</h2>
          <p className="panel-sub">
            Add logos, wireframes, requirement documents or reference images. Up to 4
            files, 1.2 MB each. PDF and images only.
          </p>
          {existing.length > 0 && (
            <div className="file-chips">
              {existing.map((file) => (
                <div className="file-chip" key={file.id}>
                  <Icon name="file" size={16} />
                  <span className="file-name">{file.name}</span>
                  <span className="file-size">{formatBytes(file.size)}</span>
                  <button
                    type="button"
                    className="link-btn"
                    aria-label={`Remove ${file.name}`}
                    onClick={() =>
                      setExisting((previous) =>
                        previous.filter((item) => item.id !== file.id),
                      )
                    }
                  >
                    <Icon name="close" size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <FileDrop
            files={files}
            onChange={setFiles}
            maxFiles={Math.max(1, 4 - existing.length)}
            onError={(message) => toast('error', message)}
            hint={
              existing.length > 0
                ? `Existing files are kept. You can add ${Math.max(1, 4 - existing.length)} more file(s).`
                : undefined
            }
          />
        </section>

        <div className="form-footer-bar">
          <p className="list-sub">
            {id
              ? 'Saving a draft keeps it private. Submitting sends it to our team for review.'
              : 'You can save a draft and finish later. Drafts are visible only to you.'}
          </p>
          <div className="page-actions">
            <Button
              variant="secondary"
              loading={busyAction === 'draft'}
              disabled={busyAction !== null}
              onClick={() => void save(true)}
            >
              Save Draft
            </Button>
            <Button
              type="submit"
              loading={busyAction === 'submit'}
              disabled={busyAction !== null}
            >
              <Icon name="send" size={16} /> Submit Requirement
            </Button>
          </div>
        </div>
      </form>
    </>
  )
}

export function CustomerQuotationsPage() {
  const [items, setItems] = useState<RequirementDetail['quotations']>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const data = await api<{ quotations: RequirementDetail['quotations'] }>(
        '/api/app/quotations',
      )
      setItems(data.quotations)
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <PageHeader
        title="Quotations"
        subtitle="Review quotations from our team. Accept one to start your project, or ask for changes."
      />
      {error && <Notice tone="error">{error}</Notice>}
      {loading ? (
        <LoadingBlock text="Loading quotations…" />
      ) : items.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="wallet"
            title="No quotations yet"
            text="Submit a requirement and our team will send you a quotation with scope, cost and timeline."
            action={
              <Link to="/app/requirements/new" className="btn btn-primary">
                <Icon name="plus" size={16} /> New Requirement
              </Link>
            }
          />
        </div>
      ) : (
        <div className="stack">
          {items.map((quote) => (
            <QuotationCard key={quote.id} quote={quote} onChanged={() => void load()} />
          ))}
        </div>
      )}
    </>
  )
}

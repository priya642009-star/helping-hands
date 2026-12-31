import { useCallback, useEffect, useState } from 'react'
import {
  formatBytes,
  formatDate,
  formatDateTime,
  formatINR,
} from '../../../shared/format'
import {
  PROJECT_STATUSES,
  type ProjectDetail,
  type ProjectStatus,
  type ProjectSummary,
} from '../../../shared/types'
import { api, errorMessage } from '../../api'
import { Icon } from '../../components/icons'
import {
  Button,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Notice,
  PageHeader,
  Pagination,
  PriorityBadge,
  ProgressBar,
  ProjectBadge,
  StarRating,
  Textarea,
  useToast,
} from '../../components/ui'
import { Link, type Location } from '../../router'

const PAGE_SIZE = 6

export function CustomerProjectsPage({ location }: { location: Location }) {
  const [items, setItems] = useState<ProjectSummary[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setStatus(location.query.get('status') || '')
  }, [location.search])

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
        items: ProjectSummary[]
        total: number
        page: number
        pageSize: number
      }>(`/api/app/projects?${params.toString()}`)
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

  return (
    <>
      <PageHeader
        title="My Projects"
        subtitle="Approved projects and their live development progress."
      />
      <div className="toolbar">
        <Input
          className="search-input"
          type="search"
          placeholder="Search projects…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search projects"
        />
        <select
          className="input select"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value)
            setPage(1)
          }}
          aria-label="Filter projects by status"
        >
          <option value="">All statuses</option>
          {PROJECT_STATUSES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <span className="toolbar-count">
          {total} project{total === 1 ? '' : 's'}
        </span>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {loading ? (
        <LoadingBlock text="Loading projects…" />
      ) : items.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="folder"
            title={debounced || status ? 'No projects match your filters' : 'No projects yet'}
            text={
              debounced || status
                ? 'Try a different search or status filter.'
                : 'When you accept a quotation, our team converts it into a project you can track here.'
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
                <Link to="/app/quotations" className="btn btn-primary">
                  View quotations
                </Link>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="req-grid">
            {items.map((project) => (
              <article className="req-card" key={project.id}>
                <div className="req-card-top">
                  <span className="code-chip">{project.id}</span>
                  <ProjectBadge status={project.status} />
                </div>
                <h3 className="req-title">
                  <Link to={`/app/projects/${project.id}`}>{project.title}</Link>
                </h3>
                <div className="req-meta">
                  <span>
                    <Icon name="folder" size={14} /> {project.category || 'Project'}
                  </span>
                  <span>
                    <Icon name="target" size={14} /> Priority: {project.priority}
                  </span>
                </div>
                <div className="progress-row">
                  <ProgressBar value={project.progress} label={`${project.title} progress`} />
                  <span className="progress-value">{project.progress}%</span>
                </div>
                <div className="req-meta">
                  <span>
                    <Icon name="calendar" size={14} />{' '}
                    {project.expectedCompletion
                      ? `Expected ${formatDate(project.expectedCompletion)}`
                      : 'Expected date not set'}
                  </span>
                </div>
                <div className="req-actions">
                  <Link
                    to={`/app/projects/${project.id}`}
                    className="btn btn-secondary btn-sm"
                  >
                    View Details <Icon name="arrowRight" size={14} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />
        </>
      )}
    </>
  )
}

export function CustomerProjectDetailPage({ id }: { id: string }) {
  const { toast } = useToast()
  const [project, setProject] = useState<ProjectDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      try {
        const data = await api<{ project: ProjectDetail }>(
          `/api/app/projects/${encodeURIComponent(id)}`,
        )
        setProject(data.project)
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

  async function submitFeedback(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await api(`/api/app/projects/${encodeURIComponent(id)}/feedback`, {
        method: 'POST',
        body: { rating, comment },
      })
      toast('success', 'Thank you! Your feedback was shared with our team.')
      setComment('')
      setRating(5)
      await load(true)
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingBlock text="Loading project…" />
  if (error || !project) {
    return (
      <>
        <Link to="/app/projects" className="back-link">
          <Icon name="arrowLeft" size={15} /> Back to projects
        </Link>
        <Notice tone="error">{error || 'Project not found.'}</Notice>
      </>
    )
  }

  return (
    <>
      <Link to="/app/projects" className="back-link">
        <Icon name="arrowLeft" size={15} /> Back to projects
      </Link>

      <section className="panel detail-head">
        <div className="detail-head-main">
          <div className="quote-heading">
            <span className="code-chip">{project.id}</span>
            <ProjectBadge status={project.status} />
            <PriorityBadge priority={project.priority} />
          </div>
          <h1 className="detail-title">{project.title}</h1>
          <p className="list-sub">{project.category || 'Project'}</p>
        </div>
        <div className="page-actions">
          <Link
            to={`/app/messages?project=${encodeURIComponent(project.id)}`}
            className="btn btn-secondary"
          >
            <Icon name="message" size={15} /> Message about this project
          </Link>
        </div>
      </section>

      <section className="panel">
        <div className="progress-head">
          <span className="panel-title">Development progress</span>
          <span className="progress-big">{project.progress}%</span>
        </div>
        <ProgressBar value={project.progress} large label="Project progress" />
        <div className="meta-grid detail-meta-grid">
          <Meta
            label="Expected completion"
            value={
              project.expectedCompletion ? formatDate(project.expectedCompletion) : 'Not set yet'
            }
          />
          <Meta label="Started" value={formatDate(project.createdAt)} />
          <Meta label="Last updated" value={formatDateTime(project.updatedAt)} />
          <Meta
            label="Completed"
            value={project.completedAt ? formatDate(project.completedAt) : 'In progress'}
          />
        </div>
        {project.description && (
          <div className="detail-section">
            <div className="meta-label">Scope of work</div>
            <div className="prose">{project.description}</div>
          </div>
        )}
        {project.status === 'ready_for_delivery' && (
          <Notice tone="info">
            Your project is ready for delivery. Download your files below and share
            your feedback.
          </Notice>
        )}
        {project.status === 'completed' && (
          <Notice tone="success">
            This project is complete. Thank you for working with Helping Hands!
          </Notice>
        )}
      </section>

      <div className="workspace-grid">
        <div className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Milestones</h2>
              <span className="list-sub">
                {project.milestones.filter((item) => item.done).length}/
                {project.milestones.length} done
              </span>
            </div>
            {project.milestones.length === 0 ? (
              <EmptyState
                icon="target"
                title="No milestones added yet"
                text="Our team will add milestones as development starts."
              />
            ) : (
              <div className="timeline">
                {project.milestones.map((milestone) => (
                  <div className="timeline-item" key={milestone.id}>
                    <span className={`timeline-dot ${milestone.done ? 'done' : ''}`}>
                      <Icon name={milestone.done ? 'check' : 'clock'} size={13} />
                    </span>
                    <div className="timeline-body">
                      <div className="timeline-title">{milestone.title}</div>
                      {milestone.description && (
                        <div className="timeline-sub">{milestone.description}</div>
                      )}
                      <div className="timeline-sub">
                        {milestone.done
                          ? `Completed${milestone.completedAt ? ` on ${formatDate(milestone.completedAt)}` : ''}`
                          : milestone.dueDate
                            ? `Due ${formatDate(milestone.dueDate)}`
                            : 'No due date'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Approved quotation</h2>
              {project.quotation && (
                <a
                  className="btn btn-secondary btn-sm"
                  href={`/api/app/quotations/${project.quotation.id}/pdf`}
                  download={`${project.quotation.id}.pdf`}
                >
                  <Icon name="download" size={15} /> PDF
                </a>
              )}
            </div>
            {project.quotation ? (
              <div className="quote-body">
                <div className="quote-heading">
                  <span className="code-chip">{project.quotation.id}</span>
                </div>
                <div className="meta-grid">
                  <Meta
                    label="Development cost"
                    value={formatINR(project.quotation.cost)}
                  />
                  <Meta label="Timeline" value={project.quotation.timeline} />
                  <Meta label="Payment terms" value={project.quotation.paymentTerms} />
                </div>
                <div>
                  <div className="meta-label">Scope of work</div>
                  <div className="prose">{project.quotation.scope}</div>
                </div>
              </div>
            ) : (
              <EmptyState
                icon="wallet"
                title="No quotation linked"
                text="This project was created without a linked quotation."
              />
            )}
          </section>
        </div>

        <div className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Project updates</h2>
              <span className="list-sub">{project.updates.length} update(s)</span>
            </div>
            {project.updates.length === 0 ? (
              <EmptyState
                icon="edit"
                title="No updates yet"
                text="Development notes and screenshots will appear here as work progresses."
              />
            ) : (
              <div className="timeline">
                {project.updates.map((update) => (
                  <div className="timeline-item" key={update.id}>
                    <span className="timeline-dot">
                      <Icon name="edit" size={13} />
                    </span>
                    <div className="timeline-body">
                      {update.note && <div className="prose">{update.note}</div>}
                      {update.screenshot && (
                        <a
                          className="screenshot-link"
                          href={update.screenshot.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <img
                            src={update.screenshot.url}
                            alt={`Screenshot: ${update.screenshot.name}`}
                            loading="lazy"
                          />
                          <span>{update.screenshot.name}</span>
                        </a>
                      )}
                      <div className="timeline-sub">{formatDateTime(update.createdAt)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Deliverables</h2>
              <span className="list-sub">{project.deliverables.length} file(s)</span>
            </div>
            {project.deliverables.length === 0 ? (
              <EmptyState
                icon="package"
                title="No deliverables yet"
                text="When your product is ready, your files will appear here to download."
              />
            ) : (
              <div className="file-list">
                {project.deliverables.map((file) => (
                  <a
                    key={file.id}
                    className="file-row"
                    href={file.url}
                    download={file.name}
                  >
                    <span className="file-row-icon">
                      <Icon name="package" size={18} />
                    </span>
                    <span className="file-row-main">
                      <strong>{file.name}</strong>
                      <small>
                        {formatBytes(file.size)} · {formatDate(file.createdAt)}
                        {file.note ? ` · ${file.note}` : ''}
                      </small>
                    </span>
                    <Icon name="download" size={17} />
                  </a>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Your feedback</h2>
            </div>
            {project.feedback.length > 0 && (
              <div className="feedback-list">
                {project.feedback.map((item) => (
                  <div className="feedback-item" key={item.id}>
                    <div className="feedback-top">
                      <StarRating value={item.rating} size={16} />
                      <span className="list-sub">{formatDateTime(item.createdAt)}</span>
                    </div>
                    {item.comment && <div className="prose">{item.comment}</div>}
                  </div>
                ))}
              </div>
            )}
            <form className="feedback-form" onSubmit={submitFeedback}>
              <Field label="How would you rate this project?">
                <StarRating value={rating} onChange={setRating} size={26} />
              </Field>
              <Field label="Share your feedback" hint="Optional, but always welcome.">
                <Textarea
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="What went well? What could be better?"
                  rows={3}
                  maxLength={2000}
                />
              </Field>
              <Button type="submit" loading={busy}>
                <Icon name="send" size={15} /> Submit feedback
              </Button>
            </form>
          </section>
        </div>
      </div>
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

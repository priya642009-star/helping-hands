import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  formatBytes,
  formatDate,
  formatDateTime,
  formatINR,
} from '../../../shared/format'
import {
  PRIORITY_LABELS,
  PROJECT_PRIORITIES,
  PROJECT_STATUSES,
  type Priority,
  type ProjectDetail,
  type ProjectStatus,
  type ProjectSummary,
} from '../../../shared/types'
import { api, errorMessage, fileToUpload, refreshBadges } from '../../api'
import { Icon } from '../../components/icons'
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
  PriorityBadge,
  ProgressBar,
  ProjectBadge,
  Select,
  StarRating,
  Textarea,
  useToast,
} from '../../components/ui'
import { Link, type Location } from '../../router'

const PAGE_SIZE = 8

export function AdminProjectsPage({ location }: { location: Location }) {
  const [items, setItems] = useState<ProjectSummary[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('newest')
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
      params.set('sort', sort)
      params.set('page', String(page))
      params.set('pageSize', String(PAGE_SIZE))
      const data = await api<{
        items: ProjectSummary[]
        total: number
        page: number
        pageSize: number
      }>(`/api/admin/projects?${params.toString()}`)
      setItems(data.items)
      setTotal(data.total)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [debounced, status, sort, page])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle="Track delivery, update progress, manage milestones and upload deliverables."
      />
      <div className="toolbar">
        <Input
          className="search-input"
          type="search"
          placeholder="Search by project ID, title or customer…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search projects"
        />
        <Select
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
        </Select>
        <Select
          value={sort}
          onChange={(event) => {
            setSort(event.target.value)
            setPage(1)
          }}
          aria-label="Sort projects"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="updated">Recently updated</option>
          <option value="progress">Progress: high to low</option>
        </Select>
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
            title="No projects found"
            text="Convert an accepted quotation from a requirement into a project to start tracking."
            action={
              <Link to="/admin/requirements?status=approved" className="btn btn-primary">
                View approved requirements
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Project ID</th>
                  <th>Project</th>
                  <th>Customer</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Progress</th>
                  <th>Expected</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((project) => (
                  <tr key={project.id}>
                    <td>
                      <span className="code-chip">{project.id}</span>
                    </td>
                    <td>
                      <div className="table-title">{project.title}</div>
                      <div className="cell-sub">{project.category}</div>
                    </td>
                    <td>
                      <div>{project.customerName}</div>
                      <div className="cell-sub">{project.customerEmail}</div>
                    </td>
                    <td>
                      <ProjectBadge status={project.status} />
                    </td>
                    <td>
                      <PriorityBadge priority={project.priority} />
                    </td>
                    <td>
                      <div className="table-progress">
                        <ProgressBar value={project.progress} label="Progress" />
                        <span>{project.progress}%</span>
                      </div>
                    </td>
                    <td className="nowrap">
                      {project.expectedCompletion
                        ? formatDate(project.expectedCompletion)
                        : '—'}
                    </td>
                    <td>
                      <Link
                        to={`/admin/projects/${project.id}`}
                        className="btn btn-secondary btn-sm"
                      >
                        Manage <Icon name="arrowRight" size={14} />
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

type SettingsState = {
  title: string
  description: string
  status: ProjectStatus
  priority: Priority
  progress: number
  expectedCompletion: string
}

export function AdminProjectWorkspacePage({ id }: { id: string }) {
  const { toast } = useToast()
  const [project, setProject] = useState<ProjectDetail | null>(null)
  const [settings, setSettings] = useState<SettingsState>({
    title: '',
    description: '',
    status: 'approved',
    priority: 'medium',
    progress: 0,
    expectedCompletion: '',
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [milestoneTitle, setMilestoneTitle] = useState('')
  const [milestoneDue, setMilestoneDue] = useState('')
  const [milestoneBusy, setMilestoneBusy] = useState(false)
  const [milestoneDelete, setMilestoneDelete] = useState<{
    id: string
    title: string
  } | null>(null)

  const [updateNote, setUpdateNote] = useState('')
  const [updateFiles, setUpdateFiles] = useState<File[]>([])
  const [updateBusy, setUpdateBusy] = useState(false)

  const [deliverableNote, setDeliverableNote] = useState('')
  const [deliverableFiles, setDeliverableFiles] = useState<File[]>([])
  const [deliverableBusy, setDeliverableBusy] = useState(false)

  const applyProject = useCallback((next: ProjectDetail) => {
    setProject(next)
    setSettings({
      title: next.title,
      description: next.description,
      status: next.status,
      priority: next.priority,
      progress: next.progress,
      expectedCompletion: next.expectedCompletion,
    })
  }, [])

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      try {
        const data = await api<{ project: ProjectDetail }>(
          `/api/admin/projects/${encodeURIComponent(id)}`,
        )
        applyProject(data.project)
        setError('')
      } catch (err) {
        setError(errorMessage(err))
      } finally {
        setLoading(false)
      }
    },
    [id, applyProject],
  )

  useEffect(() => {
    void load()
  }, [load])

  async function saveSettings(event: FormEvent) {
    event.preventDefault()
    if (!project || busy) return
    if (settings.title.trim().length < 3) {
      toast('error', 'Enter a project title (at least 3 characters).')
      return
    }
    setBusy(true)
    try {
      const data = await api<{ project: ProjectDetail }>(
        `/api/admin/projects/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: {
            title: settings.title,
            description: settings.description,
            status: settings.status,
            priority: settings.priority,
            progress: Number(settings.progress),
            expectedCompletion: settings.expectedCompletion,
          },
        },
      )
      const statusChanged = data.project.status !== project.status
      applyProject(data.project)
      toast(
        'success',
        statusChanged
          ? `Project updated. Customer notified: status is now “${settings.status.replace(/_/g, ' ')}”.`
          : 'Project updated.',
      )
      refreshBadges()
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function addMilestone(event: FormEvent) {
    event.preventDefault()
    if (milestoneBusy) return
    if (milestoneTitle.trim().length < 2) {
      toast('error', 'Enter a milestone title.')
      return
    }
    setMilestoneBusy(true)
    try {
      const data = await api<{ project: ProjectDetail }>(
        `/api/admin/projects/${encodeURIComponent(id)}/milestones`,
        {
          method: 'POST',
          body: { title: milestoneTitle, dueDate: milestoneDue },
        },
      )
      applyProject(data.project)
      setMilestoneTitle('')
      setMilestoneDue('')
      toast('success', 'Milestone added.')
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setMilestoneBusy(false)
    }
  }

  async function toggleMilestone(milestoneId: string, done: boolean) {
    try {
      const data = await api<{ project: ProjectDetail }>(
        `/api/admin/projects/${encodeURIComponent(id)}/milestones/${milestoneId}`,
        { method: 'PATCH', body: { done } },
      )
      applyProject(data.project)
    } catch (err) {
      toast('error', errorMessage(err))
    }
  }

  async function deleteMilestone() {
    if (!milestoneDelete) return
    setMilestoneBusy(true)
    try {
      const data = await api<{ project: ProjectDetail }>(
        `/api/admin/projects/${encodeURIComponent(id)}/milestones/${milestoneDelete.id}`,
        { method: 'DELETE' },
      )
      applyProject(data.project)
      toast('success', `Milestone "${milestoneDelete.title}" removed.`)
      setMilestoneDelete(null)
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setMilestoneBusy(false)
    }
  }

  async function postUpdate(event: FormEvent) {
    event.preventDefault()
    if (updateBusy) return
    if (!updateNote.trim() && updateFiles.length === 0) {
      toast('error', 'Add a note or a screenshot.')
      return
    }
    setUpdateBusy(true)
    try {
      const uploads = await Promise.all(updateFiles.map((file) => fileToUpload(file)))
      const data = await api<{ project: ProjectDetail }>(
        `/api/admin/projects/${encodeURIComponent(id)}/updates`,
        {
          method: 'POST',
          body: { note: updateNote, screenshot: uploads[0] || null },
        },
      )
      applyProject(data.project)
      setUpdateNote('')
      setUpdateFiles([])
      toast('success', 'Update posted and the customer was notified.')
      refreshBadges()
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setUpdateBusy(false)
    }
  }

  async function uploadDeliverable(event: FormEvent) {
    event.preventDefault()
    if (deliverableBusy) return
    if (deliverableFiles.length === 0) {
      toast('error', 'Choose a deliverable file to upload.')
      return
    }
    setDeliverableBusy(true)
    try {
      const uploads = await Promise.all(
        deliverableFiles.map((file) => fileToUpload(file)),
      )
      const data = await api<{ project: ProjectDetail }>(
        `/api/admin/projects/${encodeURIComponent(id)}/deliverables`,
        {
          method: 'POST',
          body: { file: uploads[0], note: deliverableNote },
        },
      )
      applyProject(data.project)
      setDeliverableNote('')
      setDeliverableFiles([])
      toast('success', 'Deliverable uploaded and the customer was notified.')
      refreshBadges()
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setDeliverableBusy(false)
    }
  }

  const back = (
    <Link to="/admin/projects" className="back-link">
      <Icon name="arrowLeft" size={15} /> Back to projects
    </Link>
  )

  if (loading) return <LoadingBlock text="Loading project workspace…" />
  if (error || !project) {
    return (
      <>
        {back}
        <Notice tone="error">{error || 'Project not found.'}</Notice>
      </>
    )
  }

  return (
    <>
      {back}
      <section className="panel detail-head">
        <div className="detail-head-main">
          <div className="quote-heading">
            <span className="code-chip">{project.id}</span>
            <ProjectBadge status={project.status} />
            <PriorityBadge priority={project.priority} />
          </div>
          <h1 className="detail-title">{project.title}</h1>
          <p className="list-sub">
            {project.customerName} · {project.customerEmail} · {project.category}
          </p>
        </div>
        <div className="page-actions">
          <Link
            to={`/admin/messages?customer=${encodeURIComponent(project.userId)}&project=${encodeURIComponent(project.id)}`}
            className="btn btn-secondary"
          >
            <Icon name="message" size={15} /> Message customer
          </Link>
          <Link
            to={`/admin/requirements/${project.requirementId}`}
            className="btn btn-secondary"
          >
            <Icon name="clipboard" size={15} /> Requirement
          </Link>
        </div>
      </section>

      <div className="workspace-grid">
        <div className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Project settings</h2>
              <span className="list-sub">{project.progress}% complete</span>
            </div>
            <form className="form-grid" onSubmit={saveSettings}>
              <Field label="Project title" required className="span-2">
                <Input
                  value={settings.title}
                  onChange={(event) =>
                    setSettings((p) => ({ ...p, title: event.target.value }))
                  }
                  maxLength={160}
                />
              </Field>
              <Field label="Project status">
                <Select
                  value={settings.status}
                  onChange={(event) =>
                    setSettings((p) => ({
                      ...p,
                      status: event.target.value as ProjectStatus,
                    }))
                  }
                >
                  {PROJECT_STATUSES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Priority">
                <Select
                  value={settings.priority}
                  onChange={(event) =>
                    setSettings((p) => ({
                      ...p,
                      priority: event.target.value as Priority,
                    }))
                  }
                >
                  {PROJECT_PRIORITIES.map((item) => (
                    <option key={item} value={item}>
                      {PRIORITY_LABELS[item]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label={`Progress: ${settings.progress}%`}
                className="span-2"
                hint="Setting the status to “Completed” sets progress to 100%."
              >
                <div className="range-row">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={settings.progress}
                    onChange={(event) =>
                      setSettings((p) => ({
                        ...p,
                        progress: Number(event.target.value),
                      }))
                    }
                    className="range"
                    aria-label="Progress percentage"
                  />
                  <div className="progress-row range-preview">
                    <ProgressBar value={settings.progress} />
                    <span className="progress-value">{settings.progress}%</span>
                  </div>
                </div>
              </Field>
              <Field label="Expected completion date">
                <Input
                  type="date"
                  value={settings.expectedCompletion}
                  onChange={(event) =>
                    setSettings((p) => ({
                      ...p,
                      expectedCompletion: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field label="Description / scope of work" className="span-2">
                <Textarea
                  value={settings.description}
                  onChange={(event) =>
                    setSettings((p) => ({ ...p, description: event.target.value }))
                  }
                  rows={3}
                  maxLength={5000}
                />
              </Field>
              <div className="span-2 form-actions">
                <Button type="submit" loading={busy}>
                  Save project updates
                </Button>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Milestones</h2>
              <span className="list-sub">
                {project.milestones.filter((item) => item.done).length}/
                {project.milestones.length} done
              </span>
            </div>
            {project.milestones.length === 0 ? (
              <p className="panel-sub">No milestones yet. Add the first one below.</p>
            ) : (
              <div className="timeline milestone-list">
                {project.milestones.map((milestone) => (
                  <div className="timeline-item" key={milestone.id}>
                    <button
                      type="button"
                      className={`timeline-dot timeline-toggle ${milestone.done ? 'done' : ''}`}
                      onClick={() => void toggleMilestone(milestone.id, !milestone.done)}
                      aria-label={
                        milestone.done
                          ? `Mark "${milestone.title}" as not done`
                          : `Mark "${milestone.title}" as done`
                      }
                      title={milestone.done ? 'Mark as not done' : 'Mark as done'}
                    >
                      <Icon name={milestone.done ? 'check' : 'clock'} size={13} />
                    </button>
                    <div className="timeline-body">
                      <div className="timeline-title-row">
                        <div className="timeline-title">{milestone.title}</div>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() =>
                            setMilestoneDelete({
                              id: milestone.id,
                              title: milestone.title,
                            })
                          }
                          aria-label={`Delete milestone ${milestone.title}`}
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </div>
                      {milestone.description && (
                        <div className="timeline-sub">{milestone.description}</div>
                      )}
                      <div className="timeline-sub">
                        {milestone.done
                          ? `Done${milestone.completedAt ? ` on ${formatDate(milestone.completedAt)}` : ''}`
                          : milestone.dueDate
                            ? `Due ${formatDate(milestone.dueDate)}`
                            : 'No due date'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <form className="inline-form" onSubmit={addMilestone}>
              <Field label="New milestone">
                <Input
                  value={milestoneTitle}
                  onChange={(event) => setMilestoneTitle(event.target.value)}
                  placeholder="e.g. Homepage design approved"
                  maxLength={120}
                />
              </Field>
              <Field label="Due date">
                <Input
                  type="date"
                  value={milestoneDue}
                  onChange={(event) => setMilestoneDue(event.target.value)}
                />
              </Field>
              <Button type="submit" variant="secondary" loading={milestoneBusy}>
                <Icon name="plus" size={15} /> Add
              </Button>
            </form>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Customer feedback</h2>
              <span className="list-sub">{project.feedback.length} entry(ies)</span>
            </div>
            {project.feedback.length === 0 ? (
              <p className="panel-sub">The customer has not shared feedback yet.</p>
            ) : (
              <div className="feedback-list">
                {project.feedback.map((item) => (
                  <div className="feedback-item" key={item.id}>
                    <div className="feedback-top">
                      <StarRating value={item.rating} size={16} />
                      <span className="list-sub">
                        {item.customerName} · {formatDateTime(item.createdAt)}
                      </span>
                    </div>
                    {item.comment && <div className="prose">{item.comment}</div>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Development notes &amp; screenshots</h2>
              <span className="list-sub">{project.updates.length} update(s)</span>
            </div>
            <form className="auth-form" onSubmit={postUpdate}>
              <Field label="Note for the customer">
                <Textarea
                  value={updateNote}
                  onChange={(event) => setUpdateNote(event.target.value)}
                  placeholder="What was completed? What happens next?"
                  rows={3}
                  maxLength={2000}
                />
              </Field>
              <Field label="Progress screenshot" hint="Optional. Images only, up to 1.2 MB.">
                <FileDrop
                  files={updateFiles}
                  onChange={setUpdateFiles}
                  maxFiles={1}
                  imagesOnly
                  onError={(message) => toast('error', message)}
                />
              </Field>
              <Button type="submit" loading={updateBusy}>
                <Icon name="send" size={15} /> Post update
              </Button>
            </form>
            {project.updates.length > 0 && (
              <div className="timeline update-list">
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
                      <div className="timeline-sub">
                        {formatDateTime(update.createdAt)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">Final deliverables</h2>
              <span className="list-sub">{project.deliverables.length} file(s)</span>
            </div>
            <form className="auth-form" onSubmit={uploadDeliverable}>
              <Field label="Deliverable file" hint="PDF or image, up to 1.2 MB.">
                <FileDrop
                  files={deliverableFiles}
                  onChange={setDeliverableFiles}
                  maxFiles={1}
                  onError={(message) => toast('error', message)}
                />
              </Field>
              <Field label="Note for the customer">
                <Input
                  value={deliverableNote}
                  onChange={(event) => setDeliverableNote(event.target.value)}
                  placeholder="e.g. Final source code archive"
                  maxLength={500}
                />
              </Field>
              <Button type="submit" loading={deliverableBusy}>
                <Icon name="upload" size={15} /> Upload deliverable
              </Button>
            </form>
            {project.deliverables.length > 0 && (
              <div className="file-list deliverable-list">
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

          {project.quotation && (
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Accepted quotation</h2>
                <a
                  className="btn btn-secondary btn-sm"
                  href={`/api/admin/quotations/${project.quotation.id}/pdf`}
                  download={`${project.quotation.id}.pdf`}
                >
                  <Icon name="download" size={15} /> PDF
                </a>
              </div>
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
                  <Meta
                    label="Expected completion"
                    value={
                      project.expectedCompletion
                        ? formatDate(project.expectedCompletion)
                        : 'Not set'
                    }
                  />
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={milestoneDelete !== null}
        title="Delete this milestone?"
        message={
          milestoneDelete
            ? `Milestone "${milestoneDelete.title}" will be removed from the project timeline.`
            : ''
        }
        confirmLabel="Delete milestone"
        tone="danger"
        busy={milestoneBusy}
        onCancel={() => setMilestoneDelete(null)}
        onConfirm={() => void deleteMilestone()}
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

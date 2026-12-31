import { useEffect, useState } from 'react'
import { formatBudget, formatDate } from '../../../shared/format'
import type {
  OverviewCounts,
  ProjectSummary,
  Quotation,
  RequirementSummary,
} from '../../../shared/types'
import { api, errorMessage } from '../../api'
import { Icon } from '../../components/icons'
import {
  EmptyState,
  LoadingBlock,
  Notice,
  PageHeader,
  ProgressBar,
  ProjectBadge,
  RequirementBadge,
  StatCard,
} from '../../components/ui'
import { Link } from '../../router'
import { useSession } from '../../session'

type OverviewData = {
  counts: OverviewCounts
  unreadMessages: number
  unreadNotifications: number
  recentRequirements: RequirementSummary[]
  recentProjects: ProjectSummary[]
  awaitingQuotes: Quotation[]
}

export function CustomerOverviewPage() {
  const { info } = useSession()
  const [data, setData] = useState<OverviewData | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    api<OverviewData>('/api/app/overview')
      .then((result) => {
        if (live) setData(result)
      })
      .catch((err) => {
        if (live) setError(errorMessage(err))
      })
    return () => {
      live = false
    }
  }, [])

  const hour = new Date().getHours()
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = info?.user?.fullName.split(' ')[0] || 'there'

  if (error) {
    return (
      <>
        <PageHeader title={`${greeting}, ${firstName}`} />
        <Notice tone="error">{error}</Notice>
      </>
    )
  }
  if (!data) return <LoadingBlock text="Loading your dashboard…" />

  return (
    <>
      <PageHeader
        title={`${greeting}, ${firstName}`}
        subtitle="Here is what is happening with your requirements and projects."
        actions={
          <>
            <Link to="/app/requirements/new" className="btn btn-primary">
              <Icon name="plus" size={16} /> New Requirement
            </Link>
            <Link to="/app/projects" className="btn btn-secondary">
              My Projects
            </Link>
          </>
        }
      />

      <div className="stats">
        <StatCard
          label="Total Requests"
          value={data.counts.totalRequests}
          icon="clipboard"
          tone="blue"
        />
        <StatCard
          label="Pending Requests"
          value={data.counts.pendingRequests}
          icon="clock"
          tone="amber"
        />
        <StatCard
          label="Active Projects"
          value={data.counts.activeProjects}
          icon="folder"
          tone="violet"
        />
        <StatCard
          label="Completed Projects"
          value={data.counts.completedProjects}
          icon="checkCircle"
          tone="green"
        />
      </div>

      {data.awaitingQuotes.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Quotations waiting for your response</h2>
            <Link to="/app/quotations" className="inline-link">
              View all quotations
            </Link>
          </div>
          <div className="list">
            {data.awaitingQuotes.map((quote) => (
              <div className="list-row" key={quote.id}>
                <span className="list-icon">
                  <Icon name="wallet" size={18} />
                </span>
                <div className="list-main">
                  <Link to="/app/quotations" className="list-title">
                    {quote.title}
                  </Link>
                  <div className="list-sub">
                    {quote.id} · {formatINRShort(quote.cost)} · {quote.timeline}
                  </div>
                </div>
                <Link to="/app/quotations" className="btn btn-secondary btn-sm">
                  Review
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid-2">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Recent requirements</h2>
            <Link to="/app/requirements" className="inline-link">
              View all
            </Link>
          </div>
          {data.recentRequirements.length === 0 ? (
            <EmptyState
              icon="clipboard"
              title="No requirements yet"
              text="Submit your first requirement and our team will send you a quotation."
            />
          ) : (
            <div className="list">
              {data.recentRequirements.map((requirement) => (
                <div className="list-row" key={requirement.id}>
                  <div className="list-main">
                    <Link
                      to={`/app/requirements/${requirement.id}`}
                      className="list-title"
                    >
                      {requirement.title}
                    </Link>
                    <div className="list-sub">
                      {requirement.id} · {formatDate(requirement.createdAt)} ·{' '}
                      {formatBudget(requirement.budgetMin, requirement.budgetMax)}
                    </div>
                  </div>
                  <RequirementBadge status={requirement.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Active projects</h2>
            <Link to="/app/projects" className="inline-link">
              View all
            </Link>
          </div>
          {data.recentProjects.length === 0 ? (
            <EmptyState
              icon="folder"
              title="No projects yet"
              text="Once you approve a quotation, your project appears here with live progress."
            />
          ) : (
            <div className="list">
              {data.recentProjects.map((project) => (
                <div className="list-row list-row-block" key={project.id}>
                  <div className="list-main">
                    <Link to={`/app/projects/${project.id}`} className="list-title">
                      {project.title}
                    </Link>
                    <div className="list-sub">
                      {project.id} · {project.category || 'Project'}
                    </div>
                    <div className="progress-row project-progress-row">
                      <ProgressBar
                        value={project.progress}
                        label={`${project.title} progress`}
                      />
                      <span className="progress-value">{project.progress}%</span>
                    </div>
                  </div>
                  <ProjectBadge status={project.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  )
}

function formatINRShort(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

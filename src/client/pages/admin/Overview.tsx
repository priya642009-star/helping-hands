import { useEffect, useState } from 'react'
import { formatBudget, formatDate, formatINR } from '../../../shared/format'
import type {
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

type AdminOverviewData = {
  stats: {
    totalCustomers: number
    newRequirements: number
    pendingQuotations: number
    activeProjects: number
    completedProjects: number
    totalRevenue: number
  }
  recentRequirements: RequirementSummary[]
  activeProjects: ProjectSummary[]
  pendingQuotations: Quotation[]
}

export function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverviewData | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    api<AdminOverviewData>('/api/admin/overview')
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

  if (error) {
    return (
      <>
        <PageHeader title="Admin overview" />
        <Notice tone="error">{error}</Notice>
      </>
    )
  }
  if (!data) return <LoadingBlock text="Loading admin overview…" />

  return (
    <>
      <PageHeader
        title="Admin overview"
        subtitle="Customers, requirements, quotations and projects at a glance."
        actions={
          <Link to="/admin/requirements" className="btn btn-primary">
            Review requirements
          </Link>
        }
      />

      <div className="stats stats-admin">
        <StatCard label="Total Customers" value={data.stats.totalCustomers} icon="users" tone="blue" />
        <StatCard label="New Requirements" value={data.stats.newRequirements} icon="clipboard" tone="amber" />
        <StatCard label="Pending Quotations" value={data.stats.pendingQuotations} icon="wallet" tone="violet" />
        <StatCard label="Active Projects" value={data.stats.activeProjects} icon="folder" tone="cyan" />
        <StatCard label="Completed Projects" value={data.stats.completedProjects} icon="checkCircle" tone="green" />
        <StatCard
          label="Total Revenue (accepted quotes)"
          value={formatINR(data.stats.totalRevenue)}
          icon="chart"
          tone="green"
        />
      </div>

      <div className="grid-2">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Latest requirements</h2>
            <Link to="/admin/requirements" className="inline-link">
              View all
            </Link>
          </div>
          {data.recentRequirements.length === 0 ? (
            <EmptyState
              icon="clipboard"
              title="No requirements yet"
              text="New customer requirements will appear here as soon as they are submitted."
            />
          ) : (
            <div className="list">
              {data.recentRequirements.map((requirement) => (
                <div className="list-row" key={requirement.id}>
                  <div className="list-main">
                    <Link
                      to={`/admin/requirements/${requirement.id}`}
                      className="list-title"
                    >
                      {requirement.title}
                    </Link>
                    <div className="list-sub">
                      {requirement.id} · {requirement.customerName} ·{' '}
                      {formatDate(requirement.createdAt)} ·{' '}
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
            <h2 className="panel-title">Quotations awaiting customers</h2>
            <Link to="/admin/quotations" className="inline-link">
              View all
            </Link>
          </div>
          {data.pendingQuotations.length === 0 ? (
            <EmptyState
              icon="wallet"
              title="No pending quotations"
              text="Sent quotations that are waiting for a customer response will appear here."
            />
          ) : (
            <div className="list">
              {data.pendingQuotations.map((quote) => (
                <div className="list-row" key={quote.id}>
                  <div className="list-main">
                    <Link
                      to={`/admin/requirements/${quote.requirementId}`}
                      className="list-title"
                    >
                      {quote.title}
                    </Link>
                    <div className="list-sub">
                      {quote.id} · {quote.customerName} · {formatINR(quote.cost)}
                    </div>
                  </div>
                  <span className="badge badge-amber">
                    {quote.status === 'modification_requested'
                      ? 'Changes requested'
                      : 'Awaiting response'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Active projects</h2>
          <Link to="/admin/projects" className="inline-link">
            View all
          </Link>
        </div>
        {data.activeProjects.length === 0 ? (
          <EmptyState
            icon="folder"
            title="No active projects"
            text="Convert an accepted quotation into a project to start tracking delivery."
          />
        ) : (
          <div className="list">
            {data.activeProjects.map((project) => (
              <div className="list-row list-row-block" key={project.id}>
                <div className="list-main">
                  <Link to={`/admin/projects/${project.id}`} className="list-title">
                    {project.title}
                  </Link>
                  <div className="list-sub">
                    {project.id} · {project.customerName} ·{' '}
                    {project.expectedCompletion
                      ? `Due ${formatDate(project.expectedCompletion)}`
                      : 'No expected date'}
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
    </>
  )
}

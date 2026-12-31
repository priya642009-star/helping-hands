import { useCallback, useEffect, useState } from 'react'
import { formatBudget, formatDate, formatINR } from '../../../shared/format'
import type {
  CustomerDetail,
  CustomerSummary,
  Quotation,
  RequirementSummary,
  ProjectSummary,
} from '../../../shared/types'
import { api, errorMessage } from '../../api'
import { Icon } from '../../components/icons'
import {
  EmptyState,
  Input,
  LoadingBlock,
  Notice,
  PageHeader,
  Pagination,
  ProjectBadge,
  QuotationBadge,
  RequirementBadge,
} from '../../components/ui'
import { Link } from '../../router'

const PAGE_SIZE = 8

export function AdminCustomersPage() {
  const [items, setItems] = useState<CustomerSummary[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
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
      params.set('page', String(page))
      params.set('pageSize', String(PAGE_SIZE))
      const data = await api<{
        items: CustomerSummary[]
        total: number
        page: number
        pageSize: number
      }>(`/api/admin/customers?${params.toString()}`)
      setItems(data.items)
      setTotal(data.total)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [debounced, page])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Registered customers with their requirements, projects and accepted value."
      />
      <div className="toolbar">
        <Input
          className="search-input"
          type="search"
          placeholder="Search by name, email, phone or company…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search customers"
        />
        <span className="toolbar-count">
          {total} customer{total === 1 ? '' : 's'}
        </span>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      {loading ? (
        <LoadingBlock text="Loading customers…" />
      ) : items.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="users"
            title={debounced ? 'No customers match your search' : 'No customers yet'}
            text={
              debounced
                ? 'Try a different name, email or company.'
                : 'Customers appear here after they create an account.'
            }
          />
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th>Requirements</th>
                  <th>Projects</th>
                  <th>Accepted value</th>
                  <th>Joined</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <div>{customer.fullName}</div>
                      <div className="cell-sub">
                        {[customer.company, customer.city].filter(Boolean).join(' · ') ||
                          'Individual'}
                      </div>
                    </td>
                    <td>
                      <div>{customer.email}</div>
                      <div className="cell-sub">{customer.phone || 'No phone'}</div>
                    </td>
                    <td>{customer.requirementCount}</td>
                    <td>{customer.projectCount}</td>
                    <td className="nowrap">{formatINR(customer.totalValue)}</td>
                    <td className="nowrap">{formatDate(customer.createdAt)}</td>
                    <td>
                      <Link
                        to={`/admin/customers/${customer.id}`}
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

export function AdminCustomerDetailPage({ id }: { id: string }) {
  const [detail, setDetail] = useState<CustomerDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    api<{ detail: CustomerDetail }>(`/api/admin/customers/${encodeURIComponent(id)}`)
      .then((data) => {
        if (live) setDetail(data.detail)
      })
      .catch((err) => {
        if (live) setError(errorMessage(err))
      })
      .finally(() => {
        if (live) setLoading(false)
      })
    return () => {
      live = false
    }
  }, [id])

  if (loading) return <LoadingBlock text="Loading customer…" />

  const back = (
    <Link to="/admin/customers" className="back-link">
      <Icon name="arrowLeft" size={15} /> Back to customers
    </Link>
  )

  if (error || !detail) {
    return (
      <>
        {back}
        <Notice tone="error">{error || 'Customer not found.'}</Notice>
      </>
    )
  }

  const { customer, requirements, projects, quotations } = detail

  return (
    <>
      {back}
      <section className="panel detail-head">
        <div className="detail-head-main">
          <div className="quote-heading">
            <span className="avatar avatar-lg">{customer.fullName.slice(0, 2).toUpperCase()}</span>
            <span className="list-sub">Customer since {formatDate(customer.createdAt)}</span>
          </div>
          <h1 className="detail-title">{customer.fullName}</h1>
          {customer.company && <p className="list-sub">{customer.company}</p>}
        </div>
        <div className="page-actions">
          <Link
            to={`/admin/messages?customer=${encodeURIComponent(customer.id)}`}
            className="btn btn-primary"
          >
            <Icon name="message" size={15} /> Message customer
          </Link>
        </div>
      </section>

      <div className="stats">
        <div className="panel">
          <div className="meta-label">Email</div>
          <div className="meta-value">{customer.email}</div>
        </div>
        <div className="panel">
          <div className="meta-label">Phone</div>
          <div className="meta-value">{customer.phone || '—'}</div>
        </div>
        <div className="panel">
          <div className="meta-label">Location</div>
          <div className="meta-value">
            {[customer.city, customer.country].filter(Boolean).join(', ') || '—'}
          </div>
        </div>
        <div className="panel">
          <div className="meta-label">Accepted value</div>
          <div className="meta-value">{formatINR(customer.totalValue)}</div>
        </div>
      </div>

      {customer.bio && (
        <section className="panel">
          <div className="meta-label">About the customer</div>
          <div className="prose">{customer.bio}</div>
        </section>
      )}

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Requirements</h2>
          <span className="list-sub">{requirements.length} total</span>
        </div>
        {requirements.length === 0 ? (
          <EmptyState icon="clipboard" title="No requirements submitted" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Budget</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {requirements.map((requirement: RequirementSummary) => (
                  <tr key={requirement.id}>
                    <td>
                      <span className="code-chip">{requirement.id}</span>
                    </td>
                    <td>{requirement.title}</td>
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
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Projects</h2>
          <span className="list-sub">{projects.length} total</span>
        </div>
        {projects.length === 0 ? (
          <EmptyState icon="folder" title="No projects yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Project</th>
                  <th>Status</th>
                  <th>Progress</th>
                  <th>Expected</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project: ProjectSummary) => (
                  <tr key={project.id}>
                    <td>
                      <span className="code-chip">{project.id}</span>
                    </td>
                    <td>{project.title}</td>
                    <td>
                      <ProjectBadge status={project.status} />
                    </td>
                    <td>{project.progress}%</td>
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
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Quotations</h2>
          <span className="list-sub">{quotations.length} total</span>
        </div>
        {quotations.length === 0 ? (
          <EmptyState icon="wallet" title="No quotations yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Title</th>
                  <th>Cost</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {quotations.map((quote: Quotation) => (
                  <tr key={quote.id}>
                    <td>
                      <span className="code-chip">{quote.id}</span>
                    </td>
                    <td>{quote.title}</td>
                    <td className="nowrap">{formatINR(quote.cost)}</td>
                    <td>
                      <QuotationBadge status={quote.status} />
                    </td>
                    <td className="nowrap">{formatDate(quote.updatedAt)}</td>
                    <td>
                      <Link
                        to={`/admin/requirements/${quote.requirementId}`}
                        className="btn btn-secondary btn-sm"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

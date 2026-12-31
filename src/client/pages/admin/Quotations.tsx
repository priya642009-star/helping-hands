import { useCallback, useEffect, useState } from 'react'
import { formatDate, formatINR } from '../../../shared/format'
import {
  QUOTATION_STATUSES,
  QUOTATION_STATUS_LABELS,
  type Quotation,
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
  QuotationBadge,
  Select,
  useToast,
} from '../../components/ui'
import { Link } from '../../router'

const PAGE_SIZE = 8

export function AdminQuotationsPage() {
  const { toast } = useToast()
  const [items, setItems] = useState<Quotation[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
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
      params.set('page', String(page))
      params.set('pageSize', String(PAGE_SIZE))
      const data = await api<{
        items: Quotation[]
        total: number
        page: number
        pageSize: number
      }>(`/api/admin/quotations?${params.toString()}`)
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

  function downloadPdf(quote: Quotation) {
    // Direct link downloads the file with the session cookie attached.
    const anchor = document.createElement('a')
    anchor.href = `/api/admin/quotations/${quote.id}/pdf`
    anchor.download = `${quote.id}.pdf`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    toast('info', `Downloading ${quote.id}.pdf`)
  }

  return (
    <>
      <PageHeader
        title="Quotations"
        subtitle="All quotations, drafts and customer responses. Open a requirement to create or edit a quotation."
      />
      <div className="toolbar">
        <Input
          className="search-input"
          type="search"
          placeholder="Search by quote ID, title or customer…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search quotations"
        />
        <Select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value)
            setPage(1)
          }}
          aria-label="Filter quotations by status"
        >
          <option value="">All statuses</option>
          {QUOTATION_STATUSES.map((item) => (
            <option key={item} value={item}>
              {QUOTATION_STATUS_LABELS[item]}
            </option>
          ))}
        </Select>
        <span className="toolbar-count">
          {total} quotation{total === 1 ? '' : 's'}
        </span>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      {loading ? (
        <LoadingBlock text="Loading quotations…" />
      ) : items.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="wallet"
            title="No quotations found"
            text="Open a requirement and use “Send quotation” to create one."
            action={
              <Link to="/admin/requirements" className="btn btn-primary">
                Open requirements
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
                  <th>Quotation ID</th>
                  <th>Customer</th>
                  <th>Project</th>
                  <th>Cost</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((quote) => (
                  <tr key={quote.id}>
                    <td>
                      <span className="code-chip">{quote.id}</span>
                    </td>
                    <td>
                      <div>{quote.customerName}</div>
                      <div className="cell-sub">{quote.customerEmail}</div>
                    </td>
                    <td>
                      <div>{quote.title}</div>
                      <div className="cell-sub">{quote.requirementId}</div>
                    </td>
                    <td className="nowrap">
                      <strong>{formatINR(quote.cost)}</strong>
                      <div className="cell-sub">{quote.timeline}</div>
                    </td>
                    <td>
                      <QuotationBadge status={quote.status} />
                    </td>
                    <td className="nowrap">{formatDate(quote.updatedAt)}</td>
                    <td>
                      <div className="table-actions">
                        <Link
                          to={`/admin/requirements/${quote.requirementId}`}
                          className="btn btn-secondary btn-sm"
                        >
                          Open
                        </Link>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => downloadPdf(quote)}
                          aria-label={`Download ${quote.id} as PDF`}
                        >
                          <Icon name="download" size={15} /> PDF
                        </button>
                      </div>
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

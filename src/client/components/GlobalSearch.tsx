import { useEffect, useRef, useState } from 'react'
import type { SearchResults } from '../../shared/types'
import { api } from '../api'
import { navigate } from '../router'
import { Icon, type IconName } from './icons'

type Item = {
  key: string
  label: string
  sub: string
  to: string
  icon: IconName
}

export function GlobalSearch({ role }: { role: 'customer' | 'admin' }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResults | null>(null)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const term = query.trim()
    if (term.length < 2) {
      setResults(null)
      setOpen(false)
      setLoading(false)
      return
    }
    let live = true
    setLoading(true)
    const timer = window.setTimeout(() => {
      const url =
        role === 'admin'
          ? `/api/admin/search?q=${encodeURIComponent(term)}`
          : `/api/app/search?q=${encodeURIComponent(term)}`
      api<SearchResults>(url)
        .then((data) => {
          if (live) {
            setResults(data)
            setOpen(true)
          }
        })
        .catch(() => {
          if (live) setResults(null)
        })
        .finally(() => {
          if (live) setLoading(false)
        })
    }, 250)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [query, role])

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const items: Item[] = []
  if (results) {
    for (const r of results.requirements) {
      items.push({
        key: `r-${r.id}`,
        label: r.title,
        sub: `${r.id} · ${r.customerName || r.category}`,
        to: role === 'admin' ? `/admin/requirements/${r.id}` : `/app/requirements/${r.id}`,
        icon: 'clipboard',
      })
    }
    for (const p of results.projects) {
      items.push({
        key: `p-${p.id}`,
        label: p.title,
        sub: `${p.id} · ${p.customerName || p.category}`,
        to: role === 'admin' ? `/admin/projects/${p.id}` : `/app/projects/${p.id}`,
        icon: 'folder',
      })
    }
    for (const c of results.customers || []) {
      items.push({
        key: `c-${c.id}`,
        label: c.fullName,
        sub: c.email,
        to: `/admin/customers/${c.id}`,
        icon: 'user',
      })
    }
    for (const q of results.quotations || []) {
      items.push({
        key: `q-${q.id}`,
        label: `${q.id} · ${q.title}`,
        sub: `${q.customerName || ''} · ${q.status.replace('_', ' ')}`,
        to:
          role === 'admin' ? `/admin/requirements/${q.requirementId}` : '/app/quotations',
        icon: 'wallet',
      })
    }
  }

  function go(to: string) {
    setOpen(false)
    setQuery('')
    setResults(null)
    navigate(to)
  }

  return (
    <div className="search" ref={boxRef}>
      <span className="search-icon" aria-hidden="true">
        <Icon name="search" size={17} />
      </span>
      <input
        className="input search-input"
        type="search"
        placeholder={
          role === 'admin'
            ? 'Search requirements, projects, customers…'
            : 'Search your requests, projects, quotes…'
        }
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => {
          if (results) setOpen(true)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false)
            event.currentTarget.blur()
          }
          if (event.key === 'Enter' && items[0]) go(items[0].to)
        }}
        aria-label="Global search"
      />
      {query.trim().length >= 2 && open && (
        <div className="search-results">
          {loading && !results ? (
            <div className="search-empty">Searching…</div>
          ) : items.length === 0 ? (
            <div className="search-empty">No matches for “{query.trim()}”.</div>
          ) : (
            items.map((item) => (
              <button
                type="button"
                key={item.key}
                className="search-item"
                onClick={() => go(item.to)}
              >
                <span className="search-item-icon">
                  <Icon name={item.icon} size={16} />
                </span>
                <span className="search-item-text">
                  <strong>{item.label}</strong>
                  <small>{item.sub}</small>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

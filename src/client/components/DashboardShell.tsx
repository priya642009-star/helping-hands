import { useEffect, useState, type ReactNode } from 'react'
import type { Thread } from '../../shared/types'
import { api, initials } from '../api'
import { Link } from '../router'
import { useSession } from '../session'
import { GlobalSearch } from './GlobalSearch'
import { Icon, type IconName } from './icons'
import { Logo } from './ui'

export type NavItem = {
  to: string
  label: string
  icon: IconName
  exact?: boolean
  badgeKey?: 'messages' | 'notifications'
}

export function DashboardShell({
  role,
  nav,
  path,
  onLogout,
  children,
}: {
  role: 'customer' | 'admin'
  nav: NavItem[]
  path: string
  onLogout: () => void
  children: ReactNode
}) {
  const { info } = useSession()
  const user = info?.user
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [badges, setBadges] = useState({ messages: 0, notifications: 0 })

  useEffect(() => {
    setSidebarOpen(false)
  }, [path])

  useEffect(() => {
    let live = true
    const load = async () => {
      try {
        const notifications = await api<{ unread: number }>('/api/notifications')
        let messages = 0
        if (role === 'customer') {
          const overview = await api<{ unreadMessages: number }>('/api/app/overview')
          messages = overview.unreadMessages
        } else {
          const threads = await api<{ threads: Thread[] }>('/api/admin/threads')
          messages = threads.threads.reduce((sum, thread) => sum + thread.unread, 0)
        }
        if (live) setBadges({ messages, notifications: notifications.unread })
      } catch {
        // Badges are non-critical; ignore temporary failures.
      }
    }
    void load()
    const timer = window.setInterval(load, 25000)
    window.addEventListener('hh:refresh-badges', load)
    return () => {
      live = false
      window.clearInterval(timer)
      window.removeEventListener('hh:refresh-badges', load)
    }
  }, [role, path])

  const activeItem = [...nav]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) =>
      item.exact ? path === item.to : path === item.to || path.startsWith(`${item.to}/`),
    )
  const pageLabel = activeItem?.label || (role === 'admin' ? 'Admin' : 'Dashboard')

  return (
    <div className="shell">
      {sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
      )}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="side-head">
          <Link to={role === 'admin' ? '/admin' : '/app'} className="side-brand">
            <Logo />
          </Link>
          <span className="side-role">
            {role === 'admin' ? 'Admin Console' : 'Customer Portal'}
          </span>
        </div>
        {role === 'customer' && (
          <Link to="/app/requirements/new" className="btn btn-primary btn-block">
            <Icon name="plus" size={17} /> New Requirement
          </Link>
        )}
        <nav className="side-nav" aria-label="Dashboard navigation">
          {nav.map((item) => {
            const badge = item.badgeKey ? badges[item.badgeKey] : 0
            const active = activeItem?.to === item.to
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`side-link ${active ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon name={item.icon} size={19} />
                <span>{item.label}</span>
                {badge > 0 && (
                  <span className="side-badge">{badge > 99 ? '99+' : badge}</span>
                )}
              </Link>
            )
          })}
        </nav>
        <div className="side-foot">
          <div className="side-user">
            <span className="avatar">{initials(user?.fullName || '')}</span>
            <div className="side-user-info">
              <strong>{user?.fullName}</strong>
              <span>{user?.email}</span>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={onLogout}
              aria-label="Sign out"
              title="Sign out"
            >
              <Icon name="logOut" size={18} />
            </button>
          </div>
        </div>
      </aside>
      <div className="shell-main">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn menu-btn"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Icon name="menu" />
          </button>
          <span className="topbar-page">{pageLabel}</span>
          <GlobalSearch role={role} />
          <Link
            to={role === 'admin' ? '/admin/notifications' : '/app/notifications'}
            className="icon-btn bell-btn"
            aria-label={
              badges.notifications
                ? `Notifications, ${badges.notifications} unread`
                : 'Notifications'
            }
          >
            <Icon name="bell" size={19} />
            {badges.notifications > 0 && (
              <span className="dot-badge">
                {badges.notifications > 9 ? '9+' : badges.notifications}
              </span>
            )}
          </Link>
          <span className="user-chip">
            <span className="avatar">{initials(user?.fullName || '')}</span>
            <span className="user-chip-name">{user?.fullName}</span>
          </span>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  )
}

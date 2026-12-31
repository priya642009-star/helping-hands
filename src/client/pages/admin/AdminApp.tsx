import { api } from '../../api'
import { DashboardShell, type NavItem } from '../../components/DashboardShell'
import { NotificationsPage } from '../../components/NotificationsPage'
import { EmptyState, useToast } from '../../components/ui'
import { Link, navigate, type Location } from '../../router'
import { useSession } from '../../session'
import { AdminCustomerDetailPage, AdminCustomersPage } from './Customers'
import { AdminMessagesPage } from './Messages'
import { AdminOverviewPage } from './Overview'
import {
  AdminProjectWorkspacePage,
  AdminProjectsPage,
} from './Projects'
import {
  AdminRequirementDetailPage,
  AdminRequirementsPage,
} from './Requirements'
import { AdminQuotationsPage } from './Quotations'

const NAV: NavItem[] = [
  { to: '/admin', label: 'Overview', icon: 'chart', exact: true },
  { to: '/admin/requirements', label: 'Requirements', icon: 'clipboard' },
  { to: '/admin/quotations', label: 'Quotations', icon: 'wallet' },
  { to: '/admin/projects', label: 'Projects', icon: 'folder' },
  { to: '/admin/customers', label: 'Customers', icon: 'users' },
  { to: '/admin/messages', label: 'Messages', icon: 'message', badgeKey: 'messages' },
  {
    to: '/admin/notifications',
    label: 'Notifications',
    icon: 'bell',
    badgeKey: 'notifications',
  },
]

export function AdminApp({ location }: { location: Location }) {
  const { refresh } = useSession()
  const { toast } = useToast()
  const path = location.pathname

  async function logout() {
    try {
      await api('/api/auth/logout', { method: 'POST' })
    } catch {
      // Clear the local session state even if the request failed.
    }
    await refresh()
    toast('success', 'You have been signed out.')
    navigate('/', { replace: true })
  }

  let page: React.ReactNode
  const requirementMatch = path.match(/^\/admin\/requirements\/([^/]+)$/)
  const projectMatch = path.match(/^\/admin\/projects\/([^/]+)$/)
  const customerMatch = path.match(/^\/admin\/customers\/([^/]+)$/)

  if (path === '/admin' || path === '/admin/') {
    page = <AdminOverviewPage />
  } else if (path === '/admin/requirements') {
    page = <AdminRequirementsPage />
  } else if (requirementMatch) {
    page = (
      <AdminRequirementDetailPage
        key={requirementMatch[1]}
        id={decodeURIComponent(requirementMatch[1]!)}
      />
    )
  } else if (path === '/admin/quotations') {
    page = <AdminQuotationsPage />
  } else if (path === '/admin/projects') {
    page = <AdminProjectsPage location={location} />
  } else if (projectMatch) {
    page = (
      <AdminProjectWorkspacePage
        key={projectMatch[1]}
        id={decodeURIComponent(projectMatch[1]!)}
      />
    )
  } else if (path === '/admin/customers') {
    page = <AdminCustomersPage />
  } else if (customerMatch) {
    page = (
      <AdminCustomerDetailPage
        key={customerMatch[1]}
        id={decodeURIComponent(customerMatch[1]!)}
      />
    )
  } else if (path === '/admin/messages') {
    page = <AdminMessagesPage location={location} />
  } else if (path === '/admin/notifications') {
    page = <NotificationsPage />
  } else {
    page = (
      <div className="panel">
        <EmptyState
          icon="search"
          title="Page not found"
          text="That admin page does not exist."
          action={
            <Link to="/admin" className="btn btn-primary">
              Back to overview
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <DashboardShell role="admin" nav={NAV} path={path} onLogout={() => void logout()}>
      {page}
    </DashboardShell>
  )
}

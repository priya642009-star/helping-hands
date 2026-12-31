import { api } from '../../api'
import { DashboardShell, type NavItem } from '../../components/DashboardShell'
import { NotificationsPage } from '../../components/NotificationsPage'
import { EmptyState, useToast } from '../../components/ui'
import { navigate, Link, type Location } from '../../router'
import { useSession } from '../../session'
import { CustomerMessagesPage } from './Messages'
import { CustomerOverviewPage } from './Overview'
import { CustomerProfilePage } from './Profile'
import {
  CustomerProjectDetailPage,
  CustomerProjectsPage,
} from './Projects'
import {
  CustomerQuotationsPage,
  CustomerRequirementDetailPage,
  CustomerRequirementFormPage,
  CustomerRequirementsPage,
} from './Requirements'

const NAV: NavItem[] = [
  { to: '/app', label: 'Overview', icon: 'home', exact: true },
  { to: '/app/requirements', label: 'My Requirements', icon: 'clipboard' },
  { to: '/app/quotations', label: 'Quotations', icon: 'wallet' },
  { to: '/app/projects', label: 'My Projects', icon: 'folder' },
  { to: '/app/messages', label: 'Messages', icon: 'message', badgeKey: 'messages' },
  {
    to: '/app/notifications',
    label: 'Notifications',
    icon: 'bell',
    badgeKey: 'notifications',
  },
  { to: '/app/profile', label: 'Profile', icon: 'user' },
]

export function CustomerApp({ location }: { location: Location }) {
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
  const editMatch = path.match(/^\/app\/requirements\/([^/]+)\/edit$/)
  const requirementMatch = path.match(/^\/app\/requirements\/([^/]+)$/)
  const projectMatch = path.match(/^\/app\/projects\/([^/]+)$/)

  if (path === '/app' || path === '/app/') {
    page = <CustomerOverviewPage />
  } else if (path === '/app/requirements') {
    page = <CustomerRequirementsPage />
  } else if (path === '/app/requirements/new') {
    page = <CustomerRequirementFormPage id={null} location={location} />
  } else if (editMatch) {
    page = (
      <CustomerRequirementFormPage
        key={editMatch[1]}
        id={decodeURIComponent(editMatch[1]!)}
        location={location}
      />
    )
  } else if (requirementMatch) {
    page = (
      <CustomerRequirementDetailPage
        key={requirementMatch[1]}
        id={decodeURIComponent(requirementMatch[1]!)}
      />
    )
  } else if (path === '/app/quotations') {
    page = <CustomerQuotationsPage />
  } else if (path === '/app/projects') {
    page = <CustomerProjectsPage location={location} />
  } else if (projectMatch) {
    page = (
      <CustomerProjectDetailPage
        key={projectMatch[1]}
        id={decodeURIComponent(projectMatch[1]!)}
      />
    )
  } else if (path === '/app/messages') {
    page = <CustomerMessagesPage location={location} />
  } else if (path === '/app/notifications') {
    page = <NotificationsPage />
  } else if (path === '/app/profile') {
    page = <CustomerProfilePage />
  } else {
    page = (
      <div className="panel">
        <EmptyState
          icon="search"
          title="Page not found"
          text="That dashboard page does not exist."
          action={
            <Link to="/app" className="btn btn-primary">
              Back to overview
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <DashboardShell role="customer" nav={NAV} path={path} onLogout={() => void logout()}>
      {page}
    </DashboardShell>
  )
}

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { SessionInfo, SessionUser } from '../shared/types'
import { api, errorMessage } from './api'
import { Logo, ToastProvider } from './components/ui'
import { ContactPage } from './pages/Contact'
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/Auth'
import { LandingPage } from './pages/Landing'
import { AdminApp } from './pages/admin/AdminApp'
import { CustomerApp } from './pages/customer/CustomerApp'
import { Link, navigate, useLocation, type Location } from './router'
import { SessionContext } from './session'
import './style.css'

const emptySession: SessionInfo = {
  user: null,
  database: false,
  local: false,
  emailConfigured: false,
  defaultAdmin: false,
}

function FullPageLoader({ text }: { text: string }) {
  return (
    <div className="page-loader" role="status">
      <span className="spinner spinner-lg" />
      <span>{text}</span>
    </div>
  )
}

function AuthGate({ loading, portal }: { loading: boolean; portal: 'customer' | 'admin' }) {
  const target = portal === 'admin' ? '/admin/login' : '/login'
  useEffect(() => {
    if (!loading) navigate(target, { replace: true })
  }, [loading, target])
  return (
    <FullPageLoader
      text={loading ? 'Checking your session…' : 'Redirecting to sign in…'}
    />
  )
}

function RoleNotice({
  title,
  text,
  primaryLabel,
  primaryTo,
  secondaryLabel,
  secondaryTo,
}: {
  title: string
  text: string
  primaryLabel: string
  primaryTo: string
  secondaryLabel: string
  secondaryTo: string
}) {
  return (
    <div className="page-message">
      <div className="panel page-message-card">
        <Link to="/" className="brand-link" aria-label="Helping Hands home">
          <Logo />
        </Link>
        <h1>{title}</h1>
        <p>{text}</p>
        <div className="page-actions page-actions-center">
          <Link to={primaryTo} className="btn btn-primary">
            {primaryLabel}
          </Link>
          <Link to={secondaryTo} className="btn btn-secondary">
            {secondaryLabel}
          </Link>
        </div>
      </div>
    </div>
  )
}

function NotFoundPage() {
  return (
    <div className="page-message">
      <div className="panel page-message-card">
        <Link to="/" className="brand-link" aria-label="Helping Hands home">
          <Logo />
        </Link>
        <span className="code-chip">404</span>
        <h1>Page not found</h1>
        <p>The page you are looking for does not exist or has moved.</p>
        <div className="page-actions page-actions-center">
          <Link to="/" className="btn btn-primary">
            Back to home
          </Link>
          <Link to="/contact" className="btn btn-secondary">
            Contact support
          </Link>
        </div>
      </div>
    </div>
  )
}

function App() {
  const location: Location = useLocation()
  const [info, setInfo] = useState<SessionInfo | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async (): Promise<SessionInfo | null> => {
    try {
      const data = await api<SessionInfo>('/api/session')
      setInfo(data)
      return data
    } catch (error) {
      console.error('Session check failed:', errorMessage(error))
      setInfo(emptySession)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  const setUser = useCallback((user: SessionUser | null) => {
    setInfo((previous) => (previous ? { ...previous, user } : previous))
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const path = location.pathname
  let content: ReactNode

  if (path === '/') {
    content = <LandingPage />
  } else if (path === '/contact') {
    content = <ContactPage />
  } else if (path === '/login') {
    content = <LoginPage portal="customer" />
  } else if (path === '/admin/login') {
    content = <LoginPage portal="admin" />
  } else if (path === '/register') {
    content = <RegisterPage />
  } else if (path === '/forgot-password') {
    content = <ForgotPasswordPage />
  } else if (path === '/reset-password') {
    content = <ResetPasswordPage />
  } else if (path === '/app' || path.startsWith('/app/')) {
    if (!info?.user) {
      content = <AuthGate loading={loading} portal="customer" />
    } else if (info.user.role !== 'customer') {
      content = (
        <RoleNotice
          title="This area is for customers"
          text="You are signed in as an administrator. Open the admin console to manage requirements and projects."
          primaryLabel="Open admin console"
          primaryTo="/admin"
          secondaryLabel="Back to home"
          secondaryTo="/"
        />
      )
    } else {
      content = <CustomerApp location={location} />
    }
  } else if (path === '/admin' || path.startsWith('/admin/')) {
    if (!info?.user) {
      content = <AuthGate loading={loading} portal="admin" />
    } else if (info.user.role !== 'admin') {
      content = (
        <RoleNotice
          title="Admin access required"
          text="This area is for administrators only. Sign in with an administrator account, or return to your customer dashboard."
          primaryLabel="Admin sign in"
          primaryTo="/admin/login"
          secondaryLabel="Go to my dashboard"
          secondaryTo="/app"
        />
      )
    } else {
      content = <AdminApp location={location} />
    }
  } else {
    content = <NotFoundPage />
  }

  return (
    <SessionContext.Provider value={{ info, loading, refresh, setUser }}>
      <ToastProvider>
        {info && info.database === false && !loading ? (
          <div className="db-warning">
            The database is not configured. Sign in and data features are
            unavailable until the site owner connects storage.
          </div>
        ) : null}
        {content}
      </ToastProvider>
    </SessionContext.Provider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)

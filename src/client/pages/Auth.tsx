import { useEffect, useState, type ReactNode } from 'react'
import { DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_PASSWORD } from '../../shared/types'
import { api, errorMessage } from '../api'
import { Icon } from '../components/icons'
import {
  Button,
  Field,
  Input,
  Logo,
  Notice,
  useToast,
} from '../components/ui'
import { Link, navigate } from '../router'
import { useSession } from '../session'

function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: ReactNode
}) {
  return (
    <div className="auth-page">
      <aside className="auth-side">
        <Link to="/" className="auth-brand" aria-label="Helping Hands home">
          <Logo />
        </Link>
        <div className="auth-side-content">
          <span className="eyebrow">
            <Icon name="sparkles" size={14} /> Helping Hands platform
          </span>
          <h2>From idea to delivered product, in one place.</h2>
          <p>
            Submit your requirement, approve the quotation and follow every step of
            development from your dashboard.
          </p>
          <ul className="auth-points">
            <li>
              <Icon name="checkCircle" size={18} /> Submit requirements for any digital
              service
            </li>
            <li>
              <Icon name="checkCircle" size={18} /> Receive clear quotations in INR
            </li>
            <li>
              <Icon name="checkCircle" size={18} /> Track milestones and download
              deliverables
            </li>
          </ul>
        </div>
        <p className="auth-side-foot">
          © {new Date().getFullYear()} Helping Hands. All rights reserved.
        </p>
      </aside>
      <main className="auth-main">
        <div className="auth-mobile-brand">
          <Link to="/" aria-label="Helping Hands home">
            <Logo />
          </Link>
        </div>
        <div className="auth-card">
          <h1>{title}</h1>
          <p className="auth-sub">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  )
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function LoginPage({ portal }: { portal: 'customer' | 'admin' }) {
  const { info, refresh } = useSession()
  const { toast } = useToast()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const target = portal === 'admin' ? '/admin' : '/app'

  useEffect(() => {
    const user = info?.user
    if (!user) return
    if (portal === 'admin' && user.role === 'admin') navigate('/admin', { replace: true })
    if (portal === 'customer' && user.role === 'customer') navigate('/app', { replace: true })
  }, [info, portal])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (!emailPattern.test(email.trim())) next.email = 'Enter a valid email address.'
    if (!password) next.password = 'Enter your password.'
    setErrors(next)
    if (Object.keys(next).length) return
    setBusy(true)
    try {
      const result = await api<{ user: { role: string } }>('/api/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password, portal },
      })
      await refresh()
      toast('success', `Welcome back${portal === 'admin' ? ', administrator' : ''}!`)
      navigate(result.user.role === 'admin' ? '/admin' : '/app', { replace: true })
    } catch (error) {
      toast('error', errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title={portal === 'admin' ? 'Admin sign in' : 'Welcome back'}
      subtitle={
        portal === 'admin'
          ? 'Sign in with your administrator account to manage Helping Hands.'
          : 'Sign in to view your requirements, quotations and projects.'
      }
    >
      {portal === 'admin' && info?.defaultAdmin && (
        <Notice tone="info">
          <strong>Local preview admin</strong>
          <br />
          {DEFAULT_ADMIN_EMAIL} / {DEFAULT_ADMIN_PASSWORD}
          <br />
          This account exists only on this local device.
        </Notice>
      )}
      {portal === 'admin' && !info?.defaultAdmin && info?.local && (
        <Notice tone="warn">
          No default admin is active on this device. Use the administrator account
          configured by the site owner.
        </Notice>
      )}
      <form className="auth-form" onSubmit={submit} noValidate>
        <Field label="Email address" required error={errors.email}>
          <Input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={portal === 'admin' ? 'admin@yourcompany.com' : 'you@example.com'}
            autoComplete="email"
            maxLength={254}
          />
        </Field>
        <Field label="Password" required error={errors.password}>
          <div className="password-wrap">
            <Input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              maxLength={100}
            />
            <button
              type="button"
              className="link-btn password-toggle"
              onClick={() => setShowPassword((value) => !value)}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </Field>
        {portal === 'customer' && (
          <div className="auth-row-right">
            <Link to="/forgot-password" className="inline-link">
              Forgot password?
            </Link>
          </div>
        )}
        <Button type="submit" loading={busy} block size="lg">
          Sign in <Icon name="arrowRight" size={17} />
        </Button>
      </form>
      {portal === 'customer' ? (
        <div className="auth-alt">
          <p>
            New to Helping Hands? <Link to="/register" className="inline-link">Create an account</Link>
          </p>
          <p>
            Are you an administrator?{' '}
            <Link to="/admin/login" className="inline-link">
              Admin sign in
            </Link>
          </p>
        </div>
      ) : (
        <div className="auth-alt">
          <p>
            Customer account? <Link to="/login" className="inline-link">Customer sign in</Link>
          </p>
        </div>
      )}
      <p className="auth-back">
        <Link to="/" className="inline-link">
          <Icon name="arrowLeft" size={14} /> Back to home
        </Link>
      </p>
    </AuthLayout>
  )
}

export function RegisterPage() {
  const { info, refresh } = useSession()
  const { toast } = useToast()
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  })
  const [showPasswords, setShowPasswords] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (info?.user) {
      navigate(info.user.role === 'admin' ? '/admin' : '/app', { replace: true })
    }
  }, [info])

  function update(key: keyof typeof form, value: string) {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => ({ ...previous, [key]: '' }))
  }

  function validate(): boolean {
    const next: Record<string, string> = {}
    if (form.fullName.trim().length < 2) next.fullName = 'Enter your full name.'
    if (!emailPattern.test(form.email.trim())) next.email = 'Enter a valid email address.'
    const digits = form.phone.replace(/\D/g, '')
    if (digits.length < 7 || digits.length > 15) {
      next.phone = 'Enter a valid phone number (7 to 15 digits).'
    }
    if (form.password.length < 8) next.password = 'Use at least 8 characters.'
    else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
      next.password = 'Include at least one letter and one number.'
    }
    if (form.confirmPassword !== form.password) {
      next.confirmPassword = 'Passwords do not match.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy || !validate()) return
    setBusy(true)
    try {
      await api('/api/auth/register', { method: 'POST', body: form })
      const next = new URLSearchParams(window.location.search).get('next')
      await refresh()
      toast('success', 'Your account is ready. Welcome to Helping Hands!')
      navigate(next && next.startsWith('/app') ? next : '/app', { replace: true })
    } catch (error) {
      toast('error', errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Register as a customer to submit requirements and receive quotations."
    >
      <form className="auth-form" onSubmit={submit} noValidate>
        <Field label="Full name" required error={errors.fullName}>
          <Input
            value={form.fullName}
            onChange={(event) => update('fullName', event.target.value)}
            placeholder="Your full name"
            autoComplete="name"
            maxLength={80}
          />
        </Field>
        <div className="form-grid">
          <Field label="Email address" required error={errors.email}>
            <Input
              type="email"
              value={form.email}
              onChange={(event) => update('email', event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              maxLength={254}
            />
          </Field>
          <Field label="Phone number" required error={errors.phone}>
            <Input
              value={form.phone}
              onChange={(event) => update('phone', event.target.value)}
              placeholder="98765 43210"
              autoComplete="tel"
              maxLength={20}
            />
          </Field>
          <Field
            label="Password"
            required
            error={errors.password}
            hint="At least 8 characters with a letter and a number."
          >
            <Input
              type={showPasswords ? 'text' : 'password'}
              value={form.password}
              onChange={(event) => update('password', event.target.value)}
              placeholder="Create a password"
              autoComplete="new-password"
              maxLength={100}
            />
          </Field>
          <Field label="Confirm password" required error={errors.confirmPassword}>
            <Input
              type={showPasswords ? 'text' : 'password'}
              value={form.confirmPassword}
              onChange={(event) => update('confirmPassword', event.target.value)}
              placeholder="Repeat your password"
              autoComplete="new-password"
              maxLength={100}
            />
          </Field>
        </div>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={showPasswords}
            onChange={(event) => setShowPasswords(event.target.checked)}
          />
          <span>Show passwords</span>
        </label>
        <Button type="submit" loading={busy} block size="lg">
          Create account <Icon name="arrowRight" size={17} />
        </Button>
      </form>
      <div className="auth-alt">
        <p>
          Already have an account?{' '}
          <Link to="/login" className="inline-link">
            Sign in
          </Link>
        </p>
      </div>
      <p className="auth-back">
        <Link to="/" className="inline-link">
          <Icon name="arrowLeft" size={14} /> Back to home
        </Link>
      </p>
    </AuthLayout>
  )
}

export function ForgotPasswordPage() {
  const { toast } = useToast()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{
    message: string
    resetUrl?: string
    emailSent: boolean
  } | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!emailPattern.test(email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const data = await api<{
        message: string
        resetUrl?: string
        emailSent: boolean
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: email.trim() },
      })
      setResult(data)
      toast('success', 'Password reset request received.')
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your account email and we will create a secure reset link."
    >
      {result ? (
        <div className="auth-result">
          <Notice tone={result.emailSent ? 'success' : 'info'}>{result.message}</Notice>
          {result.resetUrl && (
            <>
              <p className="dialog-text">
                Email delivery is not configured on this server, so use this link
                directly. It is valid for 30 minutes.
              </p>
              <a href={result.resetUrl} className="btn btn-primary btn-block">
                Open password reset link <Icon name="arrowRight" size={16} />
              </a>
            </>
          )}
          <div className="auth-alt">
            <p>
              <Link to="/login" className="inline-link">
                Back to sign in
              </Link>
            </p>
          </div>
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit} noValidate>
          <Field label="Email address" required error={error}>
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              maxLength={254}
            />
          </Field>
          <Button type="submit" loading={busy} block size="lg">
            Send reset link
          </Button>
        </form>
      )}
      <p className="auth-back">
        <Link to="/login" className="inline-link">
          <Icon name="arrowLeft" size={14} /> Back to sign in
        </Link>
      </p>
    </AuthLayout>
  )
}

export function ResetPasswordPage() {
  const { toast } = useToast()
  const token = new URLSearchParams(window.location.search).get('token') || ''
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (password.length < 8) next.password = 'Use at least 8 characters.'
    else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      next.password = 'Include at least one letter and one number.'
    }
    if (confirmPassword !== password) next.confirmPassword = 'Passwords do not match.'
    setErrors(next)
    if (Object.keys(next).length) return
    setBusy(true)
    try {
      await api('/api/auth/reset-password', {
        method: 'POST',
        body: { token, password, confirmPassword },
      })
      setDone(true)
      toast('success', 'Your password was updated. You can now sign in.')
    } catch (error) {
      toast('error', errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password with at least 8 characters, a letter and a number."
    >
      {!token ? (
        <div className="auth-result">
          <Notice tone="error">
            This reset link has no token. Open the full link from your email or create
            a new reset request.
          </Notice>
          <Link to="/forgot-password" className="btn btn-primary btn-block">
            Request a new reset link
          </Link>
        </div>
      ) : done ? (
        <div className="auth-result">
          <Notice tone="success">
            Password updated. You can now sign in with your new password.
          </Notice>
          <Link to="/login" className="btn btn-primary btn-block">
            Go to sign in <Icon name="arrowRight" size={16} />
          </Link>
        </div>
      ) : (
        <form className="auth-form" onSubmit={submit} noValidate>
          <Field label="New password" required error={errors.password}>
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="New password"
              autoComplete="new-password"
              maxLength={100}
            />
          </Field>
          <Field label="Confirm new password" required error={errors.confirmPassword}>
            <Input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Repeat new password"
              autoComplete="new-password"
              maxLength={100}
            />
          </Field>
          <Button type="submit" loading={busy} block size="lg">
            Update password
          </Button>
        </form>
      )}
      <p className="auth-back">
        <Link to="/login" className="inline-link">
          <Icon name="arrowLeft" size={14} /> Back to sign in
        </Link>
      </p>
    </AuthLayout>
  )
}

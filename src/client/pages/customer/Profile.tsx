import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { formatDate } from '../../../shared/format'
import { api, errorMessage } from '../../api'
import {
  Button,
  Field,
  Input,
  LoadingBlock,
  Notice,
  PageHeader,
  Textarea,
  useToast,
} from '../../components/ui'
import { useSession } from '../../session'

type Profile = {
  fullName: string
  email: string
  phone: string
  company: string
  city: string
  country: string
  bio: string
  joinedAt: number
}

export function CustomerProfilePage() {
  const { refresh } = useSession()
  const { toast } = useToast()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [passwordError, setPasswordError] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const data = await api<{ profile: Profile }>('/api/app/profile')
      setProfile(data.profile)
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function update<K extends keyof Profile>(key: K, value: Profile[K]) {
    setProfile((previous) => (previous ? { ...previous, [key]: value } : previous))
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault()
    if (!profile || busy) return
    if (profile.fullName.trim().length < 2) {
      toast('error', 'Enter your full name.')
      return
    }
    setBusy(true)
    try {
      const data = await api<{ profile: Profile }>('/api/app/profile', {
        method: 'PATCH',
        body: {
          fullName: profile.fullName,
          phone: profile.phone,
          company: profile.company,
          city: profile.city,
          country: profile.country,
          bio: profile.bio,
        },
      })
      setProfile(data.profile)
      await refresh()
      toast('success', 'Your profile was updated.')
    } catch (err) {
      toast('error', errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault()
    if (passwordBusy) return
    setPasswordError('')
    if (!passwords.currentPassword) {
      setPasswordError('Enter your current password.')
      return
    }
    if (passwords.newPassword.length < 8) {
      setPasswordError('The new password must be at least 8 characters.')
      return
    }
    if (!/[A-Za-z]/.test(passwords.newPassword) || !/\d/.test(passwords.newPassword)) {
      setPasswordError('The new password must include a letter and a number.')
      return
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordError('New passwords do not match.')
      return
    }
    setPasswordBusy(true)
    try {
      await api('/api/app/profile/password', {
        method: 'POST',
        body: passwords,
      })
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' })
      toast('success', 'Your password was changed. Other sessions were signed out.')
    } catch (err) {
      setPasswordError(errorMessage(err))
    } finally {
      setPasswordBusy(false)
    }
  }

  if (loading) return <LoadingBlock text="Loading your profile…" />
  if (error || !profile) {
    return (
      <>
        <PageHeader title="Profile" />
        <Notice tone="error">{error || 'Could not load your profile.'}</Notice>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Profile"
        subtitle="Keep your contact details up to date so we can reach you about your projects."
      />
      <div className="workspace-grid">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Personal information</h2>
            <span className="list-sub">Member since {formatDate(profile.joinedAt)}</span>
          </div>
          <form className="form-grid" onSubmit={saveProfile} noValidate>
            <Field label="Full name" required>
              <Input
                value={profile.fullName}
                onChange={(event) => update('fullName', event.target.value)}
                maxLength={80}
                autoComplete="name"
              />
            </Field>
            <Field label="Email address" hint="Your email is used to sign in and cannot be changed here.">
              <Input value={profile.email} disabled />
            </Field>
            <Field label="Phone number">
              <Input
                value={profile.phone}
                onChange={(event) => update('phone', event.target.value)}
                maxLength={20}
                autoComplete="tel"
              />
            </Field>
            <Field label="Company or business name">
              <Input
                value={profile.company}
                onChange={(event) => update('company', event.target.value)}
                maxLength={120}
              />
            </Field>
            <Field label="City">
              <Input
                value={profile.city}
                onChange={(event) => update('city', event.target.value)}
                maxLength={80}
              />
            </Field>
            <Field label="Country">
              <Input
                value={profile.country}
                onChange={(event) => update('country', event.target.value)}
                maxLength={80}
              />
            </Field>
            <Field label="About you" className="span-2" hint="Optional. Helps us understand your business.">
              <Textarea
                value={profile.bio}
                onChange={(event) => update('bio', event.target.value)}
                rows={3}
                maxLength={1000}
              />
            </Field>
            <div className="span-2 form-actions">
              <Button type="submit" loading={busy}>
                Save changes
              </Button>
            </div>
          </form>
        </section>

        <section className="panel">
          <h2 className="panel-title">Change password</h2>
          <p className="panel-sub">
            For your security, changing your password signs out your other sessions.
          </p>
          {passwordError && <Notice tone="error">{passwordError}</Notice>}
          <form className="auth-form" onSubmit={changePassword} noValidate>
            <Field label="Current password" required>
              <Input
                type="password"
                value={passwords.currentPassword}
                onChange={(event) =>
                  setPasswords((p) => ({ ...p, currentPassword: event.target.value }))
                }
                autoComplete="current-password"
                maxLength={100}
              />
            </Field>
            <Field
              label="New password"
              required
              hint="At least 8 characters with a letter and a number."
            >
              <Input
                type="password"
                value={passwords.newPassword}
                onChange={(event) =>
                  setPasswords((p) => ({ ...p, newPassword: event.target.value }))
                }
                autoComplete="new-password"
                maxLength={100}
              />
            </Field>
            <Field label="Confirm new password" required>
              <Input
                type="password"
                value={passwords.confirmPassword}
                onChange={(event) =>
                  setPasswords((p) => ({ ...p, confirmPassword: event.target.value }))
                }
                autoComplete="new-password"
                maxLength={100}
              />
            </Field>
            <Button type="submit" loading={passwordBusy} variant="secondary">
              Update password
            </Button>
          </form>
        </section>
      </div>
    </>
  )
}

import { useEffect, useState, type FormEvent } from 'react'
import { api, errorMessage } from '../api'
import { Icon } from '../components/icons'
import {
  Button,
  Field,
  Input,
  Logo,
  Textarea,
  useToast,
} from '../components/ui'
import { Link } from '../router'

const FAQS = [
  {
    q: 'How do I submit a requirement?',
    a: 'Create a free customer account, open your dashboard and choose “New Requirement”. Fill in your project details, budget range and expected delivery date, then submit.',
  },
  {
    q: 'How much does a project cost?',
    a: 'Every project gets a custom quotation in INR. The price depends on features, design needs, integrations and timeline. You can accept the quotation or ask for changes.',
  },
  {
    q: 'What happens after I accept a quotation?',
    a: 'Our team converts your accepted quotation into an active project. You can then track milestones, progress percentage, development notes and deliverables from your dashboard.',
  },
  {
    q: 'Can I message the team during my project?',
    a: 'Yes. Your dashboard has a messaging section with a general conversation and a separate conversation for each project. You can also attach PDF or image files.',
  },
  {
    q: 'What file types can I attach?',
    a: 'You can attach PDF files and images (PNG, JPG, WEBP, GIF) up to 1.2 MB per file. Requirement forms accept up to 4 attachments.',
  },
  {
    q: 'Is my project information private?',
    a: 'Yes. Customer accounts are protected with hashed passwords and secure sessions. You can only access your own requirements, quotations, projects and conversations.',
  },
]

export function ContactPage() {
  const { toast } = useToast()
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  useEffect(() => {
    document.title = 'Contact & Support — Helping Hands'
    return () => {
      document.title = 'Helping Hands — Your Vision. Our Code. Your Success.'
    }
  }, [])

  function update(key: keyof typeof form, value: string) {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => ({ ...previous, [key]: '' }))
  }

  function validate(): boolean {
    const next: Record<string, string> = {}
    if (form.name.trim().length < 2) next.name = 'Enter your name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address.'
    }
    if (form.phone.trim()) {
      const digits = form.phone.replace(/\D/g, '')
      if (digits.length < 7 || digits.length > 15) {
        next.phone = 'Enter a valid phone number.'
      }
    }
    if (form.subject.trim().length < 3) next.subject = 'Enter a subject.'
    if (form.message.trim().length < 10) {
      next.message = 'Tell us a little more (at least 10 characters).'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !validate()) return
    setBusy(true)
    try {
      await api('/api/contact', { method: 'POST', body: form })
      setSent(true)
      setForm({ name: '', email: '', phone: '', subject: '', message: '' })
      toast('success', 'Your message was sent. Our team will reply soon.')
    } catch (error) {
      toast('error', errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="site">
      <header className="navbar">
        <div className="container nav-inner">
          <Link to="/" className="brand-link" aria-label="Helping Hands home">
            <Logo />
          </Link>
          <nav className="nav-links" aria-label="Main navigation">
            <Link to="/">Home</Link>
            <Link to="/#services">Services</Link>
            <Link to="/#how">How It Works</Link>
            <Link to="/#pricing">Pricing</Link>
            <Link to="/#about">About Us</Link>
            <Link to="/contact" className="active">
              Contact
            </Link>
          </nav>
          <div className="nav-actions">
            <Link to="/login" className="btn btn-ghost btn-sm">
              Login
            </Link>
            <Link to="/register" className="btn btn-primary btn-sm">
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="contact-page">
        <div className="container">
          <div className="contact-head">
            <span className="eyebrow">
              <Icon name="message" size={14} /> Contact &amp; support
            </span>
            <h1>We are here to help</h1>
            <p>
              Ask a question about a service, get help with an existing project or
              share your idea. Use the form or reach us directly.
            </p>
          </div>

          <div className="contact-grid">
            <section className="panel contact-form-panel" aria-labelledby="contact-form-title">
              <h2 id="contact-form-title" className="panel-title-lg">
                Send us a message
              </h2>
              <p className="panel-sub">
                For general enquiries and support requests. We usually reply within one
                business day.
              </p>
              {sent && (
                <div className="notice notice-success" role="status">
                  <Icon name="checkCircle" size={16} />
                  <div>
                    Thank you! Your message has been received. Our team will contact
                    you soon.
                  </div>
                </div>
              )}
              <form className="form-grid" onSubmit={submit} noValidate>
                <Field label="Full name" required error={errors.name}>
                  <Input
                    value={form.name}
                    onChange={(event) => update('name', event.target.value)}
                    placeholder="Your name"
                    maxLength={80}
                    autoComplete="name"
                  />
                </Field>
                <Field label="Email address" required error={errors.email}>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(event) => update('email', event.target.value)}
                    placeholder="you@example.com"
                    maxLength={254}
                    autoComplete="email"
                  />
                </Field>
                <Field label="Phone number" error={errors.phone} hint="Optional">
                  <Input
                    value={form.phone}
                    onChange={(event) => update('phone', event.target.value)}
                    placeholder="+91 98765 43210"
                    maxLength={20}
                    autoComplete="tel"
                  />
                </Field>
                <Field label="Subject" required error={errors.subject}>
                  <Input
                    value={form.subject}
                    onChange={(event) => update('subject', event.target.value)}
                    placeholder="How can we help?"
                    maxLength={120}
                  />
                </Field>
                <Field
                  label="Message"
                  required
                  error={errors.message}
                  className="span-2"
                >
                  <Textarea
                    value={form.message}
                    onChange={(event) => update('message', event.target.value)}
                    placeholder="Tell us about your question or support request…"
                    rows={5}
                    maxLength={3000}
                  />
                </Field>
                <div className="span-2 form-actions">
                  <Button type="submit" loading={busy} size="lg">
                    <Icon name="send" size={16} /> Send message
                  </Button>
                </div>
              </form>
            </section>

            <aside className="contact-side">
              <div className="contact-info-card">
                <span className="contact-icon">
                  <Icon name="mail" size={20} />
                </span>
                <div>
                  <h3>Email us</h3>
                  <a href="mailto:hello@helpinghands.in">hello@helpinghands.in</a>
                  <p>For quotations, project questions and support.</p>
                </div>
              </div>
              <div className="contact-info-card">
                <span className="contact-icon">
                  <Icon name="phone" size={20} />
                </span>
                <div>
                  <h3>Call or WhatsApp</h3>
                  <a href="tel:+919876543210">+91 98765 43210</a>
                  <p>Monday to Saturday, 10:00 AM to 7:00 PM IST.</p>
                </div>
              </div>
              <div className="contact-info-card">
                <span className="contact-icon">
                  <Icon name="mapPin" size={20} />
                </span>
                <div>
                  <h3>Business information</h3>
                  <p>
                    Helping Hands Digital Services
                    <br />
                    Pune, Maharashtra, India
                    <br />
                    Serving clients across India and worldwide.
                  </p>
                </div>
              </div>
            </aside>
          </div>

          <section className="faq-section" aria-labelledby="faq-title">
            <div className="section-head">
              <span className="eyebrow">FAQ</span>
              <h2 id="faq-title">Frequently asked questions</h2>
            </div>
            <div className="faq-list">
              {FAQS.map((faq, index) => {
                const open = openFaq === index
                return (
                  <div className={`faq-item ${open ? 'open' : ''}`} key={faq.q}>
                    <button
                      type="button"
                      className="faq-question"
                      onClick={() => setOpenFaq(open ? null : index)}
                      aria-expanded={open}
                    >
                      <span>{faq.q}</span>
                      <Icon name="chevronDown" size={18} />
                    </button>
                    {open && <div className="faq-answer">{faq.a}</div>}
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      </main>

      <footer className="footer footer-slim">
        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} Helping Hands. All rights reserved.</span>
          <Link to="/">Back to home</Link>
        </div>
      </footer>
    </div>
  )
}

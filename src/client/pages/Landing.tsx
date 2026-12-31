import { useEffect, useState } from 'react'
import { Link, navigate, scrollToSection, useLocation } from '../router'
import { useSession } from '../session'
import { Icon, type IconName } from '../components/icons'
import { Logo } from '../components/ui'

const NAV_LINKS: { label: string; id: string }[] = [
  { label: 'Home', id: 'home' },
  { label: 'Services', id: 'services' },
  { label: 'How It Works', id: 'how' },
  { label: 'Pricing', id: 'pricing' },
  { label: 'About Us', id: 'about' },
]

type Service = {
  icon: IconName
  title: string
  desc: string
}

const SERVICES: Service[] = [
  {
    icon: 'code',
    title: 'Website Development',
    desc: 'Fast, responsive and search-friendly websites that turn visitors into customers.',
  },
  {
    icon: 'smartphone',
    title: 'Android App Development',
    desc: 'Native Android apps with smooth performance and a polished user experience.',
  },
  {
    icon: 'package',
    title: 'Custom APK Development',
    desc: 'Custom APK builds for internal tools, product launches and direct distribution.',
  },
  {
    icon: 'palette',
    title: 'UI/UX Design',
    desc: 'Clean interfaces, wireframes and user flows that make your product a joy to use.',
  },
  {
    icon: 'briefcase',
    title: 'Business Software Solutions',
    desc: 'Dashboards, billing, CRM and automation tools built around your workflow.',
  },
  {
    icon: 'sparkles',
    title: 'Custom Digital Projects',
    desc: 'Have something different in mind? Tell us your idea and we will scope it for you.',
  },
]

const STEPS: { icon: IconName; title: string; desc: string }[] = [
  {
    icon: 'clipboard',
    title: 'Submit Your Idea',
    desc: 'Share your requirement, budget range, features and references through a simple form.',
  },
  {
    icon: 'wallet',
    title: 'Receive a Quotation',
    desc: 'We review your requirement and send a clear quotation with scope, cost and timeline.',
  },
  {
    icon: 'checkCircle',
    title: 'Approve Your Project',
    desc: 'Accept the quotation or ask for changes. Your project starts once you approve.',
  },
  {
    icon: 'chart',
    title: 'Track Development',
    desc: 'Follow progress, milestones, screenshots and updates from your dashboard.',
  },
  {
    icon: 'package',
    title: 'Receive Your Product',
    desc: 'Download your deliverables, review the work and share your feedback.',
  },
]

const PLANS = [
  {
    name: 'Starter',
    price: 'From ₹9,999',
    desc: 'For landing pages and small business websites.',
    features: [
      '1–3 responsive pages',
      'Modern mobile-first design',
      'Contact form and WhatsApp button',
      'Basic on-page SEO',
      '1 revision round',
    ],
    featured: false,
  },
  {
    name: 'Business',
    price: 'From ₹49,999',
    desc: 'For custom websites, Android apps and UI/UX.',
    features: [
      'Up to 10 pages or app screens',
      'Custom UI/UX design',
      'Admin dashboard where needed',
      'Quotation, milestone tracking and delivery',
      '30 days of free support',
    ],
    featured: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom Quote',
    desc: 'For business software, custom APKs and integrations.',
    features: [
      'Custom scope and architecture',
      'Third-party integrations and APIs',
      'Dedicated project communication',
      'Priority support and delivery plan',
      'Scalable, maintainable code',
    ],
    featured: false,
  },
]

const ABOUT_POINTS: { icon: IconName; title: string; desc: string }[] = [
  {
    icon: 'shield',
    title: 'Secure by design',
    desc: 'Encrypted passwords, protected accounts and private project data for every customer.',
  },
  {
    icon: 'clipboard',
    title: 'Transparent process',
    desc: 'Every requirement gets a written quotation with scope, cost and payment terms.',
  },
  {
    icon: 'chart',
    title: 'Live project tracking',
    desc: 'Progress bars, milestones and development updates keep you informed at every stage.',
  },
  {
    icon: 'message',
    title: 'Direct communication',
    desc: 'Message our team from your dashboard for any project, whenever you need.',
  },
]

function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Logo />
            <p>
              Helping Hands turns your ideas for websites, apps and software into
              delivered products. Submit a requirement, approve a quotation and track
              every step.
            </p>
            <div className="footer-contact">
              <a href="mailto:hello@helpinghands.in">
                <Icon name="mail" size={16} /> hello@helpinghands.in
              </a>
              <a href="tel:+919876543210">
                <Icon name="phone" size={16} /> +91 98765 43210
              </a>
            </div>
          </div>
          <div className="footer-col">
            <h4>Services</h4>
            <Link to="/register?next=%2Fapp%2Frequirements%2Fnew">Website Development</Link>
            <Link to="/register?next=%2Fapp%2Frequirements%2Fnew">Android App Development</Link>
            <Link to="/register?next=%2Fapp%2Frequirements%2Fnew">Custom APK Development</Link>
            <Link to="/register?next=%2Fapp%2Frequirements%2Fnew">UI/UX Design</Link>
            <Link to="/register?next=%2Fapp%2Frequirements%2Fnew">Business Software</Link>
          </div>
          <div className="footer-col">
            <h4>Company</h4>
            <Link to="/#about">About Us</Link>
            <Link to="/#how">How It Works</Link>
            <Link to="/#pricing">Pricing</Link>
            <Link to="/contact">Contact &amp; Support</Link>
          </div>
          <div className="footer-col">
            <h4>Account</h4>
            <Link to="/login">Customer Login</Link>
            <Link to="/register">Create Account</Link>
            <Link to="/admin/login">Admin Login</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Helping Hands. All rights reserved.</span>
          <span>Your Vision. Our Code. Your Success.</span>
        </div>
      </div>
    </footer>
  )
}

export function LandingPage() {
  const location = useLocation()
  const { info } = useSession()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.slice(1)
      const timer = window.setTimeout(() => scrollToSection(id), 80)
      return () => window.clearTimeout(timer)
    }
  }, [location.hash, location.pathname])

  const user = info?.user
  const primaryCta =
    user?.role === 'customer'
      ? '/app/requirements/new'
      : user?.role === 'admin'
        ? '/admin'
        : '/register?next=%2Fapp%2Frequirements%2Fnew'

  function serviceLink(category: string): string {
    const target = `/app/requirements/new?category=${encodeURIComponent(category)}`
    if (user?.role === 'customer') return target
    if (user?.role === 'admin') return '/admin'
    return `/register?next=${encodeURIComponent(target)}`
  }

  function goSection(event: React.MouseEvent, id: string) {
    event.preventDefault()
    setMenuOpen(false)
    if (location.pathname === '/') {
      scrollToSection(id)
    } else {
      navigate(`/#${id}`)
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
            {NAV_LINKS.map((link) => (
              <a
                key={link.id}
                href={`/#${link.id}`}
                onClick={(event) => goSection(event, link.id)}
              >
                {link.label}
              </a>
            ))}
            <Link to="/contact">Contact</Link>
          </nav>
          <div className="nav-actions">
            {user ? (
              <Link
                to={user.role === 'admin' ? '/admin' : '/app'}
                className="btn btn-primary btn-sm"
              >
                Open Dashboard <Icon name="arrowRight" size={15} />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm">
                  Login
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Get Started
                </Link>
              </>
            )}
          </div>
          <button
            type="button"
            className="icon-btn nav-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} />
          </button>
        </div>
        {menuOpen && (
          <div className="mobile-menu">
            {NAV_LINKS.map((link) => (
              <a
                key={link.id}
                href={`/#${link.id}`}
                onClick={(event) => goSection(event, link.id)}
              >
                {link.label}
              </a>
            ))}
            <Link to="/contact" onClick={() => setMenuOpen(false)}>
              Contact
            </Link>
            <div className="mobile-menu-actions">
              {user ? (
                <Link
                  to={user.role === 'admin' ? '/admin' : '/app'}
                  className="btn btn-primary btn-block"
                >
                  Open Dashboard
                </Link>
              ) : (
                <>
                  <Link to="/login" className="btn btn-secondary btn-block">
                    Login
                  </Link>
                  <Link to="/register" className="btn btn-primary btn-block">
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
        <section className="hero" id="home">
          <div className="hero-bg" aria-hidden="true">
            <span className="orb orb-one" />
            <span className="orb orb-two" />
            <span className="hero-grid-lines" />
          </div>
          <div className="container hero-grid">
            <div className="hero-copy">
              <span className="eyebrow">
                <Icon name="sparkles" size={14} /> Customer requirements, handled end to end
              </span>
              <h1>
                Your Vision. <span className="grad-text">Our Code.</span> Your Success.
              </h1>
              <p className="lead">
                Tell us what you need, and we&apos;ll turn your ideas into powerful
                digital solutions.
              </p>
              <div className="hero-actions">
                <Link to={primaryCta} className="btn btn-primary btn-lg">
                  Submit Your Requirement <Icon name="arrowRight" size={18} />
                </Link>
                <a
                  href="/#services"
                  className="btn btn-secondary btn-lg"
                  onClick={(event) => goSection(event, 'services')}
                >
                  Explore Our Services
                </a>
              </div>
              <ul className="hero-trust">
                <li>
                  <Icon name="checkCircle" size={16} /> Secure customer accounts
                </li>
                <li>
                  <Icon name="checkCircle" size={16} /> Clear quotations in INR
                </li>
                <li>
                  <Icon name="checkCircle" size={16} /> Live project tracking
                </li>
              </ul>
            </div>
            <div className="hero-visual" aria-hidden="true">
              <div className="glass-window">
                <div className="window-head">
                  <span className="window-dots">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="window-title">Project Tracker</span>
                  <span className="live-pill">
                    <span className="live-dot" /> Live
                  </span>
                </div>
                <div className="window-body">
                  <div className="code-lines">
                    <span style={{ width: '58%' }} />
                    <span style={{ width: '82%' }} />
                    <span style={{ width: '44%' }} />
                    <span style={{ width: '68%' }} />
                  </div>
                  <div className="hero-project">
                    <div className="hero-project-top">
                      <div>
                        <strong>Gym Membership Website</strong>
                        <small>PRJ-8K2M4Q · Website Development</small>
                      </div>
                      <span className="badge badge-blue">In Progress</span>
                    </div>
                    <div className="progress-row">
                      <div className="progress">
                        <span style={{ width: '68%' }} />
                      </div>
                      <span className="progress-value">68%</span>
                    </div>
                    <div className="hero-checks">
                      <span>
                        <Icon name="checkCircle" size={15} /> Quotation approved
                      </span>
                      <span>
                        <Icon name="clock" size={15} /> Delivery in 2 weeks
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="float-card float-quote">
                <span className="float-icon tone-green">
                  <Icon name="wallet" size={17} />
                </span>
                <div>
                  <strong>Quotation accepted</strong>
                  <small>₹65,000 · 3 weeks</small>
                </div>
              </div>
              <div className="float-card float-delivery">
                <span className="float-icon tone-blue">
                  <Icon name="package" size={17} />
                </span>
                <div>
                  <strong>Deliverables ready</strong>
                  <small>APK, source code, docs</small>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="services">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">What we build</span>
              <h2>Services built around your requirements</h2>
              <p>
                Choose a service and tell us what you need. Every request gets a
                detailed review and a custom quotation.
              </p>
            </div>
            <div className="service-grid">
              {SERVICES.map((service) => (
                <article className="service-card" key={service.title}>
                  <span className="service-icon">
                    <Icon name={service.icon} size={24} />
                  </span>
                  <h3>{service.title}</h3>
                  <p>{service.desc}</p>
                  <Link to={serviceLink(service.title)} className="btn btn-secondary btn-sm service-link">
                    Request Service <Icon name="arrowRight" size={15} />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section section-alt" id="how">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">How it works</span>
              <h2>From your idea to a delivered product</h2>
              <p>
                A simple, transparent process. You always know what happens next and
                what it costs.
              </p>
            </div>
            <div className="steps-grid">
              {STEPS.map((step, index) => (
                <article className="step-card" key={step.title}>
                  <div className="step-top">
                    <span className="step-num">Step {index + 1}</span>
                    <span className="step-icon">
                      <Icon name={step.icon} size={20} />
                    </span>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.desc}</p>
                </article>
              ))}
            </div>
            <div className="cta-band">
              <span className="eyebrow eyebrow-light">Ready when you are</span>
              <h2>Have an idea? Let&apos;s build it together.</h2>
              <p>
                Share your requirement today. We will review it and send you a
                quotation with a clear scope, cost and timeline.
              </p>
              <div className="cta-actions">
                <Link to={primaryCta} className="btn btn-light btn-lg">
                  Submit Your Requirement <Icon name="arrowRight" size={18} />
                </Link>
                <Link to="/contact" className="btn btn-outline-light btn-lg">
                  Talk to Our Team
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="pricing">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Pricing</span>
              <h2>Simple, transparent pricing</h2>
              <p>
                Indicative starting prices for common projects. Every project receives
                a custom quotation after we review your requirement.
              </p>
            </div>
            <div className="pricing-grid">
              {PLANS.map((plan) => (
                <article
                  className={`price-card ${plan.featured ? 'featured' : ''}`}
                  key={plan.name}
                >
                  {plan.featured && <span className="price-flag">Most popular</span>}
                  <h3>{plan.name}</h3>
                  <div className="price-value">{plan.price}</div>
                  <p className="price-desc">{plan.desc}</p>
                  <ul className="price-features">
                    {plan.features.map((feature) => (
                      <li key={feature}>
                        <Icon name="check" size={16} /> {feature}
                      </li>
                    ))}
                  </ul>
                  <Link
                    to={primaryCta}
                    className={`btn btn-block ${plan.featured ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    Get a Quote
                  </Link>
                </article>
              ))}
            </div>
            <p className="pricing-note">
              Final cost depends on your features, integrations and delivery timeline.
              No hidden charges — everything is written in your quotation.
            </p>
          </div>
        </section>

        <section className="section section-alt" id="about">
          <div className="container about-grid">
            <div className="about-copy">
              <span className="eyebrow">About us</span>
              <h2>A digital partner that keeps things clear</h2>
              <p>
                Helping Hands is a digital services team for businesses and individuals.
                We build websites, Android apps, custom APKs, UI/UX designs and
                business software.
              </p>
              <p>
                Instead of long email chains, you get one workspace: submit your
                requirement, review your quotation, approve it, track milestones and
                receive your final deliverables — all in your dashboard.
              </p>
              <div className="about-stats">
                <div>
                  <strong>6</strong>
                  <span>Service categories</span>
                </div>
                <div>
                  <strong>11</strong>
                  <span>Project tracking stages</span>
                </div>
                <div>
                  <strong>100%</strong>
                  <span>Custom quotations</span>
                </div>
              </div>
            </div>
            <div className="about-tiles">
              {ABOUT_POINTS.map((point) => (
                <div className="about-tile" key={point.title}>
                  <span className="service-icon">
                    <Icon name={point.icon} size={22} />
                  </span>
                  <h3>{point.title}</h3>
                  <p>{point.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}

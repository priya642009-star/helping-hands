# Helping Hands

Helping Hands is a customer requirement and service fulfillment platform.
Customers submit requirements for websites, Android apps, custom APKs, UI/UX
design and business software. Admins review requirements, send quotations,
convert accepted quotations into projects, track progress and deliver work.

## Stack

- React 19 single-page app (Vite) in `src/client`
- Hono API running on Cloudflare Workers in `src/worker`
- Cloudflare D1 database (local D1 through Miniflare/Vite, Sites D1 when hosted)
- Own email/password sessions with PBKDF2 password hashing and HttpOnly cookies

## Start and check

```sh
bun install
bun run dev      # local site on http://localhost:59601 (or the printed URL)
bun test         # backend API tests on a real local D1 database
bun run typecheck
bun run build
```

Schema tables are created automatically on the first API request.

## Accounts

- Customers create their own account at `/register`.
- Local preview admin (loopback origin only): `admin@helpinghands.in` / `Admin@12345`.
  The admin sign-in page shows this hint only on a local device.
- On a hosted site, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (8+ characters) as
  Worker variables. That account is created or promoted to admin at startup.
  Without them, no admin is seeded on hosted origins.

## Optional environment variables

| Variable | Purpose |
| --- | --- |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin account seeded on startup |
| `RESEND_API_KEY`, `MAIL_FROM` | Sends notification emails and password reset links through Resend |
| `APP_ORIGIN` | Canonical public origin for secure cookies and links |

Without `RESEND_API_KEY` and `MAIL_FROM`, notifications are stored in the
dashboard only, and "Forgot password" shows the secure reset link (valid for
30 minutes) directly on the page instead of emailing it.

## Features

- Landing page: hero, six services, how it works, pricing, about, footer
- Contact and support page with form and FAQ
- Customer registration, login, logout, forgot password and reset password
- Customer dashboard: overview counts, requirements, draft and submit flow with
  drag-and-drop attachments, quotations (accept / reject / request changes and
  PDF download), projects with progress, milestones, updates, deliverables,
  feedback, messaging, notifications and profile
- Admin console: overview stats and revenue, requirement management with
  search, filters, sorting and pagination, accept / reject / clarify / send
  quotation / convert to project, quotation PDF, list pages, project workspace
  (status, priority, progress, milestones, notes, screenshots, deliverables),
  customer management, messaging and notifications
- Global search in both dashboards
- Security: role-based access, server-side ownership checks on every query and
  file, same-origin checks on mutations, validated PDF/image uploads (1.2 MB
  per file, stored in D1), private/no-store API responses

## Notes

- File uploads are stored in D1 as base64 with a 1.2 MB per-file limit.
- Quotation PDFs are generated on the server in `src/worker/pdf.ts`.
- Deploy with Sites when publishing; `deploy.json` points to the built Worker
  and static assets.

## License

This project is licensed under the MIT License. See the `LICENSE` file for details.

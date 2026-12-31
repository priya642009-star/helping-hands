import type { Env } from './auth'

/**
 * Sends email through Resend when RESEND_API_KEY and MAIL_FROM are configured.
 * Returns false when email delivery is not configured or the request fails.
 * Email is optional: notifications are always stored in the dashboard.
 */
export async function sendEmail(
  env: Env,
  to: string,
  subject: string,
  text: string,
): Promise<boolean> {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [to],
        subject,
        text,
      }),
    })
    return response.ok
  } catch {
    return false
  }
}

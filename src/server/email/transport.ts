import 'server-only'
import nodemailer, { type Transporter } from 'nodemailer'

/**
 * Email transport.
 *
 * Two modes, and the product tells you which one it is in rather than pretending:
 *
 *   • **smtp** — a real connection. Set SMTP_HOST/PORT/USER/PASS and mail leaves the
 *     building. Works with anything that speaks SMTP: Google Workspace, Microsoft 365,
 *     Amazon SES, Resend, Postmark, Mailtrap, or a local MailHog.
 *
 *   • **console** — no credentials configured. The rendered message is written to the
 *     server log and recorded as a delivery with status `SKIPPED_NO_TRANSPORT`. Nothing
 *     in the UI ever claims a message was delivered when it was not.
 *
 * The switch is the presence of SMTP_HOST, not a feature flag. Configuration is the
 * feature flag.
 */

export type TransportMode = 'smtp' | 'console'

export interface EmailMessage {
  to: string
  toName?: string | null
  subject: string
  html: string
  text: string
  replyTo?: string
  /** Set on program mail so replies and bounces land somewhere a human reads. */
  headers?: Record<string, string>
}

export interface SendResult {
  ok: boolean
  mode: TransportMode
  messageId?: string
  error?: string
}

export interface TransportConfig {
  mode: TransportMode
  host?: string
  port?: number
  secure?: boolean
  user?: string
  fromAddress: string
  fromName: string
}

export function emailConfig(): TransportConfig {
  const host = process.env.SMTP_HOST?.trim()
  const port = Number(process.env.SMTP_PORT ?? 587)
  return {
    mode: host ? 'smtp' : 'console',
    host,
    port,
    // Implicit TLS on 465; STARTTLS everywhere else. Overridable for odd relays.
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
    user: process.env.SMTP_USER?.trim(),
    fromAddress: process.env.MAIL_FROM?.trim() || 'hackops@t-hub.co',
    fromName: process.env.MAIL_FROM_NAME?.trim() || 'T-Hub Innovation Challenges',
  }
}

export function emailConfigured(): boolean {
  return emailConfig().mode === 'smtp'
}

let cached: Transporter | null = null

function transporter(): Transporter | null {
  const cfg = emailConfig()
  if (cfg.mode !== 'smtp' || !cfg.host) return null
  if (cached) return cached

  cached = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: process.env.SMTP_PASS ?? '' } : undefined,
    // A hung relay must not hold a request open behind it.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    // Announcements go out in a batch; one connection beats fifty.
    pool: true,
    maxConnections: 3,
    maxMessages: 100,
  })
  return cached
}

/** Prove the credentials work before a program manager sends to 500 people. */
export async function verifyTransport(): Promise<{ ok: boolean; detail: string }> {
  const cfg = emailConfig()
  if (cfg.mode !== 'smtp') {
    return {
      ok: false,
      detail: 'No SMTP host configured. Set SMTP_HOST to send real email; until then messages are logged, not delivered.',
    }
  }
  const t = transporter()
  if (!t) return { ok: false, detail: 'Transport could not be created.' }
  try {
    await t.verify()
    return { ok: true, detail: `Connected to ${cfg.host}:${cfg.port} as ${cfg.user ?? 'anonymous'}.` }
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : 'Connection failed.' }
  }
}

export async function sendEmail(message: EmailMessage): Promise<SendResult> {
  const cfg = emailConfig()
  const t = transporter()

  if (!t) {
    // Deliberately loud. A silent no-op is how a program manager finds out on the day
    // that nobody got the joining instructions.
    console.info(
      `[email:console] NOT SENT (no SMTP_HOST). to=${message.to} subject=${JSON.stringify(message.subject)}`,
    )
    return { ok: false, mode: 'console', error: 'NO_TRANSPORT' }
  }

  try {
    const info = await t.sendMail({
      from: { name: cfg.fromName, address: cfg.fromAddress },
      to: message.toName ? { name: message.toName, address: message.to } : message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      replyTo: message.replyTo,
      headers: message.headers,
    })
    return { ok: true, mode: 'smtp', messageId: info.messageId }
  } catch (e) {
    return {
      ok: false,
      mode: 'smtp',
      error: e instanceof Error ? e.message : 'Send failed.',
    }
  }
}

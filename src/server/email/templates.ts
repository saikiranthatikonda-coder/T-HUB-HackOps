import 'server-only'
import type { EmailTemplate } from '@/lib/constants/email'

/**
 * Transactional email templates.
 *
 * Written as table-based HTML with inline styles on purpose. Outlook still renders with
 * Word's engine, Gmail strips <style> blocks in some clipped views, and flexbox is not
 * reliable in either — so the layout is a 600px centred table and every rule is inline.
 *
 * Each template renders BOTH an HTML part and a plain-text part. A text part is not
 * decoration: some corporate gateways score HTML-only mail as spam, and a participant
 * reading on a watch gets the text one.
 *
 * Every template ends with the program's own contact address rather than a no-reply.
 * A hackathon that mails 500 students from `noreply@` and then wonders why nobody asked
 * a question has answered its own question.
 */

export interface BrandTokens {
  primary: string
  accent: string
  programName: string
  organizationName: string
  /** Absolute, used in links. */
  baseUrl: string
  contactEmail: string
  micrositeUrl: string
}

export interface RenderedEmail {
  subject: string
  html: string
  text: string
}

const HEX = /^#[0-9a-fA-F]{6}$/
function safe(colour: string, fallback: string): string {
  return HEX.test(colour) ? colour : fallback
}

/** Escape anything that reaches the HTML part. Names and free text are user input. */
export function esc(value: string | null | undefined): string {
  return String(value ?? '')
    .split('&').join('&amp;')
    .split('<').join('&lt;')
    .split('>').join('&gt;')
    .split('"').join('&quot;')
    .split("'").join('&#39;')
}

// ── the shell ────────────────────────────────────────────────────────────────

interface ShellInput {
  brand: BrandTokens
  preheader: string
  heading: string
  greeting?: string
  /** Blocks in order. Strings are paragraphs. */
  blocks: Block[]
  cta?: { label: string; url: string }
  signOff?: string
  footerNote?: string
}

export type Block =
  | { kind: 'p'; text: string }
  | { kind: 'list'; title?: string; items: string[] }
  | { kind: 'facts'; rows: Array<[string, string]> }
  | { kind: 'callout'; tone?: 'info' | 'warn'; text: string }
  | { kind: 'divider' }

function renderBlocksHtml(blocks: Block[], brand: BrandTokens): string {
  const primary = safe(brand.primary, '#f03430')
  return blocks
    .map((b) => {
      switch (b.kind) {
        case 'p':
          return `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#333333;">${b.text}</p>`
        case 'list':
          return `${
            b.title
              ? `<p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#1d1d1d;font-weight:600;">${b.title}</p>`
              : ''
          }<ul style="margin:0 0 18px;padding-left:20px;">${b.items
            .map(
              (i) =>
                `<li style="margin:0 0 7px;font-size:15px;line-height:1.6;color:#333333;">${i}</li>`,
            )
            .join('')}</ul>`
        case 'facts':
          return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 20px;border:1px solid #e5e5e5;border-radius:10px;border-collapse:separate;overflow:hidden;">${b.rows
            .map(
              ([k, v], i) =>
                `<tr${i % 2 ? ' style="background:#f8f8f8;"' : ''}>
                   <td style="padding:10px 14px;font-size:13px;color:#6b6b6b;width:44%;border-bottom:1px solid #f3f3f3;">${k}</td>
                   <td style="padding:10px 14px;font-size:13px;color:#1d1d1d;font-weight:600;border-bottom:1px solid #f3f3f3;">${v}</td>
                 </tr>`,
            )
            .join('')}</table>`
        case 'callout': {
          const warn = b.tone === 'warn'
          return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 20px;">
            <tr><td style="padding:14px 16px;background:${warn ? '#fff4ed' : '#fff1f0'};border-left:3px solid ${warn ? '#ef4823' : primary};border-radius:8px;font-size:14px;line-height:1.6;color:#333333;">${b.text}</td></tr>
          </table>`
        }
        case 'divider':
          return `<div style="height:1px;background:#e5e5e5;margin:0 0 22px;"></div>`
      }
    })
    .join('\n')
}

function renderBlocksText(blocks: Block[]): string {
  const strip = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  return blocks
    .map((b) => {
      switch (b.kind) {
        case 'p':
          return strip(b.text)
        case 'list':
          return `${b.title ? strip(b.title) + '\n' : ''}${b.items.map((i) => `  - ${strip(i)}`).join('\n')}`
        case 'facts':
          return b.rows.map(([k, v]) => `  ${strip(k)}: ${strip(v)}`).join('\n')
        case 'callout':
          return strip(b.text)
        case 'divider':
          return '---'
      }
    })
    .join('\n\n')
}

export function shell(input: ShellInput): { html: string; text: string } {
  const primary = safe(input.brand.primary, '#f03430')
  const accent = safe(input.brand.accent, '#ef4823')
  const logoBase = input.brand.baseUrl.replace(/\/$/, '')

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${esc(input.heading)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f3f3;-webkit-font-smoothing:antialiased;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(input.preheader)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f3f3f3;">
  <tr><td align="center" style="padding:28px 12px;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:100%;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 1px 3px rgba(17,17,17,0.08);">

      <tr><td style="padding:18px 32px;background:#ffffff;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>
          <td style="vertical-align:middle;white-space:nowrap;">
            <img src="${logoBase}/brand/thub-logo.png" width="54" height="54" alt="T-Hub" style="display:inline-block;vertical-align:middle;border:0;outline:none;">
            <span style="display:inline-block;width:1px;height:32px;background:#d6d6d6;margin:0 12px;vertical-align:middle;"></span>
            <img src="${logoBase}/brand/telangana-gov.png" width="44" height="44" alt="Government of Telangana" style="display:inline-block;vertical-align:middle;border:0;outline:none;">
          </td>
          <td align="right" style="vertical-align:middle;font-family:Poppins,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;font-weight:600;color:#111111;">
            Innovation Challenges
            <div style="font-size:11px;font-weight:400;color:#6b6b6b;letter-spacing:.06em;text-transform:uppercase;margin-top:2px;">${esc(input.brand.organizationName)}</div>
          </td>
        </tr></table>
      </td></tr>
      <tr><td style="height:4px;line-height:4px;font-size:0;background:${primary};background-image:linear-gradient(90deg,${primary},${accent});">&nbsp;</td></tr>

      <tr><td style="padding:32px 32px 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
        <h1 style="margin:0 0 6px;font-size:22px;line-height:1.3;font-weight:700;color:#111111;letter-spacing:-0.3px;">${esc(input.heading)}</h1>
        <p style="margin:0 0 20px;font-size:13px;color:#6b6b6b;">${esc(input.brand.programName)}</p>
        ${input.greeting ? `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#333333;">${input.greeting}</p>` : ''}
        ${renderBlocksHtml(input.blocks, input.brand)}
        ${
          input.cta
            ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 22px;">
                 <tr><td style="background:${primary};border-radius:999px;">
                   <a href="${esc(input.cta.url)}" style="display:inline-block;padding:13px 26px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">${esc(input.cta.label)}</a>
                 </td></tr>
               </table>
               <p style="margin:0 0 20px;font-size:12px;line-height:1.6;color:#6b6b6b;">If the button does not work, paste this into your browser:<br><span style="color:${primary};word-break:break-all;">${esc(input.cta.url)}</span></p>`
            : ''
        }
        <p style="margin:22px 0 0;font-size:15px;line-height:1.65;color:#333333;">${esc(input.signOff ?? 'Best regards,')}<br><strong style="color:#1d1d1d;">The ${esc(input.brand.programName)} team</strong></p>
      </td></tr>

      <tr><td style="padding:22px 32px 28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
        <div style="height:1px;background:#e5e5e5;margin:0 0 16px;"></div>
        ${input.footerNote ? `<p style="margin:0 0 10px;font-size:12px;line-height:1.6;color:#6b6b6b;">${input.footerNote}</p>` : ''}
        <p style="margin:0 0 6px;font-size:12px;line-height:1.6;color:#6b6b6b;">
          Questions? Reply to this email or write to
          <a href="mailto:${esc(input.brand.contactEmail)}" style="color:${primary};text-decoration:none;">${esc(input.brand.contactEmail)}</a>.
          A human reads it.
        </p>
        <p style="margin:0;font-size:11px;line-height:1.6;color:#a3a3a3;">
          Sent by T-Hub Innovation Challenges${input.brand.organizationName === 'T-Hub' ? '' : ` on behalf of ${esc(input.brand.organizationName)}`} ·
          <a href="${esc(input.brand.micrositeUrl)}" style="color:#a3a3a3;">${input.brand.organizationName === 'T-Hub' ? 'T-Hub Innovation Challenges' : 'Program page'}</a>
        </p>
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>`

  const text = [
    input.heading,
    input.brand.programName,
    '',
    input.greeting ? input.greeting.replace(/<[^>]+>/g, '') : '',
    '',
    renderBlocksText(input.blocks),
    '',
    input.cta ? `${input.cta.label}: ${input.cta.url}` : '',
    '',
    input.signOff ?? 'Best regards,',
    `The ${input.brand.programName} team`,
    '',
    '—',
    input.footerNote ? input.footerNote.replace(/<[^>]+>/g, '') + '\n' : '',
    `Questions? Reply to this email or write to ${input.brand.contactEmail}.`,
    `Program page: ${input.brand.micrositeUrl}`,
  ]
    .filter((l) => l !== '')
    .join('\n')

  return { html, text }
}

// ── the catalogue ────────────────────────────────────────────────────────────

// The vocabulary lives in a client-safe module so the composer can import it without
// dragging `server-only` into a browser bundle. This file only renders.
export {
  EMAIL_TEMPLATES,
  EMAIL_TEMPLATE_LABELS,
  EMAIL_TEMPLATE_HINTS,
  type EmailTemplate,
} from '@/lib/constants/email'

export interface TemplateContext {
  brand: BrandTokens
  recipientName: string
  /** Free text the composer typed, used by PROGRAM_UPDATE and as an optional addendum. */
  body?: string
  subject?: string
  facts?: Array<[string, string]>
  ctaLabel?: string
  ctaUrl?: string
  deadline?: string
  outstanding?: string[]
}

/**
 * Render a template.
 *
 * `body` is escaped before it reaches the HTML — a program manager pasting a client's
 * brief that happens to contain a `<` must not break the mail or, worse, inject into it.
 * Paragraph breaks survive; markup does not.
 */
export function renderTemplate(
  template: EmailTemplate,
  ctx: TemplateContext,
): RenderedEmail {
  const b = ctx.brand
  const name = esc(ctx.recipientName || 'there')
  const link = (path: string) => `${b.baseUrl.replace(/\/$/, '')}${path}`
  const paragraphs = (raw: string): Block[] =>
    raw
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => ({ kind: 'p' as const, text: esc(p).split('\n').join('<br>') }))

  const greeting = `Hello ${name},`
  const common = { brand: b, greeting }

  switch (template) {
    case 'WELCOME': {
      const s = shell({
        ...common,
        preheader: `You are registered for ${b.programName}.`,
        heading: `Welcome to ${b.programName}`,
        blocks: [
          {
            kind: 'p',
            text: `You are registered on T-Hub Innovation Challenges, the platform ${esc(b.organizationName)} is running <strong>${esc(b.programName)}</strong> on. Everything for the program lives here — the challenges, your team, your submission, and the result.`,
          },
          {
            kind: 'list',
            title: 'What you can do now',
            items: [
              'Complete your profile so teams can find you',
              'Read the challenge statements and pick your preference',
              'Form a team, or apply solo and be matched',
              'Check the timeline so no deadline surprises you',
            ],
          },
          ...(ctx.body ? paragraphs(ctx.body) : []),
          {
            kind: 'callout',
            text: 'Nothing is submitted by email. Every deadline in this program is enforced in the platform, and the platform tells you exactly what is still outstanding before it closes.',
          },
        ],
        cta: { label: ctx.ctaLabel || 'Open your workspace', url: ctx.ctaUrl || link('/my') },
      })
      return { subject: ctx.subject || `Welcome to ${b.programName}`, ...s }
    }

    case 'APPLICATION_RECEIVED': {
      const s = shell({
        ...common,
        preheader: 'We have your application.',
        heading: 'Your application is in',
        blocks: [
          {
            kind: 'p',
            text: `Thank you for applying to <strong>${esc(b.programName)}</strong>. Your application has been recorded and is in the review queue.`,
          },
          ...(ctx.facts?.length ? [{ kind: 'facts' as const, rows: ctx.facts }] : []),
          {
            kind: 'list',
            title: 'What happens next',
            items: [
              'Every application is reviewed against the published criteria',
              'You will hear either way — we do not leave people guessing',
              'If you are shortlisted, you will get a confirmation deadline in the same email',
            ],
          },
          ...(ctx.body ? paragraphs(ctx.body) : []),
        ],
        cta: { label: 'View your application', url: ctx.ctaUrl || link('/my') },
      })
      return { subject: ctx.subject || `Application received — ${b.programName}`, ...s }
    }

    case 'APPLICATION_SHORTLISTED': {
      const s = shell({
        ...common,
        preheader: 'You are shortlisted. Confirm your place.',
        heading: 'You are shortlisted',
        blocks: [
          {
            kind: 'p',
            text: `Congratulations — you have been shortlisted for <strong>${esc(b.programName)}</strong>.`,
          },
          ...(ctx.deadline
            ? [
                {
                  kind: 'callout' as const,
                  tone: 'warn' as const,
                  text: `<strong>Confirm your place by ${esc(ctx.deadline)}.</strong> Places are limited and an unconfirmed place is released to the waitlist after that.`,
                },
              ]
            : []),
          ...(ctx.facts?.length ? [{ kind: 'facts' as const, rows: ctx.facts }] : []),
          ...(ctx.body ? paragraphs(ctx.body) : []),
        ],
        cta: { label: ctx.ctaLabel || 'Confirm your place', url: ctx.ctaUrl || link('/my') },
      })
      return { subject: ctx.subject || `You are shortlisted — ${b.programName}`, ...s }
    }

    case 'APPLICATION_NOT_SELECTED': {
      const s = shell({
        ...common,
        preheader: 'An update on your application.',
        heading: 'Not selected this time',
        blocks: [
          {
            kind: 'p',
            text: `Thank you for applying to <strong>${esc(b.programName)}</strong>. We had more strong applications than places, and yours was not selected this time.`,
          },
          {
            kind: 'p',
            text: 'That is a decision about fit and capacity on one program, not about your work. Your profile stays on the platform, so applying to the next one takes a minute rather than an evening.',
          },
          ...(ctx.body ? paragraphs(ctx.body) : []),
        ],
        cta: { label: 'See open programs', url: ctx.ctaUrl || link('/') },
      })
      return { subject: ctx.subject || `Your application to ${b.programName}`, ...s }
    }

    case 'CONFIRMATION_REMINDER': {
      const s = shell({
        ...common,
        preheader: 'Your place is still unconfirmed.',
        heading: 'Your place is waiting',
        blocks: [
          {
            kind: 'callout',
            tone: 'warn',
            text: ctx.deadline
              ? `You were shortlisted for <strong>${esc(b.programName)}</strong> but have not confirmed yet. The deadline is <strong>${esc(ctx.deadline)}</strong>.`
              : `You were shortlisted for <strong>${esc(b.programName)}</strong> but have not confirmed yet.`,
          },
          {
            kind: 'p',
            text: 'It takes one click. If you can no longer make it, decline instead — it releases the place to somebody on the waitlist, which is the kind thing to do.',
          },
          ...(ctx.body ? paragraphs(ctx.body) : []),
        ],
        cta: { label: 'Confirm or decline', url: ctx.ctaUrl || link('/my') },
      })
      return { subject: ctx.subject || `Reminder: confirm your place — ${b.programName}`, ...s }
    }

    case 'JOINING_INSTRUCTIONS': {
      const s = shell({
        ...common,
        preheader: 'Everything you need for the day.',
        heading: 'Joining instructions',
        blocks: [
          { kind: 'p', text: `Here is everything you need for <strong>${esc(b.programName)}</strong>.` },
          ...(ctx.facts?.length ? [{ kind: 'facts' as const, rows: ctx.facts }] : []),
          {
            kind: 'list',
            title: 'Before you arrive',
            items: [
              'Set up your development environment — build time is for building',
              'Bring a laptop, charger and any hardware your solution needs',
              'Carry a photo ID for check-in',
              'Read your challenge statement again; the evaluation criteria are published on it',
            ],
          },
          ...(ctx.body ? paragraphs(ctx.body) : []),
        ],
        cta: { label: 'Open the program page', url: ctx.ctaUrl || b.micrositeUrl },
      })
      return { subject: ctx.subject || `Joining instructions — ${b.programName}`, ...s }
    }

    case 'PROGRAM_UPDATE': {
      const s = shell({
        ...common,
        preheader: ctx.subject || `An update on ${b.programName}`,
        heading: ctx.subject || 'Program update',
        blocks: [
          ...(ctx.body ? paragraphs(ctx.body) : [{ kind: 'p' as const, text: 'No details supplied.' }]),
          ...(ctx.facts?.length ? [{ kind: 'facts' as const, rows: ctx.facts }] : []),
        ],
        cta: ctx.ctaUrl ? { label: ctx.ctaLabel || 'Open the platform', url: ctx.ctaUrl } : undefined,
      })
      return { subject: ctx.subject || `Update — ${b.programName}`, ...s }
    }

    case 'SUBMISSION_REMINDER': {
      const s = shell({
        ...common,
        preheader: ctx.deadline ? `Submissions close ${ctx.deadline}.` : 'Submissions close soon.',
        heading: 'Submissions close soon',
        blocks: [
          {
            kind: 'callout',
            tone: 'warn',
            text: ctx.deadline
              ? `Submissions for <strong>${esc(b.programName)}</strong> close at <strong>${esc(ctx.deadline)}</strong>. At that moment your submission locks: the artifact list is snapshotted and your repository commit is pinned.`
              : `Submissions for <strong>${esc(b.programName)}</strong> close soon.`,
          },
          ...(ctx.outstanding?.length
            ? [
                {
                  kind: 'list' as const,
                  title: 'Still outstanding for your team',
                  items: ctx.outstanding.map((o) => esc(o)),
                },
              ]
            : [
                {
                  kind: 'p' as const,
                  text: 'Open your workspace and run the submission check — it tells you exactly what is missing against your challenge’s requirements.',
                },
              ]),
          ...(ctx.body ? paragraphs(ctx.body) : []),
          {
            kind: 'p',
            text: 'Pushing to your repository after the lock will not change what the jury sees. Lock with what you want evaluated.',
          },
        ],
        cta: { label: ctx.ctaLabel || 'Open your solution', url: ctx.ctaUrl || link('/my/solution') },
      })
      return { subject: ctx.subject || `Submissions close soon — ${b.programName}`, ...s }
    }

    case 'SUBMISSION_RECEIVED': {
      const s = shell({
        ...common,
        preheader: 'Your submission is locked.',
        heading: 'Submission locked',
        blocks: [
          {
            kind: 'p',
            text: `Your team’s submission for <strong>${esc(b.programName)}</strong> is locked. This is the exact state the jury will evaluate.`,
          },
          ...(ctx.facts?.length ? [{ kind: 'facts' as const, rows: ctx.facts }] : []),
          {
            kind: 'p',
            text: 'Keep working on your project if you want to — nothing you push now changes what was captured. If something is genuinely wrong, raise it on the helpdesk; reopening needs an authorised reason and is recorded.',
          },
          ...(ctx.body ? paragraphs(ctx.body) : []),
        ],
        cta: { label: 'View your submission', url: ctx.ctaUrl || link('/my/solution') },
      })
      return { subject: ctx.subject || `Submission locked — ${b.programName}`, ...s }
    }

    case 'EVALUATION_COMPLETE': {
      const s = shell({
        ...common,
        preheader: 'Your scores and the jury’s comments are available.',
        heading: 'Your evaluation is available',
        blocks: [
          {
            kind: 'p',
            text: `Evaluation for <strong>${esc(b.programName)}</strong> is complete and your team’s own scores and written comments are now available to you.`,
          },
          ...(ctx.facts?.length ? [{ kind: 'facts' as const, rows: ctx.facts }] : []),
          {
            kind: 'p',
            text: 'You see your own scores against each published criterion, and what each juror wrote. You will not see other teams’ scores, and comments are not attributed to individual jurors.',
          },
          ...(ctx.body ? paragraphs(ctx.body) : []),
        ],
        cta: { label: ctx.ctaLabel || 'Read your feedback', url: ctx.ctaUrl || link('/my') },
      })
      return { subject: ctx.subject || `Your evaluation — ${b.programName}`, ...s }
    }

    case 'RESULTS_ANNOUNCED': {
      const s = shell({
        ...common,
        preheader: 'The results are in.',
        heading: 'Results are in',
        blocks: [
          {
            kind: 'p',
            text: `The results for <strong>${esc(b.programName)}</strong> are locked and published.`,
          },
          ...(ctx.body ? paragraphs(ctx.body) : []),
          {
            kind: 'p',
            text: 'Every solution submitted stays in the platform’s repository with its artifacts and scores — including yours. Thank you for the work you put in.',
          },
        ],
        cta: { label: ctx.ctaLabel || 'See the results', url: ctx.ctaUrl || b.micrositeUrl },
      })
      return { subject: ctx.subject || `Results — ${b.programName}`, ...s }
    }

    case 'FEEDBACK_REQUEST': {
      const s = shell({
        ...common,
        preheader: 'Five minutes, and it changes the next one.',
        heading: 'How was it?',
        blocks: [
          {
            kind: 'p',
            text: `<strong>${esc(b.programName)}</strong> is done. Before it fades, tell us what worked and what did not.`,
          },
          {
            kind: 'p',
            text: 'It takes about five minutes. The answers go into the closure report that ' +
              esc(b.organizationName) +
              ' reads, so this is the part of the program where a complaint actually changes something.',
          },
          ...(ctx.body ? paragraphs(ctx.body) : []),
        ],
        cta: { label: ctx.ctaLabel || 'Give feedback', url: ctx.ctaUrl || link('/my') },
      })
      return { subject: ctx.subject || `How was ${b.programName}?`, ...s }
    }
  }
}

// ── account created ──────────────────────────────────────────────────────────

export type AccountAudience = 'HOST' | 'SOLVER' | 'INVITED'

export interface AccountEmailInput {
  brand: BrandTokens
  name: string
  email: string
  audience: AccountAudience
  /** e.g. "Government" for a host, "Startup" for a solver, the role label for INVITED. */
  accountType: string
  organisation?: string | null
  /** INVITED only: the one-time "set your password" link. */
  setupUrl?: string | null
}

/**
 * Sent once, when an account is created. Never contains a password: hosts and solvers
 * chose their own, and an admin-created account gets its sign-in details from a person.
 */
export function renderAccountCreated(input: AccountEmailInput): RenderedEmail {
  const b = input.brand
  const link = (path: string) => `${b.baseUrl.replace(/\/$/, '')}${path}`
  const facts: Array<[string, string]> = [
    ['Sign-in email', esc(input.email)],
    ['Account type', esc(input.accountType)],
    ...(input.organisation ? [['Organisation', esc(input.organisation)] as [string, string]] : []),
  ]

  const byAudience: Record<AccountAudience, { lead: string; steps: string[]; cta: { label: string; url: string } }> = {
    HOST: {
      lead: `Your ${esc(input.accountType.toLowerCase())} account${input.organisation ? ` for <strong>${esc(input.organisation)}</strong>` : ''} is ready. You can now bring problem statements to T-Hub and run them as open innovation challenges.`,
      steps: [
        'Complete your organisation profile',
        'File your problem statement',
        'A T-Hub SPOC reviews it and agrees the terms with you',
        'Once approved, it goes live with its own microsite and call for applications',
      ],
      cta: { label: 'Complete your profile', url: link('/corporate/profile') },
    },
    SOLVER: {
      lead: 'Your solver profile is ready. Real problem statements from corporates, governments and universities are waiting for the people who can solve them.',
      steps: [
        'Browse the open challenges',
        'Apply with your idea before the last date',
        'Get shortlisted and build with mentors and the host’s experts',
        'Win prizes, recognition and paid pilots',
      ],
      cta: { label: 'Explore challenges', url: link('/explore') },
    },
    INVITED: input.setupUrl
      ? {
          lead: `The T-Hub team has created an account for you on T-Hub Innovation Challenges as <strong>${esc(input.accountType)}</strong>. Set your password to get started.`,
          steps: [
            'Use the button below to choose your password — the link works once and expires in 7 days',
            `After that, sign in any time at ${esc(link('/login'))}`,
            'Your dashboard shows everything assigned to you',
          ],
          cta: { label: 'Set your password', url: input.setupUrl },
        }
      : {
          lead: `The T-Hub team has created an account for you on T-Hub Innovation Challenges as <strong>${esc(input.accountType)}</strong>.`,
          steps: [
            'Your T-Hub contact will share your sign-in details',
            'Sign in and change your password straight away',
            'Your dashboard shows everything assigned to you',
          ],
          cta: { label: 'Sign in', url: link('/login') },
        },
  }
  const a = byAudience[input.audience]

  const s = shell({
    brand: b,
    preheader: 'Your T-Hub Innovation Challenges account is ready.',
    heading: 'Welcome to T-Hub Innovation Challenges',
    greeting: `Hello ${esc(input.name || 'there')},`,
    blocks: [
      { kind: 'p', text: a.lead },
      { kind: 'facts', rows: facts },
      { kind: 'list', title: 'What happens next', items: a.steps },
      {
        kind: 'callout',
        text: 'For your security, T-Hub never sends passwords by email. If you did not create this account, reply to this email and we will close it.',
      },
    ],
    cta: a.cta,
    signOff: 'Welcome aboard,',
  })
  return { subject: 'Welcome to T-Hub Innovation Challenges', ...s }
}

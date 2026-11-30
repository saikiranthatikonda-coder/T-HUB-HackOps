import 'server-only'
import { after } from 'next/server'
import { db } from '@/server/db'
import { sendEmail } from './transport'
import { baseUrl } from './send'
import { setupToken } from '@/server/auth/setup-link'
import { renderAccountCreated, type AccountAudience, type BrandTokens } from './templates'

/** Platform-level brand: these mails are from T-Hub, not from one program. */
export function platformBrand(): BrandTokens {
  const url = baseUrl()
  return {
    primary: '#f03430',
    accent: '#ef4823',
    programName: 'T-Hub Innovation Challenges',
    organizationName: 'T-Hub',
    baseUrl: url,
    contactEmail: process.env.MAIL_FROM || 'hackops@t-hub.co',
    micrositeUrl: url,
  }
}

export interface AccountCreatedInput {
  userId: string
  email: string
  name: string
  audience: AccountAudience
  accountType: string
  organisation?: string | null
  createdById?: string | null
}

async function deliver(input: AccountCreatedInput): Promise<{ ok: boolean; mode: string; error?: string }> {
  const brand = platformBrand()
  // An admin-created account gets a one-time link to choose its own password. Built at
  // send time from the CURRENT hash, so it dies the moment any password is set.
  let setupUrl: string | null = null
  if (input.audience === 'INVITED') {
    const user = await db.user.findUnique({ where: { id: input.userId }, select: { id: true, passwordHash: true } })
    if (user) setupUrl = `${brand.baseUrl}/set-password?token=${encodeURIComponent(setupToken(user))}`
  }
  const rendered = renderAccountCreated({ brand, ...input, setupUrl })
  const result = await sendEmail({
    to: input.email,
    toName: input.name,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    replyTo: brand.contactEmail,
    headers: { 'X-HackOps-Template': 'ACCOUNT_CREATED' },
  })
  // Same audit trail as program mail: the row is the answer to "did they get it?".
  await db.emailDelivery.create({
    data: {
      template: 'ACCOUNT_CREATED',
      toEmail: input.email,
      toName: input.name,
      toUserId: input.userId,
      subject: rendered.subject,
      status: result.ok ? 'SENT' : result.error === 'NO_TRANSPORT' ? 'SKIPPED_NO_TRANSPORT' : 'FAILED',
      transport: result.mode,
      messageId: result.messageId ?? null,
      error: result.error === 'NO_TRANSPORT' ? null : (result.error ?? null),
      sentAt: result.ok ? new Date() : null,
      createdById: input.createdById ?? null,
    },
  })
  return result
}

/**
 * Send the welcome mail for a new account.
 *
 * Runs after the response (`after`), so a slow mail relay never delays a signup and a
 * failed send never fails one. Outside a request (scripts, tests) it simply runs.
 */
export function sendAccountCreatedEmail(input: AccountCreatedInput): void {
  const job = () =>
    deliver(input).catch((e) => {
      console.error('[email] account-created mail failed', e)
    })
  try {
    after(job)
  } catch {
    void job()
  }
}

/**
 * Re-send the welcome / set-password mail now (the admin's "Send sign-in link" button).
 * Awaited, unlike the signup path, so the admin sees whether it actually went.
 */
export async function sendSignInLinkNow(input: AccountCreatedInput): Promise<{ ok: boolean; mode: string; error?: string }> {
  return deliver({ ...input, audience: 'INVITED' })
}

import 'server-only'
import { after } from 'next/server'
import { db } from '@/server/db'
import { sendEmail } from './transport'
import { baseUrl } from './send'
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

async function deliver(input: AccountCreatedInput): Promise<void> {
  const brand = platformBrand()
  const rendered = renderAccountCreated({ brand, ...input })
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

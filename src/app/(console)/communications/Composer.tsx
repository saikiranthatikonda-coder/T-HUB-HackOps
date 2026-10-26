'use client'

import { useActionState, useState } from 'react'
import { Eye, Loader2, Mail, Send, TestTube2 } from 'lucide-react'
import {
  previewEmailAction,
  sendCampaignAction,
  sendTestEmailAction,
  type MailState,
} from '@/server/email/actions'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Checkbox, Field, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import {
  EMAIL_TEMPLATES,
  EMAIL_TEMPLATE_HINTS,
  EMAIL_TEMPLATE_LABELS,
  type EmailTemplate,
} from '@/lib/constants/email'

const initial: MailState = {}

/**
 * The composer.
 *
 * The three buttons dispatch their server action directly rather than submitting a form,
 * and that is a correctness decision rather than a style one.
 *
 * React resets a `<form action={…}>` once the action resolves. With uncontrolled fields
 * that wiped the message the author had just typed. Making everything controlled fixed
 * the text inputs but not the `<select>`s: the browser's reset snaps a select back to its
 * first option, React's virtual value is unchanged so it never re-renders it, and the
 * screen ends up showing one template while state holds another. Preview one message,
 * send a different one — to several hundred people.
 *
 * Dispatching the action with a FormData built from state removes the whole class of
 * problem. There is no form submission, so there is no reset, and the values that are
 * previewed are by construction the values that are sent.
 */
export function Composer({
  programId,
  audiences,
  transportMode,
  fromAddress,
}: {
  programId: string
  audiences: Array<{ value: string; label: string; count: number }>
  transportMode: 'smtp' | 'console'
  fromAddress: string
}) {
  const [previewState, preview, previewing] = useActionState(previewEmailAction, initial)
  const [testState, sendTest, testing] = useActionState(sendTestEmailAction, initial)
  const [sendState, send, sending] = useActionState(sendCampaignAction, initial)

  const [template, setTemplate] = useState<EmailTemplate>('PROGRAM_UPDATE')
  const [audience, setAudience] = useState(audiences[0]?.value ?? 'CONFIRMED')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [deadline, setDeadline] = useState('')
  const [ctaLabel, setCtaLabel] = useState('')
  const [ctaUrl, setCtaUrl] = useState('')
  const [alsoNotify, setAlsoNotify] = useState(true)

  const busy = previewing || testing || sending
  const selected = audiences.find((a) => a.value === audience)
  const needsBody = template === 'PROGRAM_UPDATE'
  const needsDeadline = [
    'APPLICATION_SHORTLISTED',
    'CONFIRMATION_REMINDER',
    'SUBMISSION_REMINDER',
  ].includes(template)

  /** The single source of truth for every action. State in, FormData out. */
  const payload = () => {
    const data = new FormData()
    data.set('programId', programId)
    data.set('template', template)
    data.set('audience', audience)
    data.set('subject', subject)
    data.set('body', body)
    data.set('deadline', deadline)
    data.set('ctaLabel', ctaLabel)
    data.set('ctaUrl', ctaUrl)
    if (alsoNotify) data.set('alsoNotifyInPlatform', 'on')
    return data
  }

  const missingBody = needsBody && body.trim().length < 5

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
      <Panel>
        <PanelHeader
          icon={<Mail className="size-4" />}
          title="Compose"
          description={
            transportMode === 'smtp'
              ? `Sending as ${fromAddress}.`
              : 'No SMTP host configured — messages are rendered and recorded, not delivered.'
          }
          action={
            <Badge tone={transportMode === 'smtp' ? 'success' : 'warning'} dot>
              {transportMode === 'smtp' ? 'live' : 'not delivering'}
            </Badge>
          }
        />
        <PanelBody className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Template" htmlFor="template" required hint={EMAIL_TEMPLATE_HINTS[template]}>
              <Select
                id="template"
                value={template}
                onChange={(e) => setTemplate(e.target.value as EmailTemplate)}
              >
                {EMAIL_TEMPLATES.map((t) => (
                  <option key={t} value={t}>
                    {EMAIL_TEMPLATE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="Audience"
              htmlFor="audience"
              required
              hint={
                selected
                  ? `${selected.count} recipient${selected.count === 1 ? '' : 's'} match right now.`
                  : undefined
              }
            >
              <Select id="audience" value={audience} onChange={(e) => setAudience(e.target.value)}>
                {audiences.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label} ({a.count})
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field
            label="Subject"
            htmlFor="subject"
            hint="Leave blank to use the template's own subject."
            required={needsBody}
          >
            <Input
              id="subject"
              maxLength={160}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Submission deadline moved to Sunday 18:00"
            />
          </Field>

          <Field
            label={needsBody ? 'Message' : 'Additional message (optional)'}
            htmlFor="body"
            required={needsBody}
            hint="Plain text. A blank line starts a new paragraph. Markup is escaped, not rendered."
          >
            <Textarea id="body" rows={7} value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            {needsDeadline && (
              <Field label="Deadline shown in the mail" htmlFor="deadline">
                <Input
                  id="deadline"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  placeholder="Friday 14 Nov, 18:00 IST"
                />
              </Field>
            )}
            <Field label="Button label" htmlFor="ctaLabel">
              <Input
                id="ctaLabel"
                maxLength={48}
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Open your workspace"
              />
            </Field>
            <Field label="Button link" htmlFor="ctaUrl">
              <Input
                id="ctaUrl"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="/my/solution"
              />
            </Field>
          </div>

          <Checkbox
            checked={alsoNotify}
            onChange={(e) => setAlsoNotify(e.target.checked)}
            label="Also post as an in-platform notification"
            description="Delivered instantly and independently of email — it is the channel that always works."
          />

          <FormMessage message={previewState.error} tone="error" />
          <FormMessage message={testState.error} tone="error" />
          <FormMessage message={testState.success} tone="success" />
          <FormMessage message={sendState.error} tone="error" />
          <FormMessage message={sendState.success} tone="success" />
          {missingBody && (
            <p className="text-[12.5px] text-ink-400">
              A program update needs a message of its own — the template has no words without it.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5 border-t border-ink-700 pt-5">
            <ActionButton
              onClick={() => preview(payload())}
              busy={busy}
              pending={previewing}
              icon={<Eye className="size-4" />}
              label="Preview"
            />
            <ActionButton
              onClick={() => sendTest(payload())}
              busy={busy}
              pending={testing}
              icon={<TestTube2 className="size-4" />}
              label="Send a test to me"
            />
            <button
              type="button"
              disabled={busy || missingBody}
              onClick={() => send(payload())}
              className="grad-primary shine ml-auto inline-flex h-9.5 items-center gap-2 rounded-[10px] px-4 text-sm font-medium text-white transition-transform hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
            >
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {sending ? 'Sending…' : `Send to ${selected?.count ?? 0}`}
            </button>
          </div>
        </PanelBody>
      </Panel>

      <Panel className="xl:sticky xl:top-20 xl:self-start">
        <PanelHeader
          title="Preview"
          description={
            previewState.previewSubject
              ? `Subject: ${previewState.previewSubject}`
              : 'Press Preview to render the message exactly as it will be sent.'
          }
          action={
            previewState.recipientCount !== undefined ? (
              <Badge tone="info">{previewState.recipientCount} recipients</Badge>
            ) : undefined
          }
        />
        <PanelBody flush>
          {previewState.previewHtml ? (
            <iframe
              // The preview contains whatever the composer typed, so it is untrusted by
              // construction. Sandboxed with no allow-* so nothing inside it can run.
              sandbox=""
              srcDoc={previewState.previewHtml}
              title="Email preview"
              className="h-[640px] w-full rounded-b-[13px] border-0 bg-white"
            />
          ) : (
            <div className="flex h-[300px] items-center justify-center px-6 text-center text-[13px] text-ink-400">
              The preview renders through the same function that renders the real mail, so
              what you see here is what lands.
            </div>
          )}
        </PanelBody>
      </Panel>
    </div>
  )
}

function ActionButton({
  onClick,
  busy,
  pending,
  icon,
  label,
}: {
  onClick: () => void
  busy: boolean
  pending: boolean
  icon: React.ReactNode
  label: string
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="inline-flex h-9.5 items-center gap-2 rounded-[10px] bg-ink-850 px-4 text-sm font-medium text-ink-100 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : icon}
      {pending ? 'Working…' : label}
    </button>
  )
}

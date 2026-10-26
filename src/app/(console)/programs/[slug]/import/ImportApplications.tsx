'use client'

import { useActionState, useEffect, useRef, useState, startTransition } from 'react'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react'
import { importApplicationsAction, type ImportState } from '@/server/applications/import'
import { Checkbox, Field, FormMessage, Select } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { APPLICATION_STATUSES, APPLICATION_STATUS_LABELS } from '@/lib/constants/domain'

const initial: ImportState = {}

export interface FieldOption {
  key: string
  label: string
}

/**
 * The file lives in component state, not in the form: React resets a form after its
 * action completes, which would otherwise clear the file input between "preview" and
 * "import". Each submission builds its own FormData from state and sends the same file.
 */
interface Props {
  programId: string
  programSlug: string
  fields: FieldOption[]
}

export function ImportApplications(props: Props) {
  // Remounting is the only clean way to empty useActionState's result for a second run.
  const [run, setRun] = useState(0)
  return <ImportFlow key={run} {...props} onReset={() => setRun((n) => n + 1)} />
}

function ImportFlow({ programId, programSlug, fields, onReset }: Props & { onReset: () => void }) {
  const [state, action, pending] = useActionState(importApplicationsAction, initial)
  const [file, setFile] = useState<File | null>(null)
  const [mapping, setMapping] = useState<Record<string, number>>({})
  const [defaultStatus, setDefaultStatus] = useState('SUBMITTED')
  const [updateExisting, setUpdateExisting] = useState(true)
  const [overwriteProfile, setOverwriteProfile] = useState(false)
  const [keepExtra, setKeepExtra] = useState(true)
  const [intent, setIntent] = useState<'preview' | 'commit'>('preview')
  const inputRef = useRef<HTMLInputElement>(null)

  // Adopt the server's suggested mapping whenever it reads a new file.
  const suggested = state.mapping
  useEffect(() => {
    if (suggested) setMapping(suggested as Record<string, number>)
  }, [suggested])

  const send = (next: 'preview' | 'commit', withMapping: boolean) => {
    if (!file) return
    setIntent(next)
    const fd = new FormData()
    fd.set('programId', programId)
    fd.set('intent', next)
    fd.set('file', file)
    if (withMapping) fd.set('mapping', JSON.stringify(mapping))
    fd.set('defaultStatus', defaultStatus)
    if (updateExisting) fd.set('updateExisting', 'on')
    if (overwriteProfile) fd.set('overwriteProfile', 'on')
    fd.set('keepExtra', keepExtra ? 'on' : 'off')
    startTransition(() => action(fd))
  }

  const headers = state.headers ?? []
  const counts = state.counts
  const done = state.stage === 'done' && state.result

  if (done && state.result) {
    const r = state.result
    return (
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-lg bg-ok/10 p-4 ring-1 ring-ok/30 ring-inset">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-ok" />
          <div>
            <p className="text-[14px] font-medium text-ink-50">{state.success}</p>
            <p className="mt-1 text-[12.5px] text-ink-300">
              From <span className="font-mono">{state.fileName}</span>. No emails were sent. New accounts are
              “invited” with no password until you set one from their account page.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Count label="Applications added" value={r.applicationsCreated} tone="success" />
          <Count label="Applications updated" value={r.applicationsUpdated} tone="info" />
          <Count label="Left unchanged" value={r.applicationsSkipped} />
          <Count label="New accounts" value={r.accountsCreated} tone="accent" />
          <Count label="Rows failed" value={r.failed.length} tone={r.failed.length ? 'danger' : undefined} />
        </div>
        {r.failed.length > 0 && (
          <IssueList issues={r.failed.map((f) => ({ row: f.row, message: f.message, level: 'error' as const }))} />
        )}
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/applications?program=${programId}`}
            className="grad-primary inline-flex h-9.5 items-center rounded-[10px] px-4 text-sm font-medium text-white"
          >
            Open the applications
          </Link>
          <Button type="button" variant="secondary" onClick={onReset}>
            Import another sheet
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <FormMessage message={state.error} tone="error" />

      {/* ── 1. file ─────────────────────────────────────────────────────── */}
      <section>
        <h3 className="mb-1 text-[13px] font-semibold text-ink-50">1. Choose the sheet</h3>
        <p className="mb-3 text-[12.5px] text-ink-400">
          A <strong className="text-ink-200">.csv</strong> or <strong className="text-ink-200">.xlsx</strong> export —
          Google Forms, Typeform, Excel or this platform’s own export. The first row must be the column headers; only
          the first worksheet is read. Up to 5,000 rows.
        </p>
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-ink-600 bg-ink-900 px-4 py-4 transition-colors hover:border-brand-400">
          <FileSpreadsheet className="size-6 shrink-0 text-ink-400" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] text-ink-100">{file ? file.name : 'Click to choose a file'}</span>
            <span className="text-[12px] text-ink-500">
              {file ? `${(file.size / 1024).toFixed(0)} KB` : 'CSV or XLSX, up to 10 MB'}
            </span>
          </span>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null
              setFile(f)
              setMapping({})
            }}
          />
          <span className="rounded-md bg-ink-800 px-3 py-1.5 text-[12.5px] text-ink-200 ring-1 ring-ink-600 ring-inset">Browse</span>
        </label>
        {file && !headers.length && (
          <div className="mt-3">
            <Button type="button" variant="primary" disabled={pending} onClick={() => send('preview', false)}>
              <Upload className="size-4" />
              {pending ? 'Reading…' : 'Read the sheet'}
            </Button>
          </div>
        )}
      </section>

      {headers.length > 0 && (
        <>
          {/* ── 2. mapping ───────────────────────────────────────────────── */}
          <section>
            <h3 className="mb-1 text-[13px] font-semibold text-ink-50">2. Match the columns</h3>
            <p className="mb-3 text-[12.5px] text-ink-400">
              Guessed from the headers in <span className="font-mono">{state.fileName}</span> ({state.totalRows} rows).
              Only <strong className="text-ink-200">Email</strong> is required — it is how a row is matched to an
              existing account or becomes a new one.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {fields.map((f) => (
                <Field key={f.key} label={f.label} htmlFor={`map-${f.key}`} required={f.key === 'email'}>
                  <Select
                    id={`map-${f.key}`}
                    value={String(mapping[f.key] ?? -1)}
                    onChange={(e) => setMapping((m) => ({ ...m, [f.key]: Number(e.target.value) }))}
                    className="h-9 py-1 text-[13px]"
                  >
                    <option value="-1">— not in this sheet —</option>
                    {headers.map((h, i) => (
                      <option key={`${h}-${i}`} value={i}>
                        {h}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
            </div>
          </section>

          {/* ── 3. options ───────────────────────────────────────────────── */}
          <section className="space-y-3">
            <h3 className="text-[13px] font-semibold text-ink-50">3. Decide how to apply it</h3>
            <Field
              label="Status for rows with no status"
              htmlFor="defaultStatus"
              hint="Rows that carry a status (Shortlisted, Rejected, Confirmed …) use their own."
              className="max-w-sm"
            >
              <Select id="defaultStatus" value={defaultStatus} onChange={(e) => setDefaultStatus(e.target.value)}>
                {APPLICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {APPLICATION_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Checkbox
              checked={updateExisting}
              onChange={(e) => setUpdateExisting(e.target.checked)}
              label="Update applications that already exist"
              description="Use this to push a round of decisions: the sheet’s status, notes, score and challenges overwrite the current ones. Off = existing applications are left alone."
            />
            <Checkbox
              checked={overwriteProfile}
              onChange={(e) => setOverwriteProfile(e.target.checked)}
              label="Overwrite profile details of existing accounts"
              description="Off = only empty fields (phone, organisation …) are filled in; what a person typed into their own profile is kept."
            />
            <Checkbox
              checked={keepExtra}
              onChange={(e) => setKeepExtra(e.target.checked)}
              label="Keep every other column as an application answer"
              description="Solution title, approach, tech stack — anything not matched above is stored on the application, not thrown away."
            />
            <div>
              <Button type="button" variant="secondary" disabled={pending} onClick={() => send('preview', true)}>
                {pending && intent === 'preview' ? 'Checking…' : 'Check again with these settings'}
              </Button>
            </div>
          </section>

          {/* ── 4. preview ───────────────────────────────────────────────── */}
          {counts && (
            <section className="space-y-4">
              <h3 className="text-[13px] font-semibold text-ink-50">4. Review, then import</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                <Count label="Rows to import" value={counts.records} />
                <Count label="New applications" value={counts.newApplications} tone="success" />
                <Count label="Already applied" value={counts.existingApplications} tone="info" />
                <Count label="New accounts" value={counts.newAccounts} tone="accent" />
                <Count label="Skipped (errors)" value={counts.errors} tone={counts.errors ? 'danger' : undefined} />
                <Count label="Warnings" value={counts.warnings} tone={counts.warnings ? 'warning' : undefined} />
              </div>

              {state.sample && state.sample.length > 0 && (
                <div className="overflow-hidden rounded-lg ring-1 ring-ink-700 ring-inset">
                  <Table>
                    <THead>
                      <TH width="56px">Row</TH>
                      <TH>Name</TH>
                      <TH>Email</TH>
                      <TH>Status</TH>
                      <TH>Challenges</TH>
                      <TH>Outcome</TH>
                    </THead>
                    <TBody>
                      {state.sample.map((s) => (
                        <TR key={s.row}>
                          <TD className="tnum text-[12px] text-ink-500">{s.row}</TD>
                          <TD className="text-[13px] text-ink-100">{s.name}</TD>
                          <TD className="text-[12.5px] text-ink-300">{s.email}</TD>
                          <TD className="text-[12px]">{s.status}</TD>
                          <TD className="font-mono text-[11.5px] text-ink-400">{s.challenges || '—'}</TD>
                          <TD>
                            <Badge
                              tone={
                                s.outcome === 'new account' ? 'accent' : s.outcome === 'new application' ? 'success' : s.outcome === 'update' ? 'info' : 'neutral'
                              }
                            >
                              {s.outcome}
                            </Badge>
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                  {state.counts && state.counts.records > state.sample.length && (
                    <p className="border-t border-ink-700 px-4 py-2 text-[12px] text-ink-500">
                      Showing the first {state.sample.length} of {state.counts.records}.
                    </p>
                  )}
                </div>
              )}

              {state.issues && state.issues.length > 0 && <IssueList issues={state.issues} />}

              <div className="flex flex-wrap items-center gap-3 border-t border-ink-700 pt-4">
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  disabled={pending || counts.records === 0}
                  onClick={() => send('commit', true)}
                >
                  <Upload className="size-4" />
                  {pending && intent === 'commit' ? 'Importing…' : `Import ${counts.records} row${counts.records === 1 ? '' : 's'}`}
                </Button>
                <span className="text-[12.5px] text-ink-500">
                  Statuses are set directly, outside the screening rules. The whole import is one audited entry.
                </span>
              </div>
            </section>
          )}
        </>
      )}

      <p className="text-[12px] text-ink-500">
        Need a template? Export the current applications from{' '}
        <Link href={`/applications?program=${programId}`} className="text-signal-400 hover:text-signal-300">
          the applications list
        </Link>{' '}
        — that CSV re-imports as-is. Program: <span className="font-mono">{programSlug}</span>.
      </p>
    </div>
  )
}

function Count({ label, value, tone }: { label: string; value: number; tone?: 'success' | 'info' | 'accent' | 'danger' | 'warning' }) {
  const color =
    tone === 'success' ? 'text-ok' : tone === 'danger' ? 'text-bad' : tone === 'warning' ? 'text-warn' : tone === 'info' ? 'text-series-1' : tone === 'accent' ? 'text-signal-400' : 'text-ink-50'
  return (
    <div className="rounded-lg bg-ink-900 px-3 py-2.5 ring-1 ring-ink-700 ring-inset">
      <div className="text-[10.5px] font-medium tracking-[0.08em] text-ink-500 uppercase">{label}</div>
      <div className={`tnum mt-0.5 text-lg font-semibold ${color}`}>{value.toLocaleString('en-IN')}</div>
    </div>
  )
}

function IssueList({ issues }: { issues: Array<{ row: number; message: string; level: 'error' | 'warning' }> }) {
  return (
    <div className="max-h-72 overflow-y-auto rounded-lg bg-ink-900 ring-1 ring-ink-700 ring-inset">
      <ul className="divide-y divide-ink-700/70">
        {issues.map((i, n) => (
          <li key={`${i.row}-${n}`} className="flex items-start gap-2.5 px-3.5 py-2 text-[12.5px]">
            <AlertTriangle className={`mt-0.5 size-3.5 shrink-0 ${i.level === 'error' ? 'text-bad' : 'text-warn'}`} />
            <span className="tnum w-14 shrink-0 text-ink-500">Row {i.row}</span>
            <span className="text-ink-200">{i.message}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

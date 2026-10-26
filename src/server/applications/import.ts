'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { findOrCreateApplicant } from '@/server/users/accounts'
import {
  IMPORT_FIELDS,
  buildRecords,
  readSheet,
  suggestMapping,
  type ImportIssue,
  type ImportMapping,
} from '@/server/applications/sheet'
import { APPLICATION_STATUSES, type ApplicationStatus } from '@/lib/constants/domain'

export interface ImportPreviewRow {
  row: number
  name: string
  email: string
  status: string
  challenges: string
  outcome: 'new account' | 'new application' | 'update' | 'unchanged'
}

export interface ImportState {
  error?: string
  success?: string
  stage?: 'preview' | 'done'
  fileName?: string
  headers?: string[]
  mapping?: ImportMapping
  totalRows?: number
  counts?: {
    records: number
    newAccounts: number
    newApplications: number
    existingApplications: number
    errors: number
    warnings: number
    extraColumns: number
  }
  issues?: ImportIssue[]
  sample?: ImportPreviewRow[]
  result?: {
    accountsCreated: number
    applicationsCreated: number
    applicationsUpdated: number
    applicationsSkipped: number
    failed: Array<{ row: number; message: string }>
  }
}

function parseMapping(raw: FormDataEntryValue | null, headers: string[]): ImportMapping {
  const suggested = suggestMapping(headers)
  if (typeof raw !== 'string' || !raw) return suggested
  try {
    const given = JSON.parse(raw) as Record<string, unknown>
    const mapping = { ...suggested }
    for (const f of IMPORT_FIELDS) {
      const v = Number(given[f.key])
      mapping[f.key] = Number.isInteger(v) && v >= -1 && v < headers.length ? v : -1
    }
    return mapping
  } catch {
    return suggested
  }
}

/**
 * Import an applications sheet into a program.
 *
 * Two passes over the same file. `intent=preview` reads and classifies without writing
 * anything; `intent=commit` does the writes. The client keeps the File and sends it again
 * rather than trusting a JSON copy of the rows it was shown — so what is written is always
 * what the server itself parsed.
 *
 * Imports set status directly, without walking the screening state machine: a sheet
 * records decisions already taken elsewhere. That is exactly why the permission is
 * separate from `application:decide`, and why every import is one audited, critical event.
 */
export async function importApplicationsAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  try {
    const actor = await requireActor()
    const programId = String(formData.get('programId') ?? '')
    const intent = formData.get('intent') === 'commit' ? 'commit' : 'preview'

    const program = await db.program.findUnique({
      where: { id: programId },
      select: { id: true, name: true, slug: true },
    })
    if (!program) return { error: 'Program not found.' }

    await requirePermission(actor, 'application:import', { programId })

    const file = formData.get('file')
    if (!(file instanceof File) || file.size === 0) return { error: 'Choose a .csv or .xlsx file to import.' }

    const sheet = readSheet(file.name, Buffer.from(await file.arrayBuffer()))
    const mapping = parseMapping(formData.get('mapping'), sheet.headers)

    if (mapping.email < 0) {
      return {
        stage: 'preview',
        fileName: file.name,
        headers: sheet.headers,
        mapping,
        totalRows: sheet.rows.length,
        error: 'Pick the column that holds the applicant’s email — it is how accounts are matched.',
      }
    }

    const defaultStatusRaw = String(formData.get('defaultStatus') ?? 'SUBMITTED')
    const defaultStatus: ApplicationStatus = (APPLICATION_STATUSES as readonly string[]).includes(defaultStatusRaw)
      ? (defaultStatusRaw as ApplicationStatus)
      : 'SUBMITTED'
    const updateExisting = formData.get('updateExisting') === 'on'
    const overwriteProfile = formData.get('overwriteProfile') === 'on'
    const keepExtra = formData.get('keepExtra') !== 'off'

    const challenges = await db.challenge.findMany({
      where: { programId },
      select: { id: true, code: true, name: true },
    })
    const codeById = new Map(challenges.map((c) => [c.id, c.code]))

    const { records, issues } = buildRecords(sheet, mapping, challenges, { keepExtra })

    const emails = records.map((r) => r.email)
    const [users, applications] = await Promise.all([
      db.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true } }),
      db.application.findMany({
        where: { programId, user: { email: { in: emails } } },
        select: { id: true, status: true, user: { select: { email: true } } },
      }),
    ])
    const existingUsers = new Set(users.map((u) => u.email))
    const existingApps = new Map(applications.map((a) => [a.user.email, a]))

    const extraColumns = new Set(records.flatMap((r) => r.extra.map((e) => e.key))).size

    if (intent === 'preview') {
      return {
        stage: 'preview',
        fileName: file.name,
        headers: sheet.headers,
        mapping,
        totalRows: sheet.rows.length,
        counts: {
          records: records.length,
          newAccounts: records.filter((r) => !existingUsers.has(r.email)).length,
          newApplications: records.filter((r) => !existingApps.has(r.email)).length,
          existingApplications: records.filter((r) => existingApps.has(r.email)).length,
          errors: issues.filter((i) => i.level === 'error').length,
          warnings: issues.filter((i) => i.level === 'warning').length,
          extraColumns,
        },
        issues: issues.slice(0, 200),
        sample: records.slice(0, 12).map((r) => ({
          row: r.row,
          name: r.name,
          email: r.email,
          status: r.status ?? `${defaultStatus} (default)`,
          challenges: r.challengeIds.map((id) => codeById.get(id)).join(', '),
          outcome: !existingUsers.has(r.email)
            ? 'new account'
            : !existingApps.has(r.email)
              ? 'new application'
              : updateExisting
                ? 'update'
                : 'unchanged',
        })),
      }
    }

    // ── commit ───────────────────────────────────────────────────────────
    const result = {
      accountsCreated: 0,
      applicationsCreated: 0,
      applicationsUpdated: 0,
      applicationsSkipped: 0,
      failed: [] as Array<{ row: number; message: string }>,
    }
    const now = new Date()

    // One transaction per row: a bad row fails alone instead of rolling back the other
    // 1,999, and the result screen can name it.
    for (const r of records) {
      try {
        await db.$transaction(async (tx) => {
          const { userId, created } = await findOrCreateApplicant(
            tx,
            {
              email: r.email,
              name: r.name,
              phone: r.phone,
              organisation: r.organisation,
              designation: r.designation,
              location: r.location,
              category: r.category,
              linkedinUrl: r.linkedinUrl,
              githubUrl: r.githubUrl,
            },
            { overwrite: overwriteProfile },
          )
          if (created) result.accountsCreated++

          const existing = await tx.application.findUnique({
            where: { programId_userId: { programId, userId } },
            select: { id: true },
          })

          if (existing && !updateExisting) {
            result.applicationsSkipped++
            return
          }

          const fields = {
            ...(r.category ? { category: r.category } : {}),
            ...(r.teamName ? { isTeamApplication: true, proposedTeamName: r.teamName } : {}),
            ...(r.teamSize ? { proposedTeamSize: r.teamSize } : {}),
            ...(r.reviewNotes ? { reviewNotes: r.reviewNotes } : {}),
            ...(r.screeningScore !== null ? { screeningScore: r.screeningScore } : {}),
          }

          let applicationId: string
          if (existing) {
            applicationId = existing.id
            await tx.application.update({
              where: { id: existing.id },
              data: {
                ...fields,
                ...(r.status ? { status: r.status, reviewedAt: now, reviewedById: actor.id } : {}),
              },
            })
            result.applicationsUpdated++
          } else {
            const status = r.status ?? defaultStatus
            const created = await tx.application.create({
              data: {
                programId,
                userId,
                source: 'IMPORT',
                status,
                submittedAt: status === 'DRAFT' ? null : (r.submittedAt ?? now),
                ...fields,
                ...(r.status && !['DRAFT', 'SUBMITTED'].includes(r.status)
                  ? { reviewedAt: now, reviewedById: actor.id }
                  : {}),
              },
              select: { id: true },
            })
            applicationId = created.id
            result.applicationsCreated++
          }

          if (r.challengeIds.length) {
            await tx.applicationChallengePreference.deleteMany({ where: { applicationId } })
            await tx.applicationChallengePreference.createMany({
              data: r.challengeIds.map((challengeId, i) => ({ applicationId, challengeId, rank: i + 1 })),
            })
          }

          for (const e of r.extra) {
            await tx.applicationAnswer.upsert({
              where: { applicationId_fieldKey: { applicationId, fieldKey: e.key } },
              create: { applicationId, fieldKey: e.key, value: e.value },
              update: { value: e.value },
            })
          }
        })
      } catch (e) {
        result.failed.push({ row: r.row, message: e instanceof Error ? e.message.split('\n').pop()!.slice(0, 200) : 'Failed' })
      }
    }

    await audit(actor, {
      action: 'application.imported',
      objectType: 'Program',
      objectId: programId,
      programId,
      summary: `Imported “${file.name}” into ${program.name}: ${result.applicationsCreated} added, ${result.applicationsUpdated} updated, ${result.accountsCreated} new accounts${result.failed.length ? `, ${result.failed.length} failed` : ''}`,
      newValue: {
        fileName: file.name,
        rows: sheet.rows.length,
        defaultStatus,
        updateExisting,
        overwriteProfile,
        ...result,
        failed: result.failed.slice(0, 50),
      },
    })

    revalidatePath('/applications')
    revalidatePath('/participants')
    revalidatePath(`/programs/${program.slug}`)

    return {
      stage: 'done',
      fileName: file.name,
      result,
      success: `Import finished — ${result.applicationsCreated} added, ${result.applicationsUpdated} updated, ${result.applicationsSkipped} left unchanged.`,
    }
  } catch (e) {
    if (e instanceof AuthorizationError) return { error: e.message }
    console.error('[import]', e)
    return { error: e instanceof Error ? e.message : 'The import failed.' }
  }
}

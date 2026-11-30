import 'server-only'
import { headers } from 'next/headers'
import { db } from '@/server/db'
import type { Actor } from '@/server/auth/session'

/**
 * Append-only audit trail. Rows are never updated or deleted.
 *
 * Writing an audit row must never break the action it records, so every call is wrapped —
 * a failed audit write is logged to the console, not thrown to the user.
 */

export const AUDIT_ACTIONS = [
  'user.registered',
  'user.login',
  'user.login_failed',
  'user.logout',
  'user.role_granted',
  'user.role_revoked',
  'program.created',
  'program.updated',
  'program.status_changed',
  'program.published',
  'challenge.created',
  'challenge.updated',
  'application.submitted',
  'application.status_changed',
  'application.reviewed',
  'team.created',
  'team.member_added',
  'team.member_removed',
  'team.invitation_sent',
  'team.invitation_accepted',
  'nda.accepted',
  'resource.accessed',
  'repository.connected',
  'repository.synced',
  'solution.created',
  'solution.updated',
  'artifact.added',
  'artifact.removed',
  'submission.created',
  'submission.checked',
  'submission.locked',
  'submission.reopened',
  'mentor.assigned',
  'mentor.session_logged',
  'jury.assigned',
  'jury.viewed_solution',
  'jury.conflict_declared',
  'evaluation.submitted',
  'evaluation.updated',
  'evaluation.anomaly_flagged',
  'results.locked',
  'winner.announced',
  'prize.recorded',
  'pilot.created',
  'pilot.status_changed',
  'announcement.sent',
  'ticket.created',
  'ticket.status_changed',
  'checkin.recorded',
  'report.generated',
  'ai.job_run',
  'intake.submitted',
  'intake.status_changed',
  'intake.refined',
  'intake.converted',
  'sandbox.resource_created',
  'sandbox.resource_updated',
  'sandbox.key_issued',
  'sandbox.key_revoked',
  'sandbox.dataset_downloaded',
  'microsite.section_changed',
  'faq.changed',
  'lead.captured',
  'lead.status_changed',
  'jury.invited',
  'jury.invitation_accepted',
  'jury.invitation_declined',
  'user.created',
  'user.signin_link_sent',
  'showcase.seeded',
  'user.updated',
  'user.status_changed',
  'user.password_set',
  'application.created',
  'application.updated',
  'application.status_overridden',
  'application.deleted',
  'application.imported',
  'team.updated',
  'team.lead_changed',
  'challenge.deleted',
  'intake.updated',
] as const

export type AuditAction = (typeof AUDIT_ACTIONS)[number]

export interface AuditInput {
  action: AuditAction
  objectType: string
  objectId?: string | null
  programId?: string | null
  summary?: string
  oldValue?: unknown
  newValue?: unknown
}

export async function audit(actor: Actor | null, input: AuditInput): Promise<void> {
  try {
    let ip: string | null = null
    let userAgent: string | null = null
    try {
      const hdrs = await headers()
      ip = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
      userAgent = hdrs.get('user-agent')?.slice(0, 250) ?? null
    } catch {
      // Outside a request context (seed scripts, jobs) — no request metadata to record.
    }

    await db.auditLog.create({
      data: {
        actorUserId: actor?.id ?? null,
        actorLabel: actor ? `${actor.name} <${actor.email}>` : 'system',
        action: input.action,
        objectType: input.objectType,
        objectId: input.objectId ?? null,
        programId: input.programId ?? null,
        summary: input.summary ?? null,
        oldValue: input.oldValue === undefined ? null : JSON.stringify(input.oldValue),
        newValue: input.newValue === undefined ? null : JSON.stringify(input.newValue),
        ip,
        userAgent,
      },
    })
  } catch (error) {
    console.error('[audit] failed to write entry', input.action, error)
  }
}

/** Human labels for the audit log UI. */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  'user.registered': 'Participant registered',
  'user.login': 'Signed in',
  'user.login_failed': 'Failed sign-in attempt',
  'user.logout': 'Signed out',
  'user.role_granted': 'Role granted',
  'user.role_revoked': 'Role revoked',
  'program.created': 'Program created',
  'program.updated': 'Program updated',
  'program.status_changed': 'Program status changed',
  'program.published': 'Microsite published',
  'challenge.created': 'Challenge created',
  'challenge.updated': 'Challenge updated',
  'application.submitted': 'Application submitted',
  'application.status_changed': 'Application status changed',
  'application.reviewed': 'Application reviewed',
  'team.created': 'Team created',
  'team.member_added': 'Team member added',
  'team.member_removed': 'Team member removed',
  'team.invitation_sent': 'Team invitation sent',
  'team.invitation_accepted': 'Team invitation accepted',
  'nda.accepted': 'NDA accepted',
  'resource.accessed': 'Resource accessed',
  'repository.connected': 'Repository connected',
  'repository.synced': 'Repository synced',
  'solution.created': 'Solution created',
  'solution.updated': 'Solution updated',
  'artifact.added': 'Artifact added',
  'artifact.removed': 'Artifact removed',
  'submission.created': 'Submission created',
  'submission.checked': 'Submission check run',
  'submission.locked': 'Submission locked',
  'submission.reopened': 'Submission reopened',
  'mentor.assigned': 'Mentor assigned',
  'mentor.session_logged': 'Mentor session logged',
  'jury.assigned': 'Jury assigned',
  'jury.viewed_solution': 'Jury viewed solution',
  'jury.conflict_declared': 'Conflict of interest declared',
  'evaluation.submitted': 'Evaluation submitted',
  'evaluation.updated': 'Evaluation updated',
  'evaluation.anomaly_flagged': 'Scoring anomaly flagged',
  'results.locked': 'Results locked',
  'winner.announced': 'Winner announced',
  'prize.recorded': 'Prize recorded',
  'pilot.created': 'Pilot created',
  'pilot.status_changed': 'Pilot status changed',
  'announcement.sent': 'Announcement sent',
  'ticket.created': 'Ticket created',
  'ticket.status_changed': 'Ticket status changed',
  'checkin.recorded': 'Check-in recorded',
  'report.generated': 'Report generated',
  'ai.job_run': 'AI job run',
  'intake.submitted': 'Problem statement submitted',
  'intake.status_changed': 'Problem intake status changed',
  'intake.refined': 'Problem statement refined',
  'intake.converted': 'Problem converted to challenge',
  'sandbox.resource_created': 'Sandbox resource published',
  'sandbox.resource_updated': 'Sandbox resource updated',
  'sandbox.key_issued': 'Sandbox credentials issued',
  'sandbox.key_revoked': 'Sandbox credentials revoked',
  'sandbox.dataset_downloaded': 'Sandbox dataset downloaded',
  'microsite.section_changed': 'Microsite section changed',
  'faq.changed': 'FAQ changed',
  'lead.captured': 'Enquiry captured',
  'lead.status_changed': 'Enquiry status changed',
  'jury.invited': 'Juror invited',
  'jury.invitation_accepted': 'Juror accepted invitation',
  'jury.invitation_declined': 'Juror declined invitation',
  'user.created': 'Account created',
  'user.signin_link_sent': 'Sign-in link emailed',
  'showcase.seeded': 'Sample T-Hub programmes added',
  'user.updated': 'Account updated',
  'user.status_changed': 'Account status changed',
  'user.password_set': 'Password set by an administrator',
  'application.created': 'Application added by hand',
  'application.updated': 'Application edited',
  'application.status_overridden': 'Application status overridden',
  'application.deleted': 'Application deleted',
  'application.imported': 'Applications imported from a sheet',
  'team.updated': 'Team edited',
  'team.lead_changed': 'Team lead changed',
  'challenge.deleted': 'Challenge deleted',
  'intake.updated': 'Problem intake edited',
}

/** Actions that should stand out in the audit feed. */
export const CRITICAL_ACTIONS = new Set([
  'submission.locked',
  'submission.reopened',
  'results.locked',
  'jury.conflict_declared',
  'winner.announced',
  'user.role_granted',
  'user.login_failed',
  'intake.converted',
  'sandbox.key_issued',
  'sandbox.key_revoked',
  'user.password_set',
  'application.status_overridden',
  'application.deleted',
  'application.imported',
  'challenge.deleted',
])

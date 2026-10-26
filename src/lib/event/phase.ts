/**
 * Event phase derivation.
 *
 * Pure, and deliberately in a module with no 'use client' directive so both the server
 * (rendering a badge) and the client (running the ticking clock) can call it.
 */

export type CountdownPhase =
  | 'UPCOMING'
  | 'LIVE'
  | 'CLOSING_SOON'
  | 'SUBMISSION_CLOSED'
  | 'EVALUATION'
  | 'COMPLETED'

export const PHASE_LABELS: Record<CountdownPhase, string> = {
  UPCOMING: 'Starts in',
  LIVE: 'Time remaining',
  CLOSING_SOON: 'Submissions close in',
  SUBMISSION_CLOSED: 'Submissions closed',
  EVALUATION: 'Evaluation in progress',
  COMPLETED: 'Completed',
}

export const PHASE_BADGE: Record<CountdownPhase, string> = {
  UPCOMING: 'Upcoming',
  LIVE: 'Live',
  CLOSING_SOON: 'Closing soon',
  SUBMISSION_CLOSED: 'Submissions closed',
  EVALUATION: 'Evaluation',
  COMPLETED: 'Completed',
}

export interface PhaseInput {
  status: string
  startAt: Date | string
  endAt: Date | string
  submissionDeadlineAt?: Date | string | null
}

export function derivePhase(program: PhaseInput): { phase: CountdownPhase; target: Date } {
  const now = Date.now()
  const start = new Date(program.startAt)
  const end = new Date(program.endAt)
  const deadline = program.submissionDeadlineAt ? new Date(program.submissionDeadlineAt) : end

  if (['COMPLETED', 'POST_PROGRAM', 'ARCHIVED'].includes(program.status)) {
    return { phase: 'COMPLETED', target: end }
  }
  if (program.status === 'EVALUATION') return { phase: 'EVALUATION', target: end }
  if (now < start.getTime()) return { phase: 'UPCOMING', target: start }
  if (now > deadline.getTime()) return { phase: 'SUBMISSION_CLOSED', target: deadline }
  if (deadline.getTime() - now < 6 * 3600 * 1000) return { phase: 'CLOSING_SOON', target: deadline }
  return { phase: 'LIVE', target: deadline }
}

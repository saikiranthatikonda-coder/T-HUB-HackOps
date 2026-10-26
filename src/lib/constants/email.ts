/**
 * Email template vocabulary.
 *
 * Deliberately here rather than beside the renderer. The renderer is `server-only` — it
 * reaches the transport and the database — but the composer is a client component that
 * needs the list of templates and their labels. Importing the renderer from the client
 * pulls `server-only` into a browser bundle and the build refuses, correctly.
 *
 * So the names live here, where both sides can read them, and the rendering lives in
 * src/server/email/templates.ts, where only the server can.
 */

export const EMAIL_TEMPLATES = [
  'WELCOME',
  'APPLICATION_RECEIVED',
  'APPLICATION_SHORTLISTED',
  'APPLICATION_NOT_SELECTED',
  'CONFIRMATION_REMINDER',
  'JOINING_INSTRUCTIONS',
  'PROGRAM_UPDATE',
  'SUBMISSION_REMINDER',
  'SUBMISSION_RECEIVED',
  'EVALUATION_COMPLETE',
  'RESULTS_ANNOUNCED',
  'FEEDBACK_REQUEST',
] as const
export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number]

export const EMAIL_TEMPLATE_LABELS: Record<EmailTemplate, string> = {
  WELCOME: 'Welcome — after registration',
  APPLICATION_RECEIVED: 'Application received',
  APPLICATION_SHORTLISTED: 'Shortlisted — you are in',
  APPLICATION_NOT_SELECTED: 'Not selected this time',
  CONFIRMATION_REMINDER: 'Confirm your place (reminder)',
  JOINING_INSTRUCTIONS: 'Joining instructions',
  PROGRAM_UPDATE: 'Program update / announcement',
  SUBMISSION_REMINDER: 'Submission deadline reminder',
  SUBMISSION_RECEIVED: 'Submission locked — confirmation',
  EVALUATION_COMPLETE: 'Your evaluation is complete',
  RESULTS_ANNOUNCED: 'Results announced',
  FEEDBACK_REQUEST: 'Tell us how it went',
}

export const EMAIL_TEMPLATE_HINTS: Record<EmailTemplate, string> = {
  WELCOME: 'Sent once, when someone registers on the platform.',
  APPLICATION_RECEIVED: 'Acknowledges an application and sets the expectation for what happens next.',
  APPLICATION_SHORTLISTED:
    'Carries the confirmation deadline — the single most-ignored date in any hackathon.',
  APPLICATION_NOT_SELECTED: 'Honest, short, and points at the next program. No false encouragement.',
  CONFIRMATION_REMINDER: 'For shortlisted applicants who have not confirmed yet.',
  JOINING_INSTRUCTIONS: 'Venue, timings, what to bring, what to set up beforehand.',
  PROGRAM_UPDATE: 'The general-purpose one. Needs a subject and a message of your own.',
  SUBMISSION_REMINDER: 'Countdown to the deadline, with the team’s own outstanding items.',
  SUBMISSION_RECEIVED: 'Confirms the lock and lists exactly what was captured.',
  EVALUATION_COMPLETE: 'Releases the team’s own scores and the jury’s written comments.',
  RESULTS_ANNOUNCED: 'Goes to everyone once results are locked.',
  FEEDBACK_REQUEST: 'The post-event survey, which is where the NPS in the report comes from.',
}

/** Audience segments the composer can target. Resolved to people server-side. */
export const EMAIL_AUDIENCES = [
  'ALL',
  'PARTICIPANTS',
  'CONFIRMED',
  'SHORTLISTED',
  'UNCONFIRMED',
  'TEAM_LEADS',
  'NO_SUBMISSION',
  'MENTORS',
  'JURY',
  'CORPORATE',
] as const
export type EmailAudience = (typeof EMAIL_AUDIENCES)[number]

export const EMAIL_AUDIENCE_LABELS: Record<EmailAudience, string> = {
  ALL: 'Everyone connected to the program',
  PARTICIPANTS: 'All applicants',
  CONFIRMED: 'Confirmed participants',
  SHORTLISTED: 'Shortlisted applicants',
  UNCONFIRMED: 'Shortlisted but not yet confirmed',
  TEAM_LEADS: 'Team leads only',
  NO_SUBMISSION: 'Teams with no locked submission',
  MENTORS: 'Mentors',
  JURY: 'Jury',
  CORPORATE: 'Client stakeholders',
}

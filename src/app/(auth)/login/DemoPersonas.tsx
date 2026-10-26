import { ArrowRight } from 'lucide-react'
import { demoLoginAction } from '@/server/auth/actions'
import { Badge } from '@/components/ui/Badge'

/**
 * Role-based access control is only meaningful if you can see it from both sides.
 * These shortcuts exist so the same dataset can be viewed as an administrator, a juror
 * with pending work, a corporate client scoped to one organisation, and a team lead who
 * owns exactly one solution. Development only.
 */
const PERSONAS = [
  {
    email: 'admin@t-hub.co',
    role: 'Super Admin',
    name: 'Saikiran Thatikonda',
    note: 'Full platform. Command centre, audit log, settings.',
    tone: 'accent' as const,
  },
  {
    email: 'pm@t-hub.co',
    role: 'Program Manager',
    name: 'Ananya Krishnan',
    note: 'Build programs, screen applications, run evaluation.',
    tone: 'info' as const,
  },
  {
    email: 'lead.alpha@participants.hackops.dev',
    role: 'Team Lead',
    name: 'Team Alpha',
    note: 'Solution workspace, artifacts, submission lock.',
    tone: 'success' as const,
  },
  {
    email: 'jury1@jury.hackops.dev',
    role: 'Jury Member',
    name: '4 evaluations pending',
    note: 'Review solutions and score. Cannot see other jurors’ scores.',
    tone: 'purple' as const,
  },
  {
    email: 'chair@jury.hackops.dev',
    role: 'Jury Chair',
    name: 'Panel oversight',
    note: 'Scoring anomalies, fairness review, lock results.',
    tone: 'warning' as const,
  },
  {
    email: 'corporate@fegindia.com',
    role: 'Corporate Admin',
    name: 'FEG India Solutions',
    note: 'Scoped to FEG only — other programs are refused server-side.',
    tone: 'danger' as const,
  },
  {
    email: 'mentor1@mentors.hackops.dev',
    role: 'Mentor',
    name: 'Assigned teams',
    note: 'Sessions, blockers, readiness notes.',
    tone: 'info' as const,
  },
  {
    email: 'ops@t-hub.co',
    role: 'Operations',
    name: 'Meera Nair',
    note: 'Live event, check-in, helpdesk, venue.',
    tone: 'neutral' as const,
  },
]

export function DemoPersonas() {
  return (
    <div className="panel rise flex flex-col p-7">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-ink-50">Explore as a role</h2>
          <p className="mt-1 max-w-md text-[13px] leading-relaxed text-ink-400">
            The same FEG dataset, seen through eight different permission scopes. Every
            restriction is enforced on the server — try reaching another corporate’s program
            as the FEG admin and it is refused.
          </p>
        </div>
        <Badge tone="warning">Dev only</Badge>
      </div>

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {PERSONAS.map((p) => (
          <form key={p.email} action={demoLoginAction}>
            <input type="hidden" name="email" value={p.email} />
            <button
              type="submit"
              className="group w-full rounded-lg border border-ink-700 bg-ink-900 px-3.5 py-3 text-left transition-colors hover:border-ink-500 hover:bg-ink-800"
            >
              <div className="flex items-center justify-between gap-2">
                <Badge tone={p.tone}>{p.role}</Badge>
                <ArrowRight className="size-3.5 text-ink-600 transition-colors group-hover:text-signal-400" />
              </div>
              <div className="mt-2 truncate text-[13px] font-medium text-ink-50">{p.name}</div>
              <div className="mt-0.5 text-[11.5px] leading-snug text-ink-400">{p.note}</div>
            </button>
          </form>
        ))}
      </div>

      <p className="mt-5 border-t border-ink-700 pt-4 text-[12px] text-ink-500">
        All seeded accounts share the password{' '}
        <code className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-signal-300">hackops</code>.
        Set <code className="rounded bg-ink-800 px-1.5 py-0.5 font-mono">SEED_PASSWORD</code> to change it.
      </p>
    </div>
  )
}

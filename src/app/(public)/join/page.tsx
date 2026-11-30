import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Building2, Rocket } from 'lucide-react'
import { getActor } from '@/server/auth/session'
import { SiteFooter, SiteHeader } from '@/components/marketing/Site'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { ROLE_HOME } from '@/lib/constants/roles'
import { isHostKind } from '@/lib/constants/host'
import { RegisterCorporateForm } from '../host/[slug]/HostForms'
import { SolverForm } from './SolverForm'

export const metadata: Metadata = { title: 'Join T-Hub Innovation Challenges' }
export const dynamic = 'force-dynamic'

/** One door, two sides: hosts (corporates, governments, universities) post challenges, solvers take them on. */
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ as?: string; next?: string; type?: string }> }) {
  const [{ as, next, type }, actor] = await Promise.all([searchParams, getActor()])
  if (actor) redirect(ROLE_HOME.find((e) => actor.roles.includes(e.role))?.href ?? '/my')
  const side = as === 'company' ? 'company' : 'solver'
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : undefined

  return (
    <div className="min-h-dvh bg-paper-100 text-ink-50">
      <SiteHeader signedIn={false} home="/join" dark />
      <section className="relative overflow-hidden bg-[#0a0a0a] text-white">
        <div className="absolute inset-0" style={{ background: side === 'company'
          ? 'radial-gradient(46rem 26rem at 10% -10%, #ef482399, transparent 62%), radial-gradient(40rem 24rem at 95% 0%, #ff6a3d77, transparent 60%)'
          : 'radial-gradient(46rem 26rem at 10% -10%, #f03430aa, transparent 62%), radial-gradient(40rem 24rem at 95% 0%, #ffb34777, transparent 60%)' }} />
        <div className="grid-veil-light absolute inset-0 opacity-50" />
        <div className="relative mx-auto max-w-5xl px-4 pt-14 pb-10 text-center sm:px-6">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">
            {side === 'company' ? 'Bring a problem worth solving.' : 'Take on a real challenge.'}
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-[16px] text-white/70">
            {side === 'company'
              ? 'Corporate, government or university: create your profile, file your problem statement, and T-Hub will launch it as a live challenge once approved.'
              : 'One profile for every challenge. Apply with your idea, get shortlisted, build, and win.'}
          </p>
          <div className="mx-auto mt-8 inline-grid grid-cols-2 gap-1 rounded-2xl bg-white/10 p-1 ring-1 ring-white/15">
            <Link
              href={`/join?as=company${safeNext ? `&next=${encodeURIComponent(safeNext)}` : ''}`}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-[14px] font-semibold transition-colors ${side === 'company' ? 'bg-white text-[#1c1c1c]' : 'text-white/75 hover:text-white'}`}
            >
              <Building2 className="size-4" /> I’m a host
            </Link>
            <Link
              href={`/join?as=solver${safeNext ? `&next=${encodeURIComponent(safeNext)}` : ''}`}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-[14px] font-semibold transition-colors ${side === 'solver' ? 'bg-white text-[#1c1c1c]' : 'text-white/75 hover:text-white'}`}
            >
              <Rocket className="size-4" /> I’m a solver
            </Link>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Panel>
          <PanelHeader
            title={side === 'company' ? 'Create your host account' : 'Create your solver profile'}
            description={
              <>
                Already have an account?{' '}
                <Link href={`/login${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ''}`} className="font-medium text-signal-500">Sign in</Link>
              </>
            }
          />
          <PanelBody>{side === 'company' ? <RegisterCorporateForm event="" defaultKind={isHostKind(type) ? type : 'CORPORATE'} /> : <SolverForm next={safeNext} />}</PanelBody>
        </Panel>
      </main>
      <SiteFooter />
    </div>
  )
}

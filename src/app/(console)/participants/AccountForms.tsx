'use client'

import { useActionState, useState } from 'react'
import { KeyRound, Mail, Save, ShieldPlus, UserPlus, X } from 'lucide-react'
import {
  createUserAction,
  grantRoleAction,
  revokeRoleAction,
  sendSignInLinkAction,
  setPasswordAction,
  setUserStatusAction,
  updateProfileAction,
  type UserState,
} from '@/server/users/actions'
import { Field, FieldSet, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { APPLICANT_CATEGORIES, APPLICANT_CATEGORY_LABELS, APPLICATION_STATUSES, APPLICATION_STATUS_LABELS } from '@/lib/constants/domain'
import { CORPORATE_ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS, type Role } from '@/lib/constants/roles'

const initial: UserState = {}

export interface Option {
  id: string
  name: string
}

/** Roles that only make sense scoped to one program. */
const PROGRAM_SCOPABLE: Role[] = [
  'PROGRAM_MANAGER', 'PROGRAM_COORDINATOR', 'MENTOR', 'JURY_MEMBER', 'JURY_CHAIR', 'VOLUNTEER', 'OPERATIONS', 'FINANCE', 'VIEWER',
]

function ScopeFields({
  role,
  organizations,
  programs,
}: {
  role: Role
  organizations: Option[]
  programs: Option[]
}) {
  const corporate = CORPORATE_ROLES.includes(role)
  const programScoped = PROGRAM_SCOPABLE.includes(role)
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {corporate && (
        <Field label="Organisation" htmlFor="organizationId" required hint="Corporate users only ever see this organisation’s programs.">
          <Select id="organizationId" name="organizationId" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {programScoped && (
        <Field label="Limit to one program" htmlFor="programId" hint="Blank = every program. A scoped grant reaches only the program chosen.">
          <Select id="programId" name="programId" defaultValue="">
            <option value="">All programs</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </div>
  )
}

/**
 * Create an account. In `participant` mode the role is fixed and the person can be
 * enrolled into a program in the same step; in `staff` mode any role the actor is allowed
 * to grant is offered.
 */
export function CreateAccountForm({
  mode,
  grantableRoles,
  organizations,
  programs,
  defaultProgramId,
}: {
  mode: 'participant' | 'staff'
  grantableRoles: Role[]
  organizations: Option[]
  programs: Option[]
  defaultProgramId?: string
}) {
  const [state, action] = useActionState(createUserAction, initial)
  const [role, setRole] = useState<Role>(mode === 'participant' ? 'PARTICIPANT' : grantableRoles.includes('PROGRAM_MANAGER') ? 'PROGRAM_MANAGER' : grantableRoles[0])

  return (
    <form action={action} className="space-y-6">
      <FormMessage message={state.error} tone="error" />

      <FieldSet title="Person">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="name" required>
            <Input id="name" name="name" required maxLength={120} />
          </Field>
          <Field label="Email" htmlFor="email" required hint="They sign in with this.">
            <Input id="email" name="email" type="email" required maxLength={160} />
          </Field>
          <Field label="Phone" htmlFor="phone">
            <Input id="phone" name="phone" maxLength={40} />
          </Field>
          <Field label={mode === 'participant' ? 'Organisation / college' : 'Organisation'} htmlFor="organisation">
            <Input id="organisation" name="organisation" maxLength={160} />
          </Field>
          <Field label="Designation" htmlFor="designation">
            <Input id="designation" name="designation" maxLength={120} />
          </Field>
          {mode === 'participant' && (
            <Field label="Category" htmlFor="category">
              <Select id="category" name="category" defaultValue="">
                <option value="">—</option>
                {APPLICANT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {APPLICANT_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
      </FieldSet>

      <FieldSet title="Access">
        {mode === 'staff' ? (
          <>
            <Field label="Role" htmlFor="role" required hint={ROLE_DESCRIPTIONS[role]}>
              <Select id="role" name="role" value={role} onChange={(e) => setRole(e.target.value as Role)} required>
                {grantableRoles.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </Field>
            <ScopeFields role={role} organizations={organizations} programs={programs} />
          </>
        ) : (
          <input type="hidden" name="role" value="PARTICIPANT" />
        )}
        <Field
          label="Password"
          htmlFor="password"
          hint="Optional. With a password the account is active now. Without one it is created as invited and cannot sign in until you set one. Nothing is emailed."
        >
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} className="max-w-sm" />
        </Field>
      </FieldSet>

      {mode === 'participant' && programs.length > 0 && (
        <FieldSet title="Enrol in a program" description="Optional — creates their application in the same step.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Program" htmlFor="applyToProgramId">
              <Select id="applyToProgramId" name="applyToProgramId" defaultValue={defaultProgramId ?? ''}>
                <option value="">Don’t enrol</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Application status" htmlFor="applicationStatus">
              <Select id="applicationStatus" name="applicationStatus" defaultValue="SUBMITTED">
                {APPLICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {APPLICATION_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </FieldSet>
      )}

      <div className="border-t border-ink-700 pt-5">
        <SubmitButton variant="primary" pendingLabel="Creating…">
          <UserPlus className="size-4" />
          {mode === 'participant' ? 'Create participant' : 'Create account'}
        </SubmitButton>
      </div>
    </form>
  )
}

export interface EditableProfile {
  id: string
  name: string
  email: string
  phone: string | null
  organisation: string | null
  designation: string | null
  location: string | null
  bio: string | null
  education: string | null
  experienceYears: number | null
  category: string | null
  linkedinUrl: string | null
  githubUrl: string | null
  portfolioUrl: string | null
  skills: string[]
  organizationId: string | null
}

export function ProfileForm({
  profile,
  organizations,
  canMoveOrg,
}: {
  profile: EditableProfile
  organizations: Option[]
  canMoveOrg: boolean
}) {
  const [state, action] = useActionState(updateProfileAction, initial)
  const p = profile
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="userId" value={p.id} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="name" required>
          <Input id="name" name="name" required defaultValue={p.name} />
        </Field>
        <Field label="Email" htmlFor="email" required hint="Changing it changes what they sign in with.">
          <Input id="email" name="email" type="email" required defaultValue={p.email} />
        </Field>
        <Field label="Phone" htmlFor="phone">
          <Input id="phone" name="phone" defaultValue={p.phone ?? ''} />
        </Field>
        <Field label="City" htmlFor="location">
          <Input id="location" name="location" defaultValue={p.location ?? ''} />
        </Field>
        <Field label="Organisation / college" htmlFor="organisation">
          <Input id="organisation" name="organisation" defaultValue={p.organisation ?? ''} />
        </Field>
        <Field label="Designation" htmlFor="designation">
          <Input id="designation" name="designation" defaultValue={p.designation ?? ''} />
        </Field>
        <Field label="Category" htmlFor="category">
          <Select id="category" name="category" defaultValue={p.category ?? ''}>
            <option value="">—</option>
            {APPLICANT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {APPLICANT_CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Years of experience" htmlFor="experienceYears">
          <Input id="experienceYears" name="experienceYears" type="number" min={0} max={70} defaultValue={p.experienceYears ?? ''} />
        </Field>
        <Field label="Education" htmlFor="education">
          <Input id="education" name="education" defaultValue={p.education ?? ''} />
        </Field>
        <Field label="Skills" htmlFor="skills" hint="Comma-separated.">
          <Input id="skills" name="skills" defaultValue={p.skills.join(', ')} />
        </Field>
        <Field label="LinkedIn" htmlFor="linkedinUrl">
          <Input id="linkedinUrl" name="linkedinUrl" defaultValue={p.linkedinUrl ?? ''} />
        </Field>
        <Field label="GitHub" htmlFor="githubUrl">
          <Input id="githubUrl" name="githubUrl" defaultValue={p.githubUrl ?? ''} />
        </Field>
        <Field label="Portfolio" htmlFor="portfolioUrl">
          <Input id="portfolioUrl" name="portfolioUrl" defaultValue={p.portfolioUrl ?? ''} />
        </Field>
        <Field
          label="Home organisation"
          htmlFor="organizationId"
          hint={canMoveOrg ? 'The organisation a corporate user belongs to.' : 'Changed by T-Hub administrators.'}
        >
          <Select id="organizationId" name="organizationId" defaultValue={p.organizationId ?? ''} disabled={!canMoveOrg}>
            <option value="">None</option>
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Bio" htmlFor="bio">
        <Textarea id="bio" name="bio" rows={3} defaultValue={p.bio ?? ''} />
      </Field>
      <SubmitButton variant="primary" pendingLabel="Saving…">
        <Save className="size-4" />
        Save profile
      </SubmitButton>
    </form>
  )
}

export function PasswordForm({ userId }: { userId: string }) {
  const [state, action] = useActionState(setPasswordAction, initial)
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="userId" value={userId} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />
      <Field label="New password" htmlFor="password" hint="At least 8 characters, with a letter and a number.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Field label="Repeat it" htmlFor="confirm">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <SubmitButton variant="secondary" size="sm" pendingLabel="Setting…">
        <KeyRound className="size-3.5" />
        Set password
      </SubmitButton>
      <p className="text-[11.5px] text-ink-500">Signs them out everywhere. Not emailed — share it yourself.</p>
    </form>
  )
}

export function StatusForm({ userId, status }: { userId: string; status: string }) {
  const [state, action] = useActionState(setUserStatusAction, initial)
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="userId" value={userId} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />
      <div className="flex items-end gap-2">
        <Field label="Account status" htmlFor="accountStatus" className="flex-1">
          <Select id="accountStatus" name="status" defaultValue={status}>
            <option value="ACTIVE">Active — can sign in</option>
            <option value="INVITED">Invited — no password yet</option>
            <option value="SUSPENDED">Suspended — signed out, cannot sign in</option>
          </Select>
        </Field>
        <SubmitButton variant="secondary" size="sm" pendingLabel="…" className="mb-0.5">
          Apply
        </SubmitButton>
      </div>
    </form>
  )
}

export interface RoleGrant {
  id: string
  role: string
  scope: string | null
}

export function RolesPanel({
  userId,
  grants,
  grantableRoles,
  organizations,
  programs,
}: {
  userId: string
  grants: RoleGrant[]
  grantableRoles: Role[]
  organizations: Option[]
  programs: Option[]
}) {
  const [state, action] = useActionState(grantRoleAction, initial)
  const [revokeState, revoke] = useActionState(revokeRoleAction, initial)
  const [role, setRole] = useState<Role>(grantableRoles[0] ?? 'PARTICIPANT')

  return (
    <div className="space-y-4">
      <FormMessage message={revokeState.error} tone="error" />
      <FormMessage message={revokeState.success} tone="success" />
      {grants.length === 0 ? (
        <p className="text-[12.5px] text-warn">No roles — this person cannot reach anything after signing in.</p>
      ) : (
        <ul className="space-y-1.5">
          {grants.map((g) => (
            <li key={g.id} className="flex items-center gap-2 rounded-lg bg-ink-900 px-3 py-2 ring-1 ring-ink-700 ring-inset">
              <Badge tone={g.role === 'SUPER_ADMIN' ? 'danger' : g.role.startsWith('CORPORATE') ? 'info' : g.role.startsWith('JURY') ? 'purple' : 'neutral'}>
                {ROLE_LABELS[g.role as Role] ?? g.role}
              </Badge>
              <span className="min-w-0 flex-1 truncate text-[12px] text-ink-400">{g.scope ?? 'Global'}</span>
              {grantableRoles.includes(g.role as Role) && (
                <form action={revoke}>
                  <input type="hidden" name="roleId" value={g.id} />
                  <button
                    type="submit"
                    className="rounded p-1 text-ink-400 hover:bg-bad/10 hover:text-bad"
                    aria-label={`Revoke ${ROLE_LABELS[g.role as Role] ?? g.role}`}
                    title="Revoke"
                  >
                    <X className="size-3.5" />
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {grantableRoles.length > 0 && (
        <form action={action} className="space-y-3 border-t border-ink-700 pt-4">
          <input type="hidden" name="userId" value={userId} />
          <FormMessage message={state.error} tone="error" />
          <FormMessage message={state.success} tone="success" />
          <Field label="Grant a role" htmlFor="grantRole" hint={ROLE_DESCRIPTIONS[role]}>
            <Select id="grantRole" name="role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {grantableRoles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
          </Field>
          <ScopeFields role={role} organizations={organizations} programs={programs} />
          <SubmitButton variant="secondary" size="sm" pendingLabel="Granting…">
            <ShieldPlus className="size-3.5" />
            Grant
          </SubmitButton>
        </form>
      )}
    </div>
  )
}

/** Emails a one-time "set your password" link to the account. */
export function SignInLinkForm({ userId, email, hasPassword }: { userId: string; email: string; hasPassword: boolean }) {
  const [state, action] = useActionState(sendSignInLinkAction, initial)
  return (
    <form action={action} className="space-y-2.5">
      <input type="hidden" name="userId" value={userId} />
      <p className="text-[12.5px] leading-relaxed text-ink-400">
        {hasPassword
          ? `Email ${email} a link to choose a new password. Their current password stops working once they use it.`
          : `This account has no password yet. Email ${email} a link to set one and sign in.`}
      </p>
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />
      <SubmitButton variant="secondary" size="sm" pendingLabel="Sending…">
        <Mail className="size-3.5" />
        Send sign-in link
      </SubmitButton>
    </form>
  )
}

'use server'

import { redirect } from 'next/navigation'
import { db } from '@/server/db'
import { createSession } from '@/server/auth/session'
import { hashPassword, passwordIssues } from '@/server/auth/password'
import { verifySetupToken } from '@/server/auth/setup-link'
import { ROLE_HOME, type Role } from '@/lib/constants/roles'

export interface SetupState {
  error?: string
}

/** Finish an admin-created account: choose a password, get signed in. */
export async function setPasswordWithLinkAction(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const token = String(formData.get('token') ?? '')
  const password = String(formData.get('password') ?? '')
  const confirm = String(formData.get('confirm') ?? '')

  const target = await verifySetupToken(token)
  if (!target) return { error: 'This link has expired or has already been used. Ask your T-Hub contact for a new one.' }
  if (password !== confirm) return { error: 'Passwords do not match.' }
  const issues = passwordIssues(password)
  if (issues.length) return { error: issues[0] }

  await db.user.update({
    where: { id: target.id },
    data: { passwordHash: await hashPassword(password), status: target.status === 'INVITED' ? 'ACTIVE' : undefined },
  })
  // Any session opened with an admin-set password ends; the person now holds the only key.
  await db.session.deleteMany({ where: { userId: target.id } })
  await db.auditLog.create({
    data: {
      actorUserId: target.id,
      actorLabel: `${target.name} <${target.email}>`,
      action: 'user.password_set',
      objectType: 'User',
      objectId: target.id,
      summary: `${target.name} set their password from an emailed link`,
    },
  })
  await createSession(target.id)

  const roles = (await db.userRole.findMany({ where: { userId: target.id }, select: { role: true } })).map((r) => r.role as Role)
  redirect(ROLE_HOME.find((e) => roles.includes(e.role))?.href ?? '/my')
}

import prisma from '@/lib/prisma'
import { invalidateUser } from '@/lib/auth'

/**
 * Pull email addresses out of whatever the admin pasted or uploaded.
 *
 * Deliberately format-agnostic. A real roster export might be one address per
 * line, a comma-separated list, or a CSV with a header row and other columns
 * (name, department, ID) alongside the address. Rather than ask the admin to
 * reshape the file, scan it for anything that looks like an address and ignore
 * the rest, which also disposes of the header row for free.
 */
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi

export function parseEmails(raw) {
  if (typeof raw !== 'string') return { emails: [], duplicates: 0 }

  const found = raw.match(EMAIL_RE) ?? []
  const seen = new Set()
  let duplicates = 0

  for (const match of found) {
    // Addresses are case-insensitive, and a roster export is a reliable source
    // of the same person written three different ways.
    const email = match.toLowerCase()
    if (seen.has(email)) duplicates += 1
    else seen.add(email)
  }

  return { emails: [...seen], duplicates }
}

/**
 * Give a list of addresses a role.
 *
 * Someone who has signed in already gets their role changed now. Someone who
 * has not gets a RosterInvite, which the sign-in path applies when they first
 * appear. Either way the admin uploads one file and is done.
 *
 * Returns a per-email outcome so the UI can say exactly what happened rather
 * than claiming a flat success.
 */
export async function applyRoster(emails, role, invitedById) {
  if (!emails.length) return { updated: [], invited: [], unchanged: [] }

  const existing = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { id: true, email: true, role: true, supabaseId: true },
  })

  const byEmail = new Map(existing.map((u) => [u.email.toLowerCase(), u]))

  const toUpdate = []
  const unchanged = []
  const toInvite = []

  for (const email of emails) {
    const user = byEmail.get(email)
    if (!user) toInvite.push(email)
    else if (user.role === role) unchanged.push(email)
    else toUpdate.push(user)
  }

  await prisma.$transaction([
    ...toUpdate.map((u) =>
      prisma.user.update({ where: { id: u.id }, data: { role } })
    ),
    // An invite for someone who signs up later. Re-uploading the same roster
    // with a different role should correct the pending invite, not fail.
    ...toInvite.map((email) =>
      prisma.rosterInvite.upsert({
        where: { email },
        create: { email, role, invitedById },
        update: { role, invitedById, claimedAt: null },
      })
    ),
  ])

  // Their cached role is now stale.
  for (const u of toUpdate) invalidateUser(u.supabaseId)

  return {
    updated: toUpdate.map((u) => u.email),
    invited: toInvite,
    unchanged,
  }
}

/**
 * The role a brand-new user should start with.
 *
 * Called from the sign-in path before the User row is created. Returns
 * 'STUDENT' unless an admin put this address on the roster in advance.
 */
export async function claimRoleForNewUser(email) {
  if (!email) return 'STUDENT'

  const invite = await prisma.rosterInvite.findUnique({
    where: { email: email.toLowerCase() },
  })

  if (!invite || invite.claimedAt) return 'STUDENT'

  await prisma.rosterInvite.update({
    where: { id: invite.id },
    data: { claimedAt: new Date() },
  })

  return invite.role
}

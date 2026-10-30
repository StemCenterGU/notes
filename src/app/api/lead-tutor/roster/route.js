import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getAuthedUser } from '@/lib/auth'
import { SUPERVISOR_ROLES, ALL_ROLES } from '@/lib/roles'
import { parseEmails, applyRoster } from '@/lib/roster'
import { writeLimiter } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

// Granting ADMIN in bulk from a pasted file is not something this screen
// should be able to do, however the request is shaped.
const ASSIGNABLE = ['TUTOR', 'LEAD_TUTOR', 'STEMPASS_TUTOR', 'STUDENT']

/** GET - invites that are still waiting for their first sign-in. */
export async function GET() {
  const { authUser, dbUser } = await getAuthedUser()

  if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!dbUser || !SUPERVISOR_ROLES.includes(dbUser.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const pending = await prisma.rosterInvite.findMany({
    where: { claimedAt: null },
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: {
      id: true,
      email: true,
      role: true,
      createdAt: true,
      invitedBy: { select: { name: true } },
    },
  })

  return NextResponse.json({ pending })
}

/**
 * POST - enrol a list of addresses in a role.
 *
 * Accepts the raw text of a CSV (or a pasted list) rather than a parsed array,
 * so the client does not have to agree with the server about CSV shape.
 *
 * `dryRun` returns what would happen without writing anything, which is what
 * the confirm step in the UI uses: granting tutor rights to fifty addresses
 * because a column was misread is not something to discover afterwards.
 */
export async function POST(req) {
  const { success } = writeLimiter.check(req)
  if (!success) {
    return NextResponse.json({ error: 'Too many requests. Try again shortly.' }, { status: 429 })
  }

  const { authUser, dbUser } = await getAuthedUser()

  if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!dbUser || !SUPERVISOR_ROLES.includes(dbUser.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  let body
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const { text, role, dryRun } = body

  if (!ALL_ROLES.includes(role) || !ASSIGNABLE.includes(role)) {
    return NextResponse.json(
      { error: `Role must be one of: ${ASSIGNABLE.join(', ')}` },
      { status: 400 }
    )
  }

  const { emails, duplicates } = parseEmails(text)

  if (!emails.length) {
    return NextResponse.json(
      { error: 'No email addresses found in that file.' },
      { status: 400 }
    )
  }

  if (emails.length > 500) {
    return NextResponse.json(
      { error: `That file has ${emails.length} addresses. Split it into batches of 500.` },
      { status: 400 }
    )
  }

  // Tell the admin what this will do before doing it.
  if (dryRun) {
    const existing = await prisma.user.findMany({
      where: { email: { in: emails } },
      select: { email: true, role: true },
    })
    const byEmail = new Map(existing.map((u) => [u.email.toLowerCase(), u.role]))

    return NextResponse.json({
      dryRun: true,
      duplicates,
      total: emails.length,
      willUpdate: emails.filter((e) => byEmail.has(e) && byEmail.get(e) !== role),
      willInvite: emails.filter((e) => !byEmail.has(e)),
      unchanged: emails.filter((e) => byEmail.get(e) === role),
    })
  }

  try {
    const result = await applyRoster(emails, role, dbUser.id)
    return NextResponse.json({ ...result, duplicates, total: emails.length })
  } catch (error) {
    console.error('Failed to apply roster:', error)
    return NextResponse.json({ error: 'Failed to update the roster' }, { status: 500 })
  }
}

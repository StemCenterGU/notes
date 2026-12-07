import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getAuthedUser } from '@/lib/auth'
import { SUPERVISOR_ROLES } from '@/lib/roles'

export const dynamic = 'force-dynamic'

/** DELETE - withdraw an invite that has not been claimed yet. */
export async function DELETE(req, { params }) {
  const { authUser, dbUser } = await getAuthedUser()

  if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!dbUser || !SUPERVISOR_ROLES.includes(dbUser.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { id } = await params

  try {
    await prisma.rosterInvite.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error.code === 'P2025') {
      return NextResponse.json({ error: 'Invite not found' }, { status: 404 })
    }
    console.error('Failed to delete roster invite:', error)
    return NextResponse.json({ error: 'Failed to delete invite' }, { status: 500 })
  }
}

import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getAuthedUser } from '@/lib/auth'
import { cacheDelete } from '@/lib/ttl-cache'
import { SUPERVISOR_ROLES } from '@/lib/roles'
import { writeLimiter } from '@/lib/rate-limit'
import { academicsCache } from '@/lib/cache'

export async function POST(request) {
  // Catalogue changed: drop the cached explore filter options.
  cacheDelete('explore:filters')

  const { success } = writeLimiter.check(request)
  if (!success) {
    return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
  }

  const { authUser, dbUser } = await getAuthedUser()

  if (!authUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { type, data } = await request.json()

  if (!type || !data) {
    return NextResponse.json({ error: 'Missing type or data' }, { status: 400 })
  }

  try {
  
    if (!dbUser) {
      return NextResponse.json({ error: 'User not found in database' }, { status: 404 })
    }

    let result
    const createData = { ...data, createdById: dbUser.id }

    switch (type) {
      case 'course':
        // Course creation restricted to LEAD_TUTOR and ADMIN
        if (!SUPERVISOR_ROLES.includes(dbUser.role)) {
          return NextResponse.json(
            { error: 'Only Lead Tutors and Admins can create courses' },
            { status: 403 }
          )
        }
        if (!createData.departmentId) {
          return NextResponse.json(
            { error: 'Department is required when creating a course' },
            { status: 400 }
          )
        }
        result = await prisma.course.create({ data: createData })
        break
      // Neither table has a unique constraint, so without these checks a second
      // "Fall 2026" (or the same professor twice) shows up as a duplicate in
      // every upload and filter dropdown.
      case 'professor': {
        const name = typeof createData.name === 'string' ? createData.name.trim() : ''
        if (!name) {
          return NextResponse.json({ error: 'Professor name is required' }, { status: 400 })
        }
        const existing = await prisma.professor.findFirst({
          where: { name: { equals: name, mode: 'insensitive' } },
          select: { id: true },
        })
        if (existing) {
          return NextResponse.json({ error: `${name} is already in the list.` }, { status: 409 })
        }
        result = await prisma.professor.create({ data: { ...createData, name } })
        break
      }
      case 'semester': {
        const year = Number(createData.year)
        const existing = await prisma.semester.findFirst({
          where: { name: { equals: String(createData.name ?? ''), mode: 'insensitive' }, year },
          select: { id: true },
        })
        if (existing) {
          return NextResponse.json(
            { error: `${createData.name} ${year} already exists.` },
            { status: 409 }
          )
        }
        result = await prisma.semester.create({ data: createData })
        // Format semester name as "Spring 2025" for display consistency
        result = {
          ...result,
          name: `${result.name} ${result.year}`,
        }
        break
      }
      default:
        return NextResponse.json({ error: 'Invalid type' }, { status: 400 })
    }

    academicsCache.invalidate('all')
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    console.error(`Error creating ${type}:`, error)
    // Provide a more specific error message if possible (e.g., unique constraint violation)
    if (error.code === 'P2002') {
      return NextResponse.json({ error: `A ${type} with these details already exists.` }, { status: 409 })
    }
    return NextResponse.json({ error: `Failed to create ${type}` }, { status: 500 })
  }
}

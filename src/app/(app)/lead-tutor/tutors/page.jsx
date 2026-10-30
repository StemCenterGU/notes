"use client"

import { useState, useEffect, useCallback } from "react"
import { Plus, ShieldCheck, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader, Section, DataTable, Td, EmptyState, TableSkeleton } from "@/components/page"
import { AddTutorsDialog } from "@/components/lead-tutor/add-tutors-dialog"
import { ROLE_META } from "@/lib/roles-display"
import { cn } from "@/lib/utils"

const COLUMNS = [
  { key: "name", label: "Name" },
  { key: "email", label: "Email", className: "hidden sm:table-cell" },
  { key: "role", label: "Role" },
  { key: "reviews", label: "Reviews", align: "right" },
  { key: "last", label: "Last review", className: "hidden md:table-cell", align: "right" },
]

const PENDING_COLUMNS = [
  { key: "email", label: "Email" },
  { key: "role", label: "Role" },
  { key: "added", label: "Added", className: "hidden sm:table-cell" },
  { key: "actions", label: "", align: "right" },
]

const SUPERVISOR = ["LEAD_TUTOR", "STEMPASS_TUTOR"]

function formatDate(value) {
  if (!value) return "Never"
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

export default function TutorsPage() {
  const [tutors, setTutors] = useState([])
  const [pending, setPending] = useState([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [notice, setNotice] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [activity, roster] = await Promise.all([
        fetch("/api/lead-tutor/tutor-activity").then((r) => (r.ok ? r.json() : { tutors: [] })),
        fetch("/api/lead-tutor/roster").then((r) => (r.ok ? r.json() : { pending: [] })),
      ])
      setTutors(activity.tutors || [])
      setPending(roster.pending || [])
    } catch (error) {
      console.error("Failed to load tutors:", error)
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const handleDone = (result) => {
    const parts = []
    if (result.updated.length) parts.push(`${result.updated.length} updated`)
    if (result.invited.length) parts.push(`${result.invited.length} invited`)
    if (result.unchanged.length) parts.push(`${result.unchanged.length} already set`)
    setNotice(parts.join(" · ") || "Nothing to change.")
    load()
  }

  const cancelInvite = async (id) => {
    setPending((prev) => prev.filter((p) => p.id !== id))
    const res = await fetch(`/api/lead-tutor/roster/${id}`, { method: "DELETE" })
    if (!res.ok) load()
  }

  const addButton = (
    <Button onClick={() => setDialogOpen(true)}>
      <Plus className="mr-2 h-4 w-4" />
      Add tutors
    </Button>
  )

  return (
    <div>
      <PageHeader
        title="Tutors"
        description="Who can review notes, and what they have reviewed."
        actions={addButton}
      />

      {notice && (
        <p className="mt-4 border-l-2 border-success/40 pl-3 text-sm text-muted-foreground">
          {notice}
        </p>
      )}

      <Section
        title="Active"
        description={loading ? undefined : `${tutors.length} with an account`}
      >
        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : tutors.length === 0 ? (
          <EmptyState
            title="No tutors yet"
            description="Upload a roster and they will appear here once they sign in."
            action={addButton}
          />
        ) : (
          <DataTable columns={COLUMNS}>
            {tutors.map((tutor) => (
              <tr key={tutor.id}>
                <Td>
                  <span className="flex items-center gap-1.5 font-medium text-foreground">
                    {SUPERVISOR.includes(tutor.role) && (
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    )}
                    {tutor.name || "Unnamed"}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground sm:hidden">
                    {tutor.email}
                  </span>
                </Td>
                <Td className="hidden text-muted-foreground sm:table-cell">{tutor.email}</Td>
                <Td className="text-muted-foreground">
                  {ROLE_META[tutor.role]?.label ?? tutor.role}
                </Td>
                <Td align="right">
                  <span className={cn("tabular", !tutor.reviewCount && "text-muted-foreground/60")}>
                    {tutor.reviewCount}
                  </span>
                </Td>
                <Td align="right" className="tabular hidden text-muted-foreground md:table-cell">
                  {formatDate(tutor.lastReviewDate)}
                </Td>
              </tr>
            ))}
          </DataTable>
        )}
      </Section>

      {/* Only shown when there is something waiting -- an empty section here
          would just be noise on a normal day. */}
      {!loading && pending.length > 0 && (
        <Section
          title="Invited"
          description="Added to the roster, waiting for their first sign-in."
        >
          <DataTable columns={PENDING_COLUMNS}>
            {pending.map((invite) => (
              <tr key={invite.id}>
                <Td className="font-medium text-foreground">{invite.email}</Td>
                <Td className="text-muted-foreground">
                  {ROLE_META[invite.role]?.label ?? invite.role}
                </Td>
                <Td className="hidden text-muted-foreground sm:table-cell">
                  {formatDate(invite.createdAt)}
                </Td>
                <Td align="right">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground"
                    onClick={() => cancelInvite(invite.id)}
                  >
                    <X className="h-3.5 w-3.5" />
                    <span className="sr-only">Cancel invite for {invite.email}</span>
                  </Button>
                </Td>
              </tr>
            ))}
          </DataTable>
        </Section>
      )}

      <AddTutorsDialog open={dialogOpen} onOpenChange={setDialogOpen} onDone={handleDone} />
    </div>
  )
}

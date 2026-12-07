"use client"

import { useCallback, useEffect, useState } from "react"
import { Plus, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Section, EmptyState } from "@/components/page"

const TERMS = ["Spring", "Summer", "Fall", "Winter"]

/**
 * Semesters and professors.
 *
 * Both already had working create endpoints and no interface at all, which
 * mattered most for semesters: an upload must name one, so the first upload of
 * a new term fails for everyone until a row exists. There was no way to add
 * that row except by hand in the database.
 */
export function TermsAndStaff() {
  const [semesters, setSemesters] = useState([])
  const [professors, setProfessors] = useState([])
  const [loading, setLoading] = useState(true)

  const [dialog, setDialog] = useState(null) // 'semester' | 'professor' | null
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const thisYear = new Date().getFullYear()
  const [term, setTerm] = useState("Fall")
  const [year, setYear] = useState(String(thisYear))
  const [profName, setProfName] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/academics")
      if (res.ok) {
        const data = await res.json()
        setSemesters(data.semesters || [])
        setProfessors(data.professors || [])
      }
    } catch (err) {
      console.error("Failed to load academics:", err)
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const close = () => {
    setDialog(null); setError(""); setProfName("")
    setTerm("Fall"); setYear(String(thisYear))
  }

  const save = async () => {
    const isSemester = dialog === "semester"
    const payload = isSemester
      ? { type: "semester", data: { name: term, year: Number(year) } }
      : { type: "professor", data: { name: profName.trim() } }

    if (!isSemester && !payload.data.name) return
    if (isSemester && !Number.isInteger(payload.data.year)) {
      setError("Enter a four-digit year.")
      return
    }

    setSaving(true)
    setError("")
    try {
      const res = await fetch("/api/academics/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        close()
        load()
      } else {
        const data = await res.json()
        setError(data.error || "Could not save.")
      }
    } catch {
      setError("Could not reach the server.")
    }
    setSaving(false)
  }

  return (
    <>
      <Section
        title="Terms"
        description="Students pick one of these when they upload."
        actions={
          <Button variant="ghost" size="sm" onClick={() => setDialog("semester")}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Add term
          </Button>
        }
      >
        {loading ? (
          <p className="py-3 text-sm text-muted-foreground">Loading…</p>
        ) : semesters.length === 0 ? (
          <EmptyState
            title="No terms yet"
            description="Uploads need a term, so add the current one before students start."
          />
        ) : (
          <div className="flex flex-wrap gap-x-5 gap-y-2 py-1">
            {semesters.map((s) => (
              <span key={s.id} className="text-sm text-foreground">
                {s.name}
              </span>
            ))}
          </div>
        )}
      </Section>

      <Section
        title="Professors"
        description="Optional on a course or an uploaded note."
        actions={
          <Button variant="ghost" size="sm" onClick={() => setDialog("professor")}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Add professor
          </Button>
        }
      >
        {loading ? (
          <p className="py-3 text-sm text-muted-foreground">Loading…</p>
        ) : professors.length === 0 ? (
          <EmptyState title="No professors yet" description="Add them as courses need them." />
        ) : (
          <div className="flex flex-wrap gap-x-5 gap-y-2 py-1">
            {professors.map((p) => (
              <span key={p.id} className="text-sm text-foreground">
                {p.name}
              </span>
            ))}
          </div>
        )}
      </Section>

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>
              {dialog === "semester" ? "Add a term" : "Add a professor"}
            </DialogTitle>
            <DialogDescription>
              {dialog === "semester"
                ? "Students choose a term when uploading, so this has to exist before the term starts."
                : "Used to attribute a course or a set of notes."}
            </DialogDescription>
          </DialogHeader>

          {dialog === "semester" ? (
            <div className="flex gap-3">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="term">Term</Label>
                <Select value={term} onValueChange={setTerm}>
                  <SelectTrigger id="term"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TERMS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="w-28 space-y-1.5">
                <Label htmlFor="year">Year</Label>
                <Input
                  id="year"
                  inputMode="numeric"
                  value={year}
                  onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="prof">Name</Label>
              <Input
                id="prof"
                value={profName}
                onChange={(e) => setProfName(e.target.value)}
                placeholder="Dr. Amelia Okafor"
              />
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button variant="ghost" onClick={close} disabled={saving}>Cancel</Button>
            <Button
              onClick={save}
              disabled={saving || (dialog === "professor" && !profName.trim())}
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

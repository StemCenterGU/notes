"use client"

import { useRef, useState } from "react"
import { Upload, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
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
import { ROLE_META } from "@/lib/roles-display"

const ASSIGNABLE = ["TUTOR", "LEAD_TUTOR", "STEMPASS_TUTOR"]

/**
 * Bulk-enrol tutors from a CSV or a pasted list.
 *
 * Two steps on purpose. The first asks the server what the file would do and
 * shows the answer; only the second writes. Handing tutor rights to fifty
 * addresses because a spreadsheet column was misread is not a thing to find
 * out afterwards, and the check costs one request.
 */
export function AddTutorsDialog({ open, onOpenChange, onDone }) {
  const [text, setText] = useState("")
  const [role, setRole] = useState("TUTOR")
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [fileName, setFileName] = useState("")
  const fileInput = useRef(null)

  const reset = () => {
    setText(""); setRole("TUTOR"); setPreview(null)
    setError(""); setFileName(""); setBusy(false)
  }

  const close = (next) => {
    if (!next) reset()
    onOpenChange(next)
  }

  const readFile = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    setText(await file.text())
    setPreview(null)
    setError("")
  }

  const post = async (dryRun) => {
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/lead-tutor/roster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, role, dryRun }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Something went wrong.")
        return null
      }
      return data
    } catch {
      setError("Could not reach the server.")
      return null
    } finally {
      setBusy(false)
    }
  }

  const check = async () => {
    const data = await post(true)
    if (data) setPreview(data)
  }

  const apply = async () => {
    const data = await post(false)
    if (!data) return
    onDone?.(data)
    close(false)
  }

  const roleName = ROLE_META[role]?.label ?? role
  const addCount = preview ? preview.willUpdate.length + preview.willInvite.length : 0

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Add tutors</DialogTitle>
          <DialogDescription>
            Upload a CSV or paste a list of email addresses. Anyone who already has
            an account is updated now; the rest get the role the first time they
            sign in.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="roster-role">Role</Label>
            <Select value={role} onValueChange={(v) => { setRole(v); setPreview(null) }}>
              <SelectTrigger id="roster-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ASSIGNABLE.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_META[r]?.label ?? r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{ROLE_META[role]?.description}</p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="roster-text">Email addresses</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => fileInput.current?.click()}
              >
                <Upload className="mr-1.5 h-3.5 w-3.5" />
                {fileName || "Upload CSV"}
              </Button>
              <input
                ref={fileInput}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                className="hidden"
                onChange={readFile}
              />
            </div>
            <Textarea
              id="roster-text"
              rows={7}
              value={text}
              onChange={(e) => { setText(e.target.value); setPreview(null) }}
              placeholder={"amelia@gannon.edu\nrsmith@gannon.edu\n\nOr paste a whole CSV - other columns are ignored."}
              className="font-mono text-xs"
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          {preview && (
            <div className="border-t border-border pt-3 text-sm">
              <p className="font-medium text-foreground">
                Found {preview.total} address{preview.total === 1 ? "" : "es"}
                {preview.duplicates > 0 && (
                  <span className="font-normal text-muted-foreground">
                    {" "}({preview.duplicates} duplicate{preview.duplicates === 1 ? "" : "s"} ignored)
                  </span>
                )}
              </p>
              <ul className="mt-2 space-y-1 text-muted-foreground">
                <li>
                  <span className="text-foreground">{preview.willUpdate.length}</span>{" "}
                  existing account{preview.willUpdate.length === 1 ? "" : "s"} will become {roleName}
                </li>
                <li>
                  <span className="text-foreground">{preview.willInvite.length}</span>{" "}
                  not signed up yet - they become {roleName} on first sign-in
                </li>
                {preview.unchanged.length > 0 && (
                  <li>
                    <span className="text-foreground">{preview.unchanged.length}</span>{" "}
                    already {roleName}, left alone
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => close(false)} disabled={busy}>
            Cancel
          </Button>
          {preview ? (
            <Button onClick={apply} disabled={busy || addCount === 0}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add {addCount} tutor{addCount === 1 ? "" : "s"}
            </Button>
          ) : (
            <Button onClick={check} disabled={busy || !text.trim()}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Check file
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

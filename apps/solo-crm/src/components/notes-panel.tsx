import { useState } from "react"
import { useHydrated, useRouter } from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { RiDeleteBinLine } from "@remixicon/react"
import { toast } from "sonner"
import type { CrmNote } from "@gosiedigital/better-auth-crm"

import { errorMessage, focusFirstInvalid } from "@/components/form-utils"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { formatDateTime } from "@/lib/format"
import { NOTE_MAX_LENGTH, noteFormSchema } from "@/lib/schemas"
import type { RecordRef } from "@/lib/schemas"
import { createNote, deleteNote } from "@/server/notes.functions"

/** Notes of a contact, company or deal: add form plus the list, newest first. */
export function NotesPanel({
  record,
  notes,
}: {
  record: RecordRef
  notes: CrmNote[]
}) {
  const router = useRouter()
  const create = useServerFn(createNote)
  const remove = useServerFn(deleteNote)
  const [content, setContent] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const hydrated = useHydrated()

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const form = event.currentTarget as HTMLFormElement
    const parsed = noteFormSchema.safeParse({ content })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid note")
      focusFirstInvalid(form)
      return
    }
    setPending(true)
    setError(null)
    try {
      await create({ data: { ...record, content: parsed.data.content } })
      setContent("")
      await router.invalidate()
    } catch (e) {
      setError(errorMessage(e, "Could not save the note."))
      focusFirstInvalid(form)
    } finally {
      setPending(false)
    }
  }

  async function onDelete(noteId: string) {
    try {
      await remove({ data: { noteId } })
      toast.success("Note deleted")
      await router.invalidate()
    } catch (e) {
      toast.error(errorMessage(e, "Could not delete the note."))
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notes</CardTitle>
        <CardDescription>Private notes, newest first.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form method="post" onSubmit={onSubmit} className="flex flex-col gap-2">
          <Field data-invalid={Boolean(error) || undefined}>
            <FieldLabel htmlFor="note-content" className="sr-only">
              New note
            </FieldLabel>
            <Textarea
              id="note-content"
              placeholder="Write a note…"
              rows={3}
              maxLength={NOTE_MAX_LENGTH}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              aria-invalid={Boolean(error) || undefined}
            />
            {error && <FieldError>{error}</FieldError>}
          </Field>
          <div>
            <Button type="submit" size="sm" disabled={!hydrated || pending}>
              {pending && <Spinner />}
              Add note
            </Button>
          </div>
        </form>
        {notes.length === 0 ? (
          <p className="text-sm text-muted-foreground">No notes yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {notes.map((note) => (
              <li key={note.id} className="group rounded-xl border p-3">
                <p className="text-sm whitespace-pre-wrap">{note.content}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(note.createdAt)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete note"
                    onClick={() => void onDelete(note.id)}
                  >
                    <RiDeleteBinLine />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

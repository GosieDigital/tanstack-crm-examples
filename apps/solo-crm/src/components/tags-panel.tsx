import { useId, useState } from "react"
import { useHydrated, useRouter } from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { RiCloseLine } from "@remixicon/react"
import { toast } from "sonner"
import type { CrmTag } from "@gosiedigital/better-auth-crm"

import { errorMessage, focusFirstInvalid } from "@/components/form-utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { tagNameSchema } from "@/lib/schemas"
import type { RecordRef } from "@/lib/schemas"
import { assignTag, unassignTag } from "@/server/tags.functions"

/**
 * Tags of a contact, company or deal. Typing the name of an existing tag
 * adds that tag (suggestions come from all tags); a new name creates it.
 */
export function TagsPanel({
  record,
  tags,
  allTags,
}: {
  record: RecordRef
  tags: CrmTag[]
  allTags: CrmTag[]
}) {
  const router = useRouter()
  const assign = useServerFn(assignTag)
  const unassign = useServerFn(unassignTag)
  const hydrated = useHydrated()
  const listId = useId()
  const [name, setName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const assigned = new Set(tags.map((t) => t.id))
  const suggestions = allTags.filter((t) => !assigned.has(t.id))

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const form = event.currentTarget as HTMLFormElement
    const parsed = tagNameSchema.safeParse(name)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid tag")
      focusFirstInvalid(form)
      return
    }
    const existing = allTags.find(
      (t) => t.name.toLowerCase() === parsed.data.toLowerCase()
    )
    if (existing && assigned.has(existing.id)) {
      setError(`"${existing.name}" is already on this record`)
      focusFirstInvalid(form)
      return
    }
    setPending(true)
    setError(null)
    try {
      await assign({
        data: {
          ...record,
          ...(existing ? { tagId: existing.id } : { name: parsed.data }),
        },
      })
      setName("")
      await router.invalidate()
    } catch (e) {
      setError(errorMessage(e, "Could not add the tag."))
      focusFirstInvalid(form)
    } finally {
      setPending(false)
    }
  }

  async function onRemove(tag: CrmTag) {
    try {
      await unassign({ data: { ...record, tagId: tag.id } })
      await router.invalidate()
    } catch (e) {
      toast.error(errorMessage(e, "Could not remove the tag."))
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tags</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {tags.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tags yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
            {tags.map((tag) => (
              <li key={tag.id}>
                <Badge variant="secondary" className="gap-0.5 pr-0.5">
                  {tag.name}
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="size-4 rounded-full"
                    aria-label={`Remove tag ${tag.name}`}
                    disabled={!hydrated}
                    onClick={() => void onRemove(tag)}
                  >
                    <RiCloseLine />
                  </Button>
                </Badge>
              </li>
            ))}
          </ul>
        )}
        <form
          method="post"
          onSubmit={onSubmit}
          className="flex items-start gap-2"
        >
          <Field data-invalid={Boolean(error) || undefined} className="flex-1">
            <FieldLabel htmlFor={`${listId}-input`} className="sr-only">
              Add a tag
            </FieldLabel>
            <Input
              id={`${listId}-input`}
              list={listId}
              placeholder="Add a tag…"
              maxLength={50}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={Boolean(error) || undefined}
            />
            <datalist id={listId}>
              {suggestions.map((tag) => (
                <option key={tag.id} value={tag.name} />
              ))}
            </datalist>
            {error && <FieldError>{error}</FieldError>}
          </Field>
          <Button
            type="submit"
            variant="outline"
            disabled={!hydrated || pending}
          >
            {pending && <Spinner />}
            Add
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

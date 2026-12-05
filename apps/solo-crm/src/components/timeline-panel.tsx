import { useState } from "react"
import { useServerFn } from "@tanstack/react-start"
import { toast } from "sonner"

import { errorMessage } from "@/components/form-utils"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { formatDateTime } from "@/lib/format"
import type { RecordRef } from "@/lib/schemas"
import { listTimeline } from "@/server/timeline.functions"
import type { TimelineEntry } from "@/server/timeline.functions"

/** The CRM's own history of a record, newest first, with "Show older". */
export function TimelinePanel({
  record,
  entries: firstEntries,
  nextCursor: firstCursor,
}: {
  record: RecordRef
  entries: TimelineEntry[]
  nextCursor: string | null
}) {
  const fetchPage = useServerFn(listTimeline)
  const [older, setOlder] = useState<TimelineEntry[]>([])
  const [cursor, setCursor] = useState(firstCursor)
  const [pending, setPending] = useState(false)
  // Reset the appended pages when the loader brings a new first page.
  const [seen, setSeen] = useState(firstEntries)
  if (seen !== firstEntries) {
    setSeen(firstEntries)
    setOlder([])
    setCursor(firstCursor)
  }

  async function loadOlder() {
    if (!cursor) return
    setPending(true)
    try {
      const page = await fetchPage({ data: { ...record, cursor } })
      setOlder((current) => [...current, ...page.entries])
      setCursor(page.nextCursor)
    } catch (e) {
      toast.error(errorMessage(e, "Could not load older entries."))
    } finally {
      setPending(false)
    }
  }

  const entries = [...firstEntries, ...older]
  return (
    <Card>
      <CardHeader>
        <CardTitle>Timeline</CardTitle>
        <CardDescription>
          Changes recorded by the CRM, newest first.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>
        ) : (
          <ol
            className="flex flex-col gap-3 border-l pl-4"
            aria-label="Timeline"
          >
            {entries.map((entry) => (
              <li key={entry.id} className="relative text-sm">
                <span
                  aria-hidden
                  className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-muted-foreground/60"
                />
                <p>{entry.text}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(entry.occurredAt)}
                </p>
              </li>
            ))}
          </ol>
        )}
        {cursor && (
          <div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadOlder()}
              disabled={pending}
            >
              {pending && <Spinner />}
              Show older
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

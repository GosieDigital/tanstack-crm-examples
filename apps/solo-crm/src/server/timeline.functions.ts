import { createServerFn } from "@tanstack/react-start"

import { auth } from "@/lib/auth.server"
import { listTimelineSchema, recordSubject } from "@/lib/schemas"
import { describeTimelineEntry } from "@/lib/timeline"
import { crmCall } from "./crm.server"
import { authMiddleware } from "./middleware"

export interface TimelineEntry {
  id: string
  type: string
  text: string
  occurredAt: Date
}

/**
 * Timeline of one contact, company or deal, newest first: the entries the
 * CRM records itself (created, updated, stage changes, deal won/lost…),
 * described as plain text.
 */
export const listTimeline = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(listTimelineSchema)
  .handler(async ({ data, context: { headers } }) => {
    const page = await crmCall(() =>
      auth.api.crmListTimeline({
        query: { ...recordSubject(data), limit: 20, cursor: data.cursor },
        headers,
      })
    )
    const entries: TimelineEntry[] = page.items.map((entry) => ({
      id: entry.id,
      type: entry.type,
      text: describeTimelineEntry(entry.type, entry.properties),
      occurredAt: entry.occurredAt,
    }))
    return { entries, nextCursor: page.nextCursor }
  })

import { createServerFn } from "@tanstack/react-start"

import { auth } from "@/lib/auth.server"
import {
  createActivitySchema,
  deleteActivitySchema,
  listActivitiesSchema,
  setTaskStatusSchema,
} from "@/lib/schemas"
import { crmCall } from "./crm.server"
import { authMiddleware } from "./middleware"

const PAGE_SIZE = 25

/**
 * Activities (calls, meetings, emails, tasks), most recent `occurredAt` first,
 * optionally for one contact or company.
 */
export const listActivities = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(listActivitiesSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() =>
      auth.api.crmListActivities({
        query: {
          limit: PAGE_SIZE,
          cursor: data.cursor,
          type: data.type,
          status: data.status,
          contactId: data.contactId,
          companyId: data.companyId,
          sortBy: "occurredAt",
          sortDirection: "desc",
        },
        headers,
      }),
    ),
  )

export const createActivity = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(createActivitySchema)
  .handler(async ({ data, context: { headers } }) => {
    // Tasks start open; due dates only apply to tasks.
    const { dueAt, ...rest } = data
    const body =
      data.type === "task" ? { ...rest, dueAt, status: "open" as const } : rest
    return crmCall(() => auth.api.crmCreateActivity({ body, headers }))
  })

/** Completes, reopens or cancels a task. */
export const setTaskStatus = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(setTaskStatusSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmUpdateActivity({ body: data, headers })),
  )

export const deleteActivity = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(deleteActivitySchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmDeleteActivity({ body: data, headers })),
  )

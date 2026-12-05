import { createServerFn } from "@tanstack/react-start"

import { auth } from "@/lib/auth.server"
import { CONTACT_STAGES } from "@/lib/crm-config"
import type { ContactStage } from "@/lib/crm-config"
import { CRM_MAX_PAGE_SIZE, countPages, crmCall } from "./crm.server"
import { authMiddleware } from "./middleware"

/** Counts above this are shown as "1,000+" (the CRM API has no count endpoint). */
const COUNT_LIMIT = 1000

/**
 * Dashboard figures, all derived from the user's real CRM records via the
 * CRM API. Counts walk the list endpoints and stop at `COUNT_LIMIT`.
 */
export const getDashboard = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context: { headers } }) => {
    const byStage = Object.fromEntries(CONTACT_STAGES.map((s) => [s.id, 0])) as Record<
      ContactStage,
      number
    >
    const now = Date.now()
    let overdueTasks = 0

    const [contacts, companies, openTasks, recentContacts, recentActivities, upcomingTasks] =
      await Promise.all([
        countPages(
          (cursor) =>
            crmCall(() =>
              auth.api.crmListContacts({ query: { limit: CRM_MAX_PAGE_SIZE, cursor }, headers }),
            ),
          COUNT_LIMIT,
          (c) => {
            byStage[c.lifecycleStage] += 1
          },
        ),
        countPages(
          (cursor) =>
            crmCall(() =>
              auth.api.crmListCompanies({ query: { limit: CRM_MAX_PAGE_SIZE, cursor }, headers }),
            ),
          COUNT_LIMIT,
        ),
        countPages(
          (cursor) =>
            crmCall(() =>
              auth.api.crmListActivities({
                query: { type: "task", status: "open", limit: CRM_MAX_PAGE_SIZE, cursor },
                headers,
              }),
            ),
          COUNT_LIMIT,
          (t) => {
            if (t.dueAt && new Date(t.dueAt).getTime() < now) overdueTasks += 1
          },
        ),
        crmCall(() => auth.api.crmListContacts({ query: { limit: 5 }, headers })),
        crmCall(() =>
          auth.api.crmListActivities({
            query: { limit: 6, sortBy: "occurredAt", sortDirection: "desc" },
            headers,
          }),
        ),
        crmCall(() =>
          auth.api.crmListActivities({
            query: {
              type: "task",
              status: "open",
              dueAfter: new Date(now),
              sortBy: "occurredAt",
              sortDirection: "asc",
              limit: 50,
            },
            headers,
          }),
        ),
      ])

    const nextTasks = upcomingTasks.items
      .filter((t) => t.dueAt)
      .sort((a, b) => new Date(a.dueAt!).getTime() - new Date(b.dueAt!).getTime())
      .slice(0, 5)

    return {
      contacts,
      companies,
      openTasks,
      overdueTasks,
      // Stage counts are exact only when the contact count is not capped.
      contactsByStage: CONTACT_STAGES.map((s) => ({ ...s, count: byStage[s.id] })),
      recentContacts: recentContacts.items,
      recentActivities: recentActivities.items,
      nextTasks,
    }
  })

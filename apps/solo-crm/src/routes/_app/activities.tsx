import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { z } from "zod"

import { ActivityDialog } from "@/components/activity-dialog"
import { ActivityList } from "@/components/activity-list"
import { ErrorState } from "@/components/error-state"
import { PageBody, PageHeader } from "@/components/page-header"
import { CursorPagination } from "@/components/pagination"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { activityTypeSchema, taskStatusSchema } from "@/lib/schemas"
import { listActivities } from "@/server/activities.functions"
import { getCompanyNames } from "@/server/companies.functions"

const searchSchema = z.object({
  type: activityTypeSchema.optional().catch(undefined),
  status: taskStatusSchema.optional().catch(undefined),
  cursor: z.string().max(500).optional().catch(undefined),
})

/** Filter tabs: everything, by type, or open tasks only. */
const VIEWS = [
  { id: "all", label: "All", search: {} },
  {
    id: "open-tasks",
    label: "Open tasks",
    search: { type: "task", status: "open" },
  },
  { id: "call", label: "Calls", search: { type: "call" } },
  { id: "meeting", label: "Meetings", search: { type: "meeting" } },
  { id: "email", label: "Emails", search: { type: "email" } },
  { id: "task", label: "All tasks", search: { type: "task" } },
] as const

export const Route = createFileRoute("/_app/activities")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    // A status filter only applies to tasks.
    const filter = deps.status ? { ...deps, type: "task" as const } : deps
    const page = await listActivities({ data: filter })
    const companyIds = page.items.flatMap((a) => a.companyId ?? [])
    const companyNames = companyIds.length
      ? await getCompanyNames({ data: { companyIds } })
      : {}
    return { page, companyNames }
  },
  head: () => ({ meta: [{ title: "Activities · Solo CRM" }] }),
  component: ActivitiesPage,
  pendingComponent: () => (
    <>
      <PageHeader title="Activities" />
      <PageBody>
        <Skeleton className="h-96 w-full rounded-xl" />
      </PageBody>
    </>
  ),
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

function ActivitiesPage() {
  const { page, companyNames } = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const currentView =
    search.status === "open" ? "open-tasks" : (search.type ?? "all")

  return (
    <>
      <PageHeader
        title="Activities"
        description="Calls, meetings, emails and tasks, most recent first."
        actions={<ActivityDialog pickCompany />}
      />
      <PageBody>
        <Tabs
          value={currentView}
          onValueChange={(value) => {
            const view = VIEWS.find((v) => v.id === value)
            if (view) void navigate({ search: view.search })
          }}
        >
          <TabsList className="flex-wrap">
            {VIEWS.map((view) => (
              <TabsTrigger key={view.id} value={view.id}>
                {view.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Card>
          <CardContent>
            <ActivityList
              activities={page.items}
              renderLinks={(a) => (
                <>
                  {a.contactId && (
                    <>
                      {" · "}
                      <Link
                        to="/contacts/$contactId"
                        params={{ contactId: a.contactId }}
                        className="underline-offset-4 hover:underline"
                      >
                        Contact
                      </Link>
                    </>
                  )}
                  {a.companyId && (
                    <>
                      {" · "}
                      <Link
                        to="/companies/$companyId"
                        params={{ companyId: a.companyId }}
                        className="underline-offset-4 hover:underline"
                      >
                        {companyNames[a.companyId] ?? "Company"}
                      </Link>
                    </>
                  )}
                </>
              )}
            />
          </CardContent>
        </Card>
        <CursorPagination
          hasCursor={Boolean(search.cursor)}
          nextCursor={page.nextCursor}
          firstPage={{
            to: "/activities",
            search: { ...search, cursor: undefined },
          }}
          nextPage={{
            to: "/activities",
            search: { ...search, cursor: page.nextCursor ?? undefined },
          }}
        />
      </PageBody>
    </>
  )
}

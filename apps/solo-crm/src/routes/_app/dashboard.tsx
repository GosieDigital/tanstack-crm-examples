import { Link, createFileRoute } from "@tanstack/react-router"
import { RiAddLine, RiArrowRightLine } from "@remixicon/react"

import {
  ActivityIcon,
  StageBadge,
  TaskStatusBadge,
} from "@/components/crm-badges"
import { ErrorState } from "@/components/error-state"
import { PageBody, PageHeader } from "@/components/page-header"
import { ButtonLink } from "@/components/button-link"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  contactName,
  formatCount,
  formatDate,
  formatDateTime,
  formatMoney,
} from "@/lib/format"
import { getDashboard } from "@/server/dashboard.functions"

export const Route = createFileRoute("/_app/dashboard")({
  loader: () => getDashboard(),
  head: () => ({ meta: [{ title: "Dashboard · Solo CRM" }] }),
  component: DashboardPage,
  pendingComponent: DashboardSkeleton,
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

function DashboardPage() {
  const data = Route.useLoaderData()
  const { user } = Route.useRouteContext()
  const totalContacts = data.contacts.count

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Welcome back, ${user.name.split(" ")[0]}.`}
        actions={
          <ButtonLink to="/contacts/new">
            <RiAddLine />
            New contact
          </ButtonLink>
        }
      />
      <PageBody>
        <section
          aria-label="Key figures"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <StatCard
            label="Contacts"
            value={formatCount(data.contacts)}
            to="/contacts"
          />
          <StatCard
            label="Companies"
            value={formatCount(data.companies)}
            to="/companies"
          />
          <StatCard
            label="Open deals"
            value={formatCount(data.openDeals)}
            to="/deals"
          />
          <StatCard
            label={`Open pipeline value${data.openDeals.capped ? " (first 1,000 deals)" : ""}`}
            value={
              data.openDealValue.length === 0
                ? formatMoney(0, "USD")
                : data.openDealValue
                    .map((v) => formatMoney(v.amount, v.currency))
                    .join(" · ")
            }
            to="/deals"
            compact={data.openDealValue.length > 1}
          />
          <StatCard
            label="Open tasks"
            value={formatCount(data.openTasks)}
            to="/activities"
          />
          <StatCard
            label="Overdue tasks"
            value={data.overdueTasks.toLocaleString("en-US")}
            to="/activities"
            emphasis={data.overdueTasks > 0}
          />
        </section>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Contacts by stage</CardTitle>
              <CardDescription>
                {data.contacts.capped
                  ? `Based on your ${formatCount(data.contacts)} most recent contacts.`
                  : "Where your contacts are in their lifecycle."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {totalContacts === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No contacts yet.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {data.contactsByStage.map((stage) => {
                    const pct = Math.round((stage.count / totalContacts) * 100)
                    return (
                      <li key={stage.id} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <Link
                            to="/contacts"
                            search={{ stage: stage.id }}
                            className="font-medium hover:underline"
                          >
                            {stage.label}
                          </Link>
                          <span className="text-muted-foreground tabular-nums">
                            {stage.count} · {pct}%
                          </span>
                        </div>
                        <div
                          className="h-2 overflow-hidden rounded-full bg-muted"
                          role="progressbar"
                          aria-label={`${stage.label}: ${pct}%`}
                          aria-valuenow={pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Recent contacts</CardTitle>
              <CardDescription>The last contacts you added.</CardDescription>
              <CardAction>
                <ButtonLink variant="ghost" size="sm" to="/contacts">
                  View all
                  <RiArrowRightLine />
                </ButtonLink>
              </CardAction>
            </CardHeader>
            <CardContent>
              {data.recentContacts.length === 0 ? (
                <EmptyHint
                  text="Add your first contact to get started."
                  to="/contacts/new"
                  cta="Add contact"
                />
              ) : (
                <ul className="divide-y">
                  {data.recentContacts.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <Link
                          to="/contacts/$contactId"
                          params={{ contactId: c.id }}
                          className="block truncate text-sm font-medium hover:underline"
                        >
                          {contactName(c)}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {[c.jobTitle, c.email].filter(Boolean).join(" · ") ||
                            "—"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <StageBadge stage={c.lifecycleStage} />
                        <span className="hidden text-xs text-muted-foreground sm:inline">
                          {formatDate(c.createdAt)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Upcoming tasks</CardTitle>
              <CardDescription>
                Open tasks with the nearest due dates.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.nextTasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No upcoming tasks with a due date.
                </p>
              ) : (
                <ul className="divide-y">
                  {data.nextTasks.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <span className="truncate text-sm font-medium">
                        {t.title}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        Due {formatDateTime(t.dueAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>
                Calls, meetings, emails and tasks.
              </CardDescription>
              <CardAction>
                <ButtonLink variant="ghost" size="sm" to="/activities">
                  View all
                  <RiArrowRightLine />
                </ButtonLink>
              </CardAction>
            </CardHeader>
            <CardContent>
              {data.recentActivities.length === 0 ? (
                <EmptyHint
                  text="Log a call, meeting, email or task."
                  to="/activities"
                  cta="Go to activities"
                />
              ) : (
                <ul className="divide-y">
                  {data.recentActivities.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 py-2.5">
                      <ActivityIcon type={a.type} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {a.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(a.occurredAt)}
                        </p>
                      </div>
                      <TaskStatusBadge status={a.status} dueAt={a.dueAt} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </PageBody>
    </>
  )
}

function StatCard({
  label,
  value,
  to,
  emphasis = false,
  compact = false,
}: {
  label: string
  value: string
  to: "/contacts" | "/companies" | "/deals" | "/activities"
  emphasis?: boolean
  /** Smaller figure, for values that hold several amounts. */
  compact?: boolean
}) {
  return (
    <Link
      to={to}
      className="rounded-xl focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
    >
      <Card className="h-full transition-colors hover:bg-muted/40">
        <CardHeader>
          <CardDescription>{label}</CardDescription>
          <CardTitle
            className={`${compact ? "text-xl" : "text-3xl"} tabular-nums ${emphasis ? "text-destructive" : ""}`}
          >
            {value}
          </CardTitle>
        </CardHeader>
      </Card>
    </Link>
  )
}

function EmptyHint({
  text,
  to,
  cta,
}: {
  text: string
  to: "/contacts/new" | "/activities"
  cta: string
}) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-sm text-muted-foreground">{text}</p>
      <ButtonLink variant="outline" size="sm" to={to}>
        {cta}
      </ButtonLink>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <>
      <PageHeader title="Dashboard" />
      <PageBody>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl lg:col-span-2" />
        </div>
      </PageBody>
    </>
  )
}

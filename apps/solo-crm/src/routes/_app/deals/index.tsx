import { useEffect, useState } from "react"
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { RiAddLine, RiHandCoinLine, RiSearchLine } from "@remixicon/react"
import { z } from "zod"

import { ButtonLink } from "@/components/button-link"
import { ErrorState } from "@/components/error-state"
import { PageBody, PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { dealStageLabel } from "@/lib/crm-config"
import { formatDate, formatMoney } from "@/lib/format"
import { listDealBoard } from "@/server/deals.functions"

const searchSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
})

export const Route = createFileRoute("/_app/deals/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listDealBoard({ data: { q: deps.q || undefined } }),
  head: () => ({ meta: [{ title: "Deals · Solo CRM" }] }),
  component: DealsPage,
  pendingComponent: () => (
    <>
      <PageHeader title="Deals" />
      <PageBody>
        <Skeleton className="h-72 w-full rounded-xl" />
      </PageBody>
    </>
  ),
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

/** Sum of the amounts per currency, e.g. "$1,200.00 · €300.00". */
function columnTotal(
  deals: Array<{ amount?: number | null; currency?: string | null }>
): string | null {
  const totals = new Map<string, number>()
  for (const deal of deals) {
    if (deal.amount === null || deal.amount === undefined) continue
    const currency = deal.currency ?? "USD"
    totals.set(currency, (totals.get(currency) ?? 0) + deal.amount)
  }
  if (totals.size === 0) return null
  return [...totals]
    .map(([currency, amount]) => formatMoney(amount, currency))
    .join(" · ")
}

function DealsPage() {
  const { columns, companyNames } = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const [query, setQuery] = useState(search.q ?? "")
  useEffect(() => setQuery(search.q ?? ""), [search.q])
  const total = columns.reduce((sum, column) => sum + column.deals.length, 0)

  return (
    <>
      <PageHeader
        title="Deals"
        description="Your sales pipeline, by stage."
        actions={
          <ButtonLink to="/deals/new">
            <RiAddLine />
            New deal
          </ButtonLink>
        }
      />
      <PageBody>
        <form
          role="search"
          className="relative flex max-w-sm"
          onSubmit={(e) => {
            e.preventDefault()
            void navigate({ search: { q: query.trim() || undefined } })
          }}
        >
          <RiSearchLine
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            name="q"
            aria-label="Search deals"
            placeholder="Search deal names…"
            className="pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
        {total === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <RiHandCoinLine />
              </EmptyMedia>
              <EmptyTitle>
                {search.q ? "No matching deals" : "No deals yet"}
              </EmptyTitle>
              <EmptyDescription>
                {search.q
                  ? "Try a different search."
                  : "Track the opportunities you are working on."}
              </EmptyDescription>
            </EmptyHeader>
            {!search.q && (
              <EmptyContent>
                <ButtonLink to="/deals/new">
                  <RiAddLine />
                  New deal
                </ButtonLink>
              </EmptyContent>
            )}
          </Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {columns.map((column) => {
              const label = dealStageLabel(column.stage)
              const sum = columnTotal(column.deals)
              return (
                <section
                  key={column.stage}
                  aria-labelledby={`stage-${column.stage}`}
                  className="flex min-w-0 flex-col gap-2 rounded-2xl bg-muted/50 p-2"
                >
                  <header className="flex items-baseline justify-between gap-2 px-2 pt-1">
                    <h2
                      id={`stage-${column.stage}`}
                      className="text-sm font-medium"
                    >
                      {label}
                    </h2>
                    <span className="text-xs text-muted-foreground">
                      {column.deals.length}
                      {column.more ? "+" : ""}
                    </span>
                  </header>
                  {sum && (
                    <p className="px-2 text-xs text-muted-foreground">{sum}</p>
                  )}
                  {column.deals.length === 0 ? (
                    <p className="px-2 pb-2 text-xs text-muted-foreground">
                      No deals
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {column.deals.map((deal) => (
                        <li
                          key={deal.id}
                          className="rounded-xl border bg-card p-3 text-sm"
                        >
                          <Link
                            to="/deals/$dealId"
                            params={{ dealId: deal.id }}
                            className="block truncate font-medium hover:underline"
                          >
                            {deal.name}
                          </Link>
                          {deal.companyId && companyNames[deal.companyId] && (
                            <p className="truncate text-xs text-muted-foreground">
                              {companyNames[deal.companyId]}
                            </p>
                          )}
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
                            <span>
                              {formatMoney(deal.amount, deal.currency)}
                            </span>
                            {deal.status === "open" &&
                            deal.expectedCloseDate ? (
                              <span className="text-xs text-muted-foreground">
                                Close {formatDate(deal.expectedCloseDate)}
                              </span>
                            ) : deal.status !== "open" ? (
                              <Badge
                                variant={
                                  deal.status === "won" ? "default" : "outline"
                                }
                              >
                                {deal.status === "won" ? "Won" : "Lost"}
                              </Badge>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {column.more && (
                    <p className="px-2 pb-1 text-xs text-muted-foreground">
                      Showing the 100 newest.
                    </p>
                  )}
                </section>
              )
            })}
          </div>
        )}
      </PageBody>
    </>
  )
}

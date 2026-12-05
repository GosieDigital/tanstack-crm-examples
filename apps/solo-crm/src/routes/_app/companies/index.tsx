import { useEffect, useState } from "react"
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { RiAddLine, RiBuilding2Line, RiSearchLine } from "@remixicon/react"
import { z } from "zod"

import { ErrorState } from "@/components/error-state"
import { PageBody, PageHeader } from "@/components/page-header"
import { CursorPagination } from "@/components/pagination"
import { ButtonLink } from "@/components/button-link"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatDate } from "@/lib/format"
import { listCompanies } from "@/server/companies.functions"

const searchSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  cursor: z.string().max(500).optional().catch(undefined),
})

export const Route = createFileRoute("/_app/companies/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) =>
    listCompanies({ data: { ...deps, q: deps.q || undefined } }),
  head: () => ({ meta: [{ title: "Companies · Solo CRM" }] }),
  component: CompaniesPage,
  pendingComponent: () => (
    <>
      <PageHeader title="Companies" />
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

function CompaniesPage() {
  const page = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const [query, setQuery] = useState(search.q ?? "")
  useEffect(() => setQuery(search.q ?? ""), [search.q])

  return (
    <>
      <PageHeader
        title="Companies"
        description="Organizations your contacts work for."
        actions={
          <ButtonLink to="/companies/new">
            <RiAddLine />
            New company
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
            aria-label="Search companies"
            placeholder="Search name, domain, industry…"
            className="pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
        {page.items.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <RiBuilding2Line />
              </EmptyMedia>
              <EmptyTitle>
                {search.q ? "No matching companies" : "No companies yet"}
              </EmptyTitle>
              <EmptyDescription>
                {search.q
                  ? "Try a different search."
                  : "Add the organizations your contacts belong to."}
              </EmptyDescription>
            </EmptyHeader>
            {!search.q && (
              <EmptyContent>
                <ButtonLink to="/companies/new">
                  <RiAddLine />
                  New company
                </ButtonLink>
              </EmptyContent>
            )}
          </Empty>
        ) : (
          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead className="hidden md:table-cell">Domain</TableHead>
                  <TableHead className="hidden sm:table-cell">
                    Industry
                  </TableHead>
                  <TableHead className="hidden lg:table-cell">Added</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.items.map((company) => (
                  <TableRow key={company.id}>
                    <TableCell>
                      <Link
                        to="/companies/$companyId"
                        params={{ companyId: company.id }}
                        className="font-medium hover:underline"
                      >
                        {company.name}
                      </Link>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {company.domain ?? "—"}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">
                      {company.industry ?? "—"}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground lg:table-cell">
                      {formatDate(company.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <CursorPagination
          hasCursor={Boolean(search.cursor)}
          nextCursor={page.nextCursor}
          firstPage={{
            to: "/companies",
            search: { ...search, cursor: undefined },
          }}
          nextPage={{
            to: "/companies",
            search: { ...search, cursor: page.nextCursor ?? undefined },
          }}
        />
      </PageBody>
    </>
  )
}

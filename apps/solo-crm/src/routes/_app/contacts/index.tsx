import { useEffect, useState } from "react"
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import {
  RiAddLine,
  RiCloseLine,
  RiSearchLine,
  RiUser3Line,
} from "@remixicon/react"
import { z } from "zod"

import { StageBadge } from "@/components/crm-badges"
import { ErrorState } from "@/components/error-state"
import { PageBody, PageHeader } from "@/components/page-header"
import { CursorPagination } from "@/components/pagination"
import { Badge } from "@/components/ui/badge"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { CONTACT_STAGES } from "@/lib/crm-config"
import { contactName, formatDate } from "@/lib/format"
import { contactStageSchema } from "@/lib/schemas"
import { getCompanyNames } from "@/server/companies.functions"
import { listContacts } from "@/server/contacts.functions"

const searchSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  stage: contactStageSchema.optional().catch(undefined),
  companyId: z.string().max(200).optional().catch(undefined),
  cursor: z.string().max(500).optional().catch(undefined),
})

const ALL_STAGES = "all"

export const Route = createFileRoute("/_app/contacts/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const page = await listContacts({
      data: { ...deps, q: deps.q || undefined },
    })
    const companyIds = [
      ...page.items.flatMap((c) => c.companyId ?? []),
      ...(deps.companyId ? [deps.companyId] : []),
    ]
    const companyNames = companyIds.length
      ? await getCompanyNames({ data: { companyIds } })
      : {}
    return { page, companyNames }
  },
  head: () => ({ meta: [{ title: "Contacts · Solo CRM" }] }),
  component: ContactsPage,
  pendingComponent: ContactsSkeleton,
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

function ContactsPage() {
  const { page, companyNames } = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const [query, setQuery] = useState(search.q ?? "")
  useEffect(() => setQuery(search.q ?? ""), [search.q])

  const companyName = search.companyId
    ? (companyNames[search.companyId] ?? "Unknown company")
    : null
  const filtered = Boolean(search.q || search.stage || search.companyId)

  return (
    <>
      <PageHeader
        title="Contacts"
        description="People you keep in touch with."
        actions={
          <ButtonLink to="/contacts/new">
            <RiAddLine />
            New contact
          </ButtonLink>
        }
      />
      <PageBody>
        <div className="flex flex-wrap items-center gap-2">
          <form
            role="search"
            className="relative flex min-w-56 flex-1 sm:max-w-sm"
            onSubmit={(e) => {
              e.preventDefault()
              void navigate({
                search: (prev) => ({
                  ...prev,
                  q: query.trim() || undefined,
                  cursor: undefined,
                }),
              })
            }}
          >
            <RiSearchLine
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              name="q"
              aria-label="Search contacts"
              placeholder="Search name, email, title, phone…"
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </form>
          <Select
            items={[
              { value: ALL_STAGES, label: "All stages" },
              ...CONTACT_STAGES.map((s) => ({ value: s.id, label: s.label })),
            ]}
            value={search.stage ?? ALL_STAGES}
            onValueChange={(value) =>
              void navigate({
                search: (prev) => ({
                  ...prev,
                  stage:
                    value && value !== ALL_STAGES
                      ? contactStageSchema.parse(value)
                      : undefined,
                  cursor: undefined,
                }),
              })
            }
          >
            <SelectTrigger aria-label="Filter by stage" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_STAGES}>All stages</SelectItem>
              {CONTACT_STAGES.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {companyName && (
            <Badge variant="secondary" className="gap-1">
              Company: {companyName}
              <Link
                to="."
                search={(prev) => ({
                  ...prev,
                  companyId: undefined,
                  cursor: undefined,
                })}
                aria-label="Clear company filter"
                className="rounded-full hover:text-foreground"
              >
                <RiCloseLine className="size-3.5" />
              </Link>
            </Badge>
          )}
          {filtered && (
            <ButtonLink variant="ghost" size="sm" to="/contacts" search={{}}>
              Clear filters
            </ButtonLink>
          )}
        </div>

        {page.items.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <RiUser3Line />
              </EmptyMedia>
              <EmptyTitle>
                {filtered ? "No matching contacts" : "No contacts yet"}
              </EmptyTitle>
              <EmptyDescription>
                {filtered
                  ? "Try a different search or clear the filters."
                  : "Add the people you work with to keep track of them."}
              </EmptyDescription>
            </EmptyHeader>
            {!filtered && (
              <EmptyContent>
                <ButtonLink to="/contacts/new">
                  <RiAddLine />
                  New contact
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
                  <TableHead className="hidden md:table-cell">Email</TableHead>
                  <TableHead className="hidden lg:table-cell">
                    Company
                  </TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead className="hidden sm:table-cell">Added</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.items.map((contact) => (
                  <TableRow key={contact.id}>
                    <TableCell>
                      <Link
                        to="/contacts/$contactId"
                        params={{ contactId: contact.id }}
                        className="font-medium hover:underline"
                      >
                        {contactName(contact)}
                      </Link>
                      {contact.jobTitle && (
                        <p className="text-xs text-muted-foreground">
                          {contact.jobTitle}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {contact.email ?? "—"}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {contact.companyId ? (
                        <Link
                          to="/companies/$companyId"
                          params={{ companyId: contact.companyId }}
                          className="hover:underline"
                        >
                          {companyNames[contact.companyId] ?? "Company"}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StageBadge stage={contact.lifecycleStage} />
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">
                      {formatDate(contact.createdAt)}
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
            to: "/contacts",
            search: { ...search, cursor: undefined },
          }}
          nextPage={{
            to: "/contacts",
            search: { ...search, cursor: page.nextCursor ?? undefined },
          }}
        />
      </PageBody>
    </>
  )
}

function ContactsSkeleton() {
  return (
    <>
      <PageHeader
        title="Contacts"
        description="People you keep in touch with."
      />
      <PageBody>
        <Skeleton className="h-8 w-full max-w-sm" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </PageBody>
    </>
  )
}

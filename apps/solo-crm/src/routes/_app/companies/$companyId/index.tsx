import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { RiAddLine, RiEditLine } from "@remixicon/react"
import { toast } from "sonner"

import { ActivityDialog } from "@/components/activity-dialog"
import { ActivityList } from "@/components/activity-list"
import { ConfirmDelete } from "@/components/confirm-delete"
import { StageBadge } from "@/components/crm-badges"
import { ErrorState } from "@/components/error-state"
import { errorMessage } from "@/components/form-utils"
import { NotesPanel } from "@/components/notes-panel"
import { RelatedDeals } from "@/components/related-deals"
import { TagsPanel } from "@/components/tags-panel"
import { TimelinePanel } from "@/components/timeline-panel"
import { PageBody, PageHeader } from "@/components/page-header"
import { RecordNotFound } from "@/components/record-not-found"
import { DetailSkeleton } from "@/components/detail-skeleton"
import { ButtonLink } from "@/components/button-link"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { contactName, formatDate } from "@/lib/format"
import { listActivities } from "@/server/activities.functions"
import { deleteCompany, getCompany } from "@/server/companies.functions"
import { listCompanyDeals } from "@/server/deals.functions"
import { listNotes } from "@/server/notes.functions"
import { listRecordTags, listTags } from "@/server/tags.functions"
import { listTimeline } from "@/server/timeline.functions"

export const Route = createFileRoute("/_app/companies/$companyId/")({
  loader: async ({ params: { companyId } }) => {
    const record = { entityType: "company", entityId: companyId } as const
    const [detail, notes, activities, deals, tags, allTags, timeline] =
      await Promise.all([
        getCompany({ data: { companyId } }),
        listNotes({ data: record }),
        listActivities({ data: { companyId } }),
        listCompanyDeals({ data: { companyId } }),
        listRecordTags({ data: record }),
        listTags(),
        listTimeline({ data: record }),
      ])
    return {
      ...detail,
      notes: notes.items,
      activities,
      deals,
      tags,
      allTags,
      timeline,
    }
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.company.name ?? "Company"} · Solo CRM` }],
  }),
  component: CompanyPage,
  pendingComponent: DetailSkeleton,
  notFoundComponent: () => <RecordNotFound kind="company" />,
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

function CompanyPage() {
  const {
    company,
    contacts,
    moreContacts,
    notes,
    activities,
    deals,
    tags,
    allTags,
    timeline,
  } = Route.useLoaderData()
  const record = { entityType: "company", entityId: company.id } as const
  const navigate = useNavigate()
  const remove = useServerFn(deleteCompany)

  return (
    <>
      <PageHeader
        title={company.name}
        description={company.industry ?? undefined}
        backLink={
          <Link
            to="/companies"
            className="text-xs text-muted-foreground hover:underline"
          >
            ← Companies
          </Link>
        }
        actions={
          <>
            <ButtonLink
              variant="outline"
              to="/companies/$companyId/edit"
              params={{ companyId: company.id }}
            >
              <RiEditLine />
              Edit
            </ButtonLink>
            <ConfirmDelete
              title={`Delete ${company.name}?`}
              description="The company, its notes and its tags are deleted permanently. Its contacts and deals are kept, without the company."
              onConfirm={async () => {
                try {
                  await remove({ data: { companyId: company.id } })
                  toast.success("Company deleted")
                  await navigate({ to: "/companies", replace: true })
                } catch (e) {
                  toast.error(errorMessage(e, "Could not delete the company."))
                }
              }}
            />
          </>
        }
      />
      <PageBody>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="flex flex-col gap-4 lg:col-span-1">
            <Card>
              <CardHeader>
                <CardTitle>Details</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
                  <dt className="text-muted-foreground">Domain</dt>
                  <dd>{company.domain ?? "—"}</dd>
                  <dt className="text-muted-foreground">Website</dt>
                  <dd className="min-w-0 truncate">
                    {company.website ? (
                      <a
                        href={company.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                      >
                        {company.website}
                      </a>
                    ) : (
                      "—"
                    )}
                  </dd>
                  <dt className="text-muted-foreground">Industry</dt>
                  <dd>{company.industry ?? "—"}</dd>
                  <dt className="text-muted-foreground">Phone</dt>
                  <dd>{company.phone ?? "—"}</dd>
                  <dt className="text-muted-foreground">Added</dt>
                  <dd>{formatDate(company.createdAt)}</dd>
                </dl>
                {company.description && (
                  <p className="mt-4 border-t pt-4 text-sm whitespace-pre-wrap">
                    {company.description}
                  </p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Contacts</CardTitle>
                <CardDescription>
                  {contacts.length === 0
                    ? "No contacts at this company yet."
                    : `${contacts.length}${moreContacts ? "+" : ""} contact${contacts.length === 1 ? "" : "s"}`}
                </CardDescription>
                <CardAction>
                  <ButtonLink
                    variant="ghost"
                    size="sm"
                    to="/contacts/new"
                    search={{ companyId: company.id }}
                  >
                    <RiAddLine />
                    Add
                  </ButtonLink>
                </CardAction>
              </CardHeader>
              {contacts.length > 0 && (
                <CardContent>
                  <ul className="divide-y">
                    {contacts.map((c) => (
                      <li
                        key={c.id}
                        className="flex items-center justify-between gap-2 py-2"
                      >
                        <div className="min-w-0">
                          <Link
                            to="/contacts/$contactId"
                            params={{ contactId: c.id }}
                            className="block truncate text-sm font-medium hover:underline"
                          >
                            {contactName(c)}
                          </Link>
                          {c.jobTitle && (
                            <p className="truncate text-xs text-muted-foreground">
                              {c.jobTitle}
                            </p>
                          )}
                        </div>
                        <StageBadge stage={c.lifecycleStage} />
                      </li>
                    ))}
                  </ul>
                  {moreContacts && (
                    <ButtonLink
                      variant="link"
                      className="px-0"
                      to="/contacts"
                      search={{ companyId: company.id }}
                    >
                      View all contacts
                    </ButtonLink>
                  )}
                </CardContent>
              )}
            </Card>
            <TagsPanel record={record} tags={tags} allTags={allTags} />
          </div>
          <div className="flex flex-col gap-4 lg:col-span-2">
            <RelatedDeals
              deals={deals}
              description={`Deals with ${company.name}.`}
              newDealSearch={{ companyId: company.id }}
            />
            <Card>
              <CardHeader>
                <CardTitle>Activities</CardTitle>
                <CardDescription>Logged with {company.name}.</CardDescription>
                <CardAction>
                  <ActivityDialog companyId={company.id} />
                </CardAction>
              </CardHeader>
              <CardContent>
                <ActivityList activities={activities.items} />
              </CardContent>
            </Card>
            <NotesPanel record={record} notes={notes} />
            <TimelinePanel
              record={record}
              entries={timeline.entries}
              nextCursor={timeline.nextCursor}
            />
          </div>
        </div>
      </PageBody>
    </>
  )
}

import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { RiEditLine } from "@remixicon/react"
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
import { deleteContact, getContact } from "@/server/contacts.functions"
import { listContactDeals } from "@/server/deals.functions"
import { listNotes } from "@/server/notes.functions"
import { listRecordTags, listTags } from "@/server/tags.functions"
import { listTimeline } from "@/server/timeline.functions"

export const Route = createFileRoute("/_app/contacts/$contactId/")({
  loader: async ({ params: { contactId } }) => {
    const record = { entityType: "contact", entityId: contactId } as const
    const [
      { contact, company },
      notes,
      activities,
      deals,
      tags,
      allTags,
      timeline,
    ] = await Promise.all([
      getContact({ data: { contactId } }),
      listNotes({ data: record }),
      listActivities({ data: { contactId } }),
      listContactDeals({ data: { contactId } }),
      listRecordTags({ data: record }),
      listTags(),
      listTimeline({ data: record }),
    ])
    return {
      contact,
      company,
      notes: notes.items,
      activities,
      deals,
      tags,
      allTags,
      timeline,
    }
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: `${loaderData ? contactName(loaderData.contact) : "Contact"} · Solo CRM`,
      },
    ],
  }),
  component: ContactPage,
  pendingComponent: DetailSkeleton,
  notFoundComponent: () => <RecordNotFound kind="contact" />,
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

function ContactPage() {
  const {
    contact,
    company,
    notes,
    activities,
    deals,
    tags,
    allTags,
    timeline,
  } = Route.useLoaderData()
  const record = { entityType: "contact", entityId: contact.id } as const
  const navigate = useNavigate()
  const remove = useServerFn(deleteContact)
  const name = contactName(contact)

  return (
    <>
      <PageHeader
        title={name}
        description={
          [contact.jobTitle, company?.name].filter(Boolean).join(" at ") ||
          undefined
        }
        backLink={
          <Link
            to="/contacts"
            className="text-xs text-muted-foreground hover:underline"
          >
            ← Contacts
          </Link>
        }
        actions={
          <>
            <ButtonLink
              variant="outline"
              to="/contacts/$contactId/edit"
              params={{ contactId: contact.id }}
            >
              <RiEditLine />
              Edit
            </ButtonLink>
            <ConfirmDelete
              title={`Delete ${name}?`}
              description="The contact, its notes and its tags are deleted permanently. Logged activities and deals are kept, without the link to this contact."
              onConfirm={async () => {
                try {
                  await remove({ data: { contactId: contact.id } })
                  toast.success("Contact deleted")
                  await navigate({ to: "/contacts", replace: true })
                } catch (e) {
                  toast.error(errorMessage(e, "Could not delete the contact."))
                }
              }}
            />
          </>
        }
      />
      <PageBody>
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <div className="flex flex-col gap-4 lg:col-span-1">
            <Card>
              <CardHeader>
                <CardTitle>Details</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
                  <dt className="text-muted-foreground">Stage</dt>
                  <dd>
                    <StageBadge stage={contact.lifecycleStage} />
                  </dd>
                  <dt className="text-muted-foreground">Email</dt>
                  <dd className="min-w-0 truncate">
                    {contact.email ? (
                      <a
                        href={`mailto:${contact.email}`}
                        className="hover:underline"
                      >
                        {contact.email}
                      </a>
                    ) : (
                      "—"
                    )}
                  </dd>
                  <dt className="text-muted-foreground">Phone</dt>
                  <dd>
                    {contact.phone ? (
                      <a
                        href={`tel:${contact.phone}`}
                        className="hover:underline"
                      >
                        {contact.phone}
                      </a>
                    ) : (
                      "—"
                    )}
                  </dd>
                  <dt className="text-muted-foreground">Job title</dt>
                  <dd>{contact.jobTitle ?? "—"}</dd>
                  <dt className="text-muted-foreground">Company</dt>
                  <dd>
                    {company ? (
                      <Link
                        to="/companies/$companyId"
                        params={{ companyId: company.id }}
                        className="hover:underline"
                      >
                        {company.name}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </dd>
                  <dt className="text-muted-foreground">Added</dt>
                  <dd>{formatDate(contact.createdAt)}</dd>
                  <dt className="text-muted-foreground">Updated</dt>
                  <dd>{formatDate(contact.updatedAt)}</dd>
                </dl>
                {contact.description && (
                  <p className="mt-4 border-t pt-4 text-sm whitespace-pre-wrap">
                    {contact.description}
                  </p>
                )}
              </CardContent>
            </Card>
            <TagsPanel record={record} tags={tags} allTags={allTags} />
          </div>
          <div className="flex flex-col gap-4 lg:col-span-2">
            <RelatedDeals
              deals={deals}
              description={`Deals ${name} is part of.`}
              newDealSearch={{
                contactId: contact.id,
                companyId: contact.companyId ?? undefined,
              }}
            />
            <Card>
              <CardHeader>
                <CardTitle>Activities</CardTitle>
                <CardDescription>
                  Calls, meetings, emails and tasks with {name}.
                </CardDescription>
                <CardAction>
                  <ActivityDialog contactId={contact.id} />
                </CardAction>
              </CardHeader>
              <CardContent>
                <ActivityList activities={activities.items} />
                {activities.nextCursor && (
                  <ButtonLink variant="link" className="px-0" to="/activities">
                    Older activities are on the Activities page
                  </ButtonLink>
                )}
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

import { useState } from "react"
import {
  Link,
  createFileRoute,
  useHydrated,
  useNavigate,
  useRouter,
} from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { RiCloseLine, RiEditLine } from "@remixicon/react"
import { toast } from "sonner"

import { ButtonLink } from "@/components/button-link"
import { ConfirmDelete } from "@/components/confirm-delete"
import { DealStageBadge } from "@/components/crm-badges"
import { DetailSkeleton } from "@/components/detail-skeleton"
import { ErrorState } from "@/components/error-state"
import { errorMessage, focusFirstInvalid } from "@/components/form-utils"
import { NotesPanel } from "@/components/notes-panel"
import { PageBody, PageHeader } from "@/components/page-header"
import { RecordNotFound } from "@/components/record-not-found"
import { SelectField } from "@/components/select-field"
import { TagsPanel } from "@/components/tags-panel"
import { TimelinePanel } from "@/components/timeline-panel"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { DEAL_STAGES } from "@/lib/crm-config"
import type { DealStage } from "@/lib/crm-config"
import { contactName, formatDate, formatMoney } from "@/lib/format"
import { listContactOptions } from "@/server/contacts.functions"
import {
  deleteDeal,
  getDeal,
  linkDealContact,
  moveDealStage,
  unlinkDealContact,
} from "@/server/deals.functions"
import { listNotes } from "@/server/notes.functions"
import { listRecordTags, listTags } from "@/server/tags.functions"
import { listTimeline } from "@/server/timeline.functions"

export const Route = createFileRoute("/_app/deals/$dealId/")({
  loader: async ({ params: { dealId } }) => {
    const record = { entityType: "deal", entityId: dealId } as const
    const [detail, notes, tags, allTags, timeline, contactOptions] =
      await Promise.all([
        getDeal({ data: { dealId } }),
        listNotes({ data: record }),
        listRecordTags({ data: record }),
        listTags(),
        listTimeline({ data: record }),
        listContactOptions(),
      ])
    return {
      ...detail,
      notes: notes.items,
      tags,
      allTags,
      timeline,
      contactOptions,
    }
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.deal.name ?? "Deal"} · Solo CRM` }],
  }),
  component: DealPage,
  pendingComponent: DetailSkeleton,
  notFoundComponent: () => <RecordNotFound kind="deal" />,
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

function DealPage() {
  const {
    deal,
    company,
    contacts,
    moreContacts,
    notes,
    tags,
    allTags,
    timeline,
    contactOptions,
  } = Route.useLoaderData()
  const navigate = useNavigate()
  const remove = useServerFn(deleteDeal)
  const record = { entityType: "deal", entityId: deal.id } as const

  return (
    <>
      <PageHeader
        title={deal.name}
        description={company?.name}
        backLink={
          <Link
            to="/deals"
            className="text-xs text-muted-foreground hover:underline"
          >
            ← Deals
          </Link>
        }
        actions={
          <>
            <ButtonLink
              variant="outline"
              to="/deals/$dealId/edit"
              params={{ dealId: deal.id }}
            >
              <RiEditLine />
              Edit
            </ButtonLink>
            <ConfirmDelete
              title={`Delete ${deal.name}?`}
              description="The deal, its notes, tags and contact links are deleted permanently. The contacts themselves are kept."
              onConfirm={async () => {
                try {
                  await remove({ data: { dealId: deal.id } })
                  toast.success("Deal deleted")
                  await navigate({ to: "/deals", replace: true })
                } catch (e) {
                  toast.error(errorMessage(e, "Could not delete the deal."))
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
                    <DealStageBadge stage={deal.stage} status={deal.status} />
                  </dd>
                  <dt className="text-muted-foreground">Amount</dt>
                  <dd>{formatMoney(deal.amount, deal.currency)}</dd>
                  <dt className="text-muted-foreground">Expected close</dt>
                  <dd>{formatDate(deal.expectedCloseDate)}</dd>
                  {deal.closedAt && (
                    <>
                      <dt className="text-muted-foreground">Closed</dt>
                      <dd>{formatDate(deal.closedAt)}</dd>
                    </>
                  )}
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
                  <dd>{formatDate(deal.createdAt)}</dd>
                </dl>
                {deal.description && (
                  <p className="mt-4 border-t pt-4 text-sm whitespace-pre-wrap">
                    {deal.description}
                  </p>
                )}
              </CardContent>
            </Card>
            <StageCard
              dealId={deal.id}
              stage={deal.stage}
              status={deal.status}
            />
            <TagsPanel record={record} tags={tags} allTags={allTags} />
          </div>
          <div className="flex flex-col gap-4 lg:col-span-2">
            <DealContacts
              dealId={deal.id}
              contacts={contacts}
              moreContacts={moreContacts}
              options={contactOptions}
            />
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

/**
 * Moves the deal through the pipeline. Every stage is offered; the CRM
 * decides whether the move is allowed (a won or lost deal is closed) and its
 * message is shown when it is not.
 */
function StageCard({
  dealId,
  stage,
  status,
}: {
  dealId: string
  stage: DealStage
  status: string
}) {
  const router = useRouter()
  const move = useServerFn(moveDealStage)
  const hydrated = useHydrated()
  const others = DEAL_STAGES.filter((s) => s.id !== stage)
  const [target, setTarget] = useState<string>(others[0].id)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const form = event.currentTarget as HTMLFormElement
    const next = DEAL_STAGES.find((s) => s.id === target)
    if (!next) return
    setPending(true)
    setError(null)
    try {
      await move({ data: { dealId, stage: next.id } })
      toast.success(`Moved to ${next.label}`)
      await router.invalidate()
    } catch (e) {
      setError(errorMessage(e, "Could not move the deal."))
      focusFirstInvalid(form)
    } finally {
      setPending(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pipeline</CardTitle>
        <CardDescription>
          {status === "open"
            ? "Move the deal to another stage."
            : "This deal is closed."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form method="post" onSubmit={onSubmit} className="flex flex-col gap-3">
          {error && (
            <Alert
              variant="destructive"
              role="alert"
              tabIndex={-1}
              data-form-error
            >
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <SelectField
            id="move-stage"
            label="Move to"
            items={others.map((s) => ({ value: s.id, label: s.label }))}
            value={target}
            onValueChange={setTarget}
          />
          <div>
            <Button type="submit" size="sm" disabled={!hydrated || pending}>
              {pending && <Spinner />}
              Move deal
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

/** Contacts linked to the deal, with link and unlink. */
function DealContacts({
  dealId,
  contacts,
  moreContacts,
  options,
}: {
  dealId: string
  contacts: Array<{
    id: string
    firstName?: string | null
    lastName?: string | null
    email?: string | null
    jobTitle?: string | null
  }>
  moreContacts: boolean
  options: Array<{ id: string; name: string }>
}) {
  const router = useRouter()
  const link = useServerFn(linkDealContact)
  const unlink = useServerFn(unlinkDealContact)
  const hydrated = useHydrated()
  const linked = new Set(contacts.map((c) => c.id))
  const available = options.filter((o) => !linked.has(o.id))
  const [contactId, setContactId] = useState<string>("")
  const [pending, setPending] = useState(false)
  const selected = available.some((o) => o.id === contactId)
    ? contactId
    : (available[0]?.id ?? "")

  async function onLink(event: React.FormEvent) {
    event.preventDefault()
    if (!selected) return
    setPending(true)
    try {
      await link({ data: { dealId, contactId: selected } })
      await router.invalidate()
    } catch (e) {
      toast.error(errorMessage(e, "Could not link the contact."))
    } finally {
      setPending(false)
    }
  }

  async function onUnlink(id: string) {
    try {
      await unlink({ data: { dealId, contactId: id } })
      await router.invalidate()
    } catch (e) {
      toast.error(errorMessage(e, "Could not unlink the contact."))
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Contacts</CardTitle>
        <CardDescription>People involved in this deal.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {contacts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No contacts linked yet.
          </p>
        ) : (
          <ul className="divide-y">
            {contacts.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between gap-2 py-2 first:pt-0"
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
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Unlink ${contactName(c)}`}
                  disabled={!hydrated}
                  onClick={() => void onUnlink(c.id)}
                >
                  <RiCloseLine />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {moreContacts && (
          <p className="text-xs text-muted-foreground">
            Showing the first 50 contacts.
          </p>
        )}
        {available.length > 0 && (
          <form
            method="post"
            onSubmit={onLink}
            className="flex items-end gap-2"
          >
            <div className="flex-1">
              <SelectField
                id="link-contact"
                label="Link a contact"
                items={available.map((o) => ({ value: o.id, label: o.name }))}
                value={selected}
                onValueChange={setContactId}
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              disabled={!hydrated || pending}
            >
              {pending && <Spinner />}
              Link
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

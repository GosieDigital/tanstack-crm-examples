import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { toast } from "sonner"
import { z } from "zod"

import { DealForm } from "@/components/deal-form"
import { ErrorState } from "@/components/error-state"
import { PageBody, PageHeader } from "@/components/page-header"
import { getCompanyNames } from "@/server/companies.functions"
import { createDeal } from "@/server/deals.functions"

export const Route = createFileRoute("/_app/deals/new")({
  validateSearch: z.object({
    companyId: z.string().max(200).optional().catch(undefined),
    contactId: z.string().max(200).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ companyId: search.companyId }),
  // The company the page was opened from, preselected with its name.
  loader: async ({ deps: { companyId } }) => {
    if (!companyId) return { company: null }
    const names = await getCompanyNames({ data: { companyIds: [companyId] } })
    const label = names[companyId]
    return { company: label ? { value: companyId, label } : null }
  },
  head: () => ({ meta: [{ title: "New deal · Solo CRM" }] }),
  component: NewDealPage,
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

function NewDealPage() {
  const { company } = Route.useLoaderData()
  const { contactId } = Route.useSearch()
  const navigate = useNavigate()
  const create = useServerFn(createDeal)
  return (
    <>
      <PageHeader
        title="New deal"
        description={
          contactId
            ? "The deal is linked to the contact you came from."
            : undefined
        }
        backLink={
          <Link
            to="/deals"
            className="text-xs text-muted-foreground hover:underline"
          >
            ← Deals
          </Link>
        }
      />
      <PageBody>
        <DealForm
          company={company}
          showStage
          submitLabel="Create deal"
          onCancel={() => void navigate({ to: "/deals" })}
          onSubmit={async (values) => {
            const deal = await create({ data: { ...values, contactId } })
            toast.success("Deal created")
            await navigate({
              to: "/deals/$dealId",
              params: { dealId: deal.id },
            })
          }}
        />
      </PageBody>
    </>
  )
}

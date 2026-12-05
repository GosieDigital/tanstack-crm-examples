import {
  Link,
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { toast } from "sonner"

import { DealForm } from "@/components/deal-form"
import { ErrorState } from "@/components/error-state"
import { PageBody, PageHeader } from "@/components/page-header"
import { RecordNotFound } from "@/components/record-not-found"
import { fromMinorUnits } from "@/lib/schemas"
import type { DealFormValues } from "@/lib/schemas"
import { listCompanyOptions } from "@/server/companies.functions"
import { getDeal, updateDeal } from "@/server/deals.functions"

export const Route = createFileRoute("/_app/deals/$dealId/edit")({
  loader: async ({ params }) => {
    const [{ deal }, companies] = await Promise.all([
      getDeal({ data: { dealId: params.dealId } }),
      listCompanyOptions(),
    ])
    return { deal, companies }
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `Edit ${loaderData?.deal.name ?? "deal"} · Solo CRM` }],
  }),
  component: EditDealPage,
  notFoundComponent: () => <RecordNotFound kind="deal" />,
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

function EditDealPage() {
  const { deal, companies } = Route.useLoaderData()
  const navigate = useNavigate()
  const router = useRouter()
  const update = useServerFn(updateDeal)
  const toDetail = {
    to: "/deals/$dealId",
    params: { dealId: deal.id },
  } as const

  return (
    <>
      <PageHeader
        title={`Edit ${deal.name}`}
        backLink={
          <Link
            {...toDetail}
            className="text-xs text-muted-foreground hover:underline"
          >
            ← {deal.name}
          </Link>
        }
      />
      <PageBody>
        <DealForm
          companies={companies}
          showStage={false}
          defaultValues={{
            name: deal.name,
            amount: fromMinorUnits(deal.amount),
            currency: (deal.currency ?? "USD") as DealFormValues["currency"],
            expectedCloseDate: deal.expectedCloseDate
              ? new Date(deal.expectedCloseDate).toISOString().slice(0, 10)
              : "",
            companyId: deal.companyId ?? "",
            description: deal.description ?? "",
          }}
          submitLabel="Save changes"
          onCancel={() => void navigate(toDetail)}
          onSubmit={async ({ stage: _stage, ...values }) => {
            await update({ data: { dealId: deal.id, ...values } })
            toast.success("Deal updated")
            await router.invalidate()
            await navigate(toDetail)
          }}
        />
      </PageBody>
    </>
  )
}

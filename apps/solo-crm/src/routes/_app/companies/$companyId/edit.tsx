import {
  Link,
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { toast } from "sonner"

import { CompanyForm } from "@/components/company-form"
import { ErrorState } from "@/components/error-state"
import { PageBody, PageHeader } from "@/components/page-header"
import { RecordNotFound } from "@/components/record-not-found"
import { getCompany, updateCompany } from "@/server/companies.functions"

export const Route = createFileRoute("/_app/companies/$companyId/edit")({
  loader: async ({ params }) =>
    (await getCompany({ data: { companyId: params.companyId } })).company,
  head: ({ loaderData }) => ({
    meta: [{ title: `Edit ${loaderData?.name ?? "company"} · Solo CRM` }],
  }),
  component: EditCompanyPage,
  notFoundComponent: () => <RecordNotFound kind="company" />,
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

function EditCompanyPage() {
  const company = Route.useLoaderData()
  const navigate = useNavigate()
  const router = useRouter()
  const update = useServerFn(updateCompany)
  const toDetail = {
    to: "/companies/$companyId",
    params: { companyId: company.id },
  } as const

  return (
    <>
      <PageHeader
        title={`Edit ${company.name}`}
        backLink={
          <Link
            {...toDetail}
            className="text-xs text-muted-foreground hover:underline"
          >
            ← {company.name}
          </Link>
        }
      />
      <PageBody>
        <CompanyForm
          defaultValues={{
            name: company.name,
            domain: company.domain ?? "",
            website: company.website ?? "",
            industry: company.industry ?? "",
            phone: company.phone ?? "",
            description: company.description ?? "",
          }}
          submitLabel="Save changes"
          onCancel={() => void navigate(toDetail)}
          onSubmit={async (values) => {
            await update({ data: { companyId: company.id, ...values } })
            toast.success("Company updated")
            await router.invalidate()
            await navigate(toDetail)
          }}
        />
      </PageBody>
    </>
  )
}

import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { toast } from "sonner"

import { CompanyForm } from "@/components/company-form"
import { PageBody, PageHeader } from "@/components/page-header"
import { createCompany } from "@/server/companies.functions"

export const Route = createFileRoute("/_app/companies/new")({
  head: () => ({ meta: [{ title: "New company · Solo CRM" }] }),
  component: NewCompanyPage,
})

function NewCompanyPage() {
  const navigate = useNavigate()
  const create = useServerFn(createCompany)
  return (
    <>
      <PageHeader
        title="New company"
        backLink={
          <Link
            to="/companies"
            className="text-xs text-muted-foreground hover:underline"
          >
            ← Companies
          </Link>
        }
      />
      <PageBody>
        <CompanyForm
          submitLabel="Create company"
          onCancel={() => void navigate({ to: "/companies" })}
          onSubmit={async (values) => {
            const company = await create({ data: values })
            toast.success("Company created")
            await navigate({
              to: "/companies/$companyId",
              params: { companyId: company.id },
            })
          }}
        />
      </PageBody>
    </>
  )
}

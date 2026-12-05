import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { toast } from "sonner"
import { z } from "zod"

import { ContactForm } from "@/components/contact-form"
import { ErrorState } from "@/components/error-state"
import { PageBody, PageHeader } from "@/components/page-header"
import { getCompanyNames } from "@/server/companies.functions"
import { createContact } from "@/server/contacts.functions"

export const Route = createFileRoute("/_app/contacts/new")({
  validateSearch: z.object({
    companyId: z.string().max(200).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ companyId: search.companyId }),
  // The company the page was opened from, preselected with its name.
  loader: async ({ deps: { companyId } }) => {
    if (!companyId) return { company: null }
    const names = await getCompanyNames({ data: { companyIds: [companyId] } })
    const label = names[companyId]
    return { company: label ? { value: companyId, label } : null }
  },
  head: () => ({ meta: [{ title: "New contact · Solo CRM" }] }),
  component: NewContactPage,
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

function NewContactPage() {
  const { company } = Route.useLoaderData()
  const navigate = useNavigate()
  const create = useServerFn(createContact)

  return (
    <>
      <PageHeader
        title="New contact"
        backLink={
          <Link
            to="/contacts"
            className="text-xs text-muted-foreground hover:underline"
          >
            ← Contacts
          </Link>
        }
      />
      <PageBody>
        <ContactForm
          company={company}
          submitLabel="Create contact"
          onCancel={() => void navigate({ to: "/contacts" })}
          onSubmit={async (values) => {
            const contact = await create({ data: values })
            toast.success("Contact created")
            await navigate({
              to: "/contacts/$contactId",
              params: { contactId: contact.id },
            })
          }}
        />
      </PageBody>
    </>
  )
}

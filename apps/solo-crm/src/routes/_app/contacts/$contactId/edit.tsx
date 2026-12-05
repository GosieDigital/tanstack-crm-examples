import {
  Link,
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { toast } from "sonner"

import { ContactForm, contactToFormValues } from "@/components/contact-form"
import { ErrorState } from "@/components/error-state"
import { PageBody, PageHeader } from "@/components/page-header"
import { contactName } from "@/lib/format"
import { listCompanyOptions } from "@/server/companies.functions"
import { getContact, updateContact } from "@/server/contacts.functions"
import { RecordNotFound } from "@/components/record-not-found"

export const Route = createFileRoute("/_app/contacts/$contactId/edit")({
  loader: async ({ params }) => {
    const [{ contact }, companies] = await Promise.all([
      getContact({ data: { contactId: params.contactId } }),
      listCompanyOptions(),
    ])
    return { contact, companies }
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: `Edit ${loaderData ? contactName(loaderData.contact) : "contact"} · Solo CRM`,
      },
    ],
  }),
  component: EditContactPage,
  notFoundComponent: () => <RecordNotFound kind="contact" />,
  errorComponent: ({ error, reset }) => (
    <PageBody>
      <ErrorState error={error} onRetry={reset} />
    </PageBody>
  ),
})

function EditContactPage() {
  const { contact, companies } = Route.useLoaderData()
  const navigate = useNavigate()
  const router = useRouter()
  const update = useServerFn(updateContact)
  const toDetail = {
    to: "/contacts/$contactId",
    params: { contactId: contact.id },
  } as const

  return (
    <>
      <PageHeader
        title={`Edit ${contactName(contact)}`}
        backLink={
          <Link
            {...toDetail}
            className="text-xs text-muted-foreground hover:underline"
          >
            ← {contactName(contact)}
          </Link>
        }
      />
      <PageBody>
        <ContactForm
          companies={companies}
          defaultValues={contactToFormValues(contact)}
          submitLabel="Save changes"
          onCancel={() => void navigate(toDetail)}
          onSubmit={async (values) => {
            await update({ data: { contactId: contact.id, ...values } })
            toast.success("Contact updated")
            await router.invalidate()
            await navigate(toDetail)
          }}
        />
      </PageBody>
    </>
  )
}

import { RiQuestionLine } from "@remixicon/react"

import { PageBody, PageHeader } from "@/components/page-header"
import { ButtonLink } from "@/components/button-link"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"

const LISTS = {
  contact: { to: "/contacts", title: "Contact not found" },
  company: { to: "/companies", title: "Company not found" },
  deal: { to: "/deals", title: "Deal not found" },
} as const

/** Not-found state for a contact, company or deal that does not exist. */
export function RecordNotFound({ kind }: { kind: keyof typeof LISTS }) {
  const list = LISTS[kind].to
  return (
    <>
      <PageHeader title={LISTS[kind].title} />
      <PageBody>
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <RiQuestionLine />
            </EmptyMedia>
            <EmptyTitle>This {kind} does not exist</EmptyTitle>
            <EmptyDescription>It may have been deleted.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <ButtonLink variant="outline" to={list}>
              Back to {list.slice(1)}
            </ButtonLink>
          </EmptyContent>
        </Empty>
      </PageBody>
    </>
  )
}

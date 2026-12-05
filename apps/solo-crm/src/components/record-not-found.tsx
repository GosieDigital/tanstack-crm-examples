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

/** Not-found state for a contact or company that does not exist (or is not yours). */
export function RecordNotFound({ kind }: { kind: "contact" | "company" }) {
  const list = kind === "contact" ? "/contacts" : "/companies"
  return (
    <>
      <PageHeader title={kind === "contact" ? "Contact not found" : "Company not found"} />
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
              Back to {kind === "contact" ? "contacts" : "companies"}
            </ButtonLink>
          </EmptyContent>
        </Empty>
      </PageBody>
    </>
  )
}

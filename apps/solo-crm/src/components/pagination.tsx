import type { LinkProps } from "@tanstack/react-router"
import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react"

import { ButtonLink } from "@/components/button-link"

/**
 * Cursor pagination: the CRM API returns an opaque `nextCursor` and has no
 * "previous" cursor, so the UI offers "Next" and "First page".
 */
export function CursorPagination({
  hasCursor,
  nextCursor,
  firstPage,
  nextPage,
}: {
  hasCursor: boolean
  nextCursor: string | null
  firstPage: LinkProps
  nextPage: LinkProps
}) {
  if (!hasCursor && !nextCursor) return null
  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-end gap-2"
    >
      {hasCursor && (
        <ButtonLink variant="outline" size="sm" {...firstPage}>
          <RiArrowLeftSLine />
          First page
        </ButtonLink>
      )}
      {nextCursor && (
        <ButtonLink variant="outline" size="sm" {...nextPage}>
          Next
          <RiArrowRightSLine />
        </ButtonLink>
      )}
    </nav>
  )
}

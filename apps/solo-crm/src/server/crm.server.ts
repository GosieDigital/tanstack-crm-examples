import { setResponseStatus } from "@tanstack/react-start/server"

import { mapCrmError } from "./crm-errors"

export { CrmActionError } from "./crm-errors"

/**
 * Server-only helpers shared by the CRM server functions.
 */

/**
 * Runs a CRM `auth.api.*` call and turns Better Auth `APIError`s into errors
 * the UI can show (see `mapCrmError`). The CRM's status (404, 400, 409…) is
 * set on the response, so expected client errors are never reported as 500
 * or 200: the serialized error body still reaches the client, which rethrows
 * it. Unknown errors are re-thrown untouched and logged by the server (500).
 */
export async function crmCall<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (caught) {
    const { status, error } = mapCrmError(caught)
    if (status !== undefined) setResponseStatus(status)
    throw error
  }
}

/**
 * For optional lookups (a linked company's name, a deal's contacts): returns
 * `null` when the CRM refuses the call (not found, forbidden…), and sets no
 * response status, because the page itself is fine. Unknown errors are
 * re-thrown (500), as with `crmCall`.
 */
export async function crmLookup<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call()
  } catch (caught) {
    if (mapCrmError(caught).status !== undefined) return null
    throw caught
  }
}

/** Maximum page size accepted by the CRM list endpoints. */
export const CRM_MAX_PAGE_SIZE = 100

/**
 * Counts records by walking a CRM list endpoint page by page (the CRM API has
 * no count endpoint). Stops after `maxRecords`, and reports whether the true
 * count may be higher, so the UI never shows an invented exact number.
 */
export async function countPages<T>(
  fetchPage: (
    cursor: string | undefined
  ) => Promise<{ items: T[]; nextCursor: string | null }>,
  maxRecords = 1000,
  onItem?: (item: T) => void
): Promise<{ count: number; capped: boolean }> {
  let count = 0
  let cursor: string | undefined
  for (;;) {
    const page = await fetchPage(cursor)
    for (const item of page.items) {
      count++
      onItem?.(item)
    }
    if (!page.nextCursor) return { count, capped: false }
    if (count >= maxRecords) return { count, capped: true }
    cursor = page.nextCursor
  }
}

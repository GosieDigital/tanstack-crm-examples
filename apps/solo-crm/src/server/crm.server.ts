import { notFound } from "@tanstack/react-router"
import { isAPIError } from "better-auth/api"

/**
 * Server-only helpers shared by the CRM server functions.
 */

/**
 * Error raised to the client for an expected CRM failure (validation,
 * conflict…). Start sends it to the client, which rethrows it, so the UI can
 * show its message. (`status` is the CRM's HTTP status, kept for callers.)
 */
export class CrmActionError extends Error {
  constructor(
    message: string,
    readonly code: string | undefined,
    readonly status: number
  ) {
    super(message)
    this.name = "CrmActionError"
  }
}

/**
 * Runs a CRM `auth.api.*` call and turns Better Auth `APIError`s into errors
 * the UI can show. A 404 becomes TanStack Router's `notFound()`, so routes
 * render their not-found component.
 * Unknown errors are re-thrown untouched and logged by the server.
 */
export async function crmCall<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (error) {
    if (isAPIError(error)) {
      if (error.statusCode === 404) throw notFound()
      const body = error.body as { code?: string; message?: string } | undefined
      if (body?.code === "INVALID_QUERY") {
        // Never show the raw query error: it describes the CRM's internals.
        throw new CrmActionError(
          "This search can't be run. Try other words.",
          body.code,
          error.statusCode
        )
      }
      throw new CrmActionError(
        body?.message ?? error.message,
        body?.code,
        error.statusCode
      )
    }
    throw error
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

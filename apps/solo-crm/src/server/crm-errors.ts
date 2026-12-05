import { notFound } from "@tanstack/react-router"
import { isAPIError } from "better-auth/api"

/**
 * Error raised to the client for an expected CRM failure (validation,
 * conflict, invalid lifecycle transition…). Start serializes it to the
 * client, which rethrows it, so the UI can show its message.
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

/** Shown instead of the CRM's raw query error, which describes internals. */
export const INVALID_SEARCH_MESSAGE =
  "This search can't be run. Try other words."

/**
 * Maps an error from an `auth.api.crm*` call to what the server function
 * throws, plus the HTTP status of the response:
 * - CRM 404 → TanStack Router `notFound()` (routes render their not-found UI);
 * - other CRM errors (400, 403, 409, 422…) → `CrmActionError` with the CRM's
 *   message and status (`INVALID_QUERY` gets a readable message);
 * - anything else is unexpected: rethrown as is (`status` undefined → 500).
 *
 * Pure (no request context), so it is unit-tested with real CRM errors.
 */
export function mapCrmError(error: unknown): {
  status: number | undefined
  error: unknown
} {
  if (!isAPIError(error)) return { status: undefined, error }
  const status = error.statusCode
  if (status === 404) return { status, error: notFound() }
  const body = error.body as { code?: string; message?: string } | undefined
  const message =
    body?.code === "INVALID_QUERY"
      ? INVALID_SEARCH_MESSAGE
      : (body?.message ?? error.message)
  return { status, error: new CrmActionError(message, body?.code, status) }
}

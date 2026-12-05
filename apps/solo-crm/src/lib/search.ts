/**
 * Prepares a search box value for the CRM query model.
 *
 * The CRM rejects `contains` values with `%`, `_` or `\` (400 INVALID_QUERY),
 * which are common in e-mail addresses such as `first_last@example.com`. The
 * term is split on those characters and the longest remaining part is
 * searched, so `first_last` finds "first.last@…" and "First Last" alike.
 * Returns `undefined` when nothing searchable is left.
 */
export function toSearchTerm(input: string | undefined): string | undefined {
  if (!input) return undefined
  const parts = input
    .split(/[%_\\]+/)
    .map((part) => part.trim())
    .filter(Boolean)
  if (parts.length === 0) return undefined
  return parts.reduce((longest, part) =>
    part.length > longest.length ? part : longest
  )
}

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

/** Most words of a picker search that must each match. */
export const MAX_SEARCH_TOKENS = 4

/**
 * Splits a picker search into words, each sanitized like `toSearchTerm`
 * ("Ada Lovelace" → ["Ada", "Lovelace"]). At most `MAX_SEARCH_TOKENS`, so a
 * query stays within the CRM query model's limit of 20 conditions.
 */
export function toSearchTokens(input: string | undefined): string[] {
  if (!input) return []
  const tokens = input
    .split(/\s+/)
    .map((word) => toSearchTerm(word))
    .filter((word): word is string => word !== undefined)
  return [...new Set(tokens)].slice(0, MAX_SEARCH_TOKENS)
}

/**
 * CRM query filter: every token is contained in at least one of `fields`
 * (AND over tokens, OR over fields). `null` when there is nothing to match.
 */
export function everyTokenInSomeField<TField extends string>(
  tokens: ReadonlyArray<string>,
  fields: ReadonlyArray<TField>
) {
  const perToken = tokens.map((value) => ({
    or: fields.map((field) => ({ field, op: "contains" as const, value })),
  }))
  if (perToken.length === 0) return null
  return perToken.length === 1 ? perToken[0] : { and: perToken }
}

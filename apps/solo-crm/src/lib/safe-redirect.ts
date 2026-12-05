/**
 * Accepts only same-site paths ("/contacts?x=1"), never absolute or
 * protocol-relative URLs, so `?redirect=` cannot send users off-site.
 */
export function safeRedirect(value: unknown, fallback = "/dashboard"): string {
  if (typeof value !== "string") return fallback
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  )
    return fallback
  if (value.startsWith("/sign-in") || value.startsWith("/sign-up"))
    return fallback
  return value
}

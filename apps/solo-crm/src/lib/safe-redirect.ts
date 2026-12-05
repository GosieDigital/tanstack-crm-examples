const BASE = "http://solo-crm.invalid"

/**
 * Accepts only a same-origin path ("/contacts?x=1") for `?redirect=`, so it
 * can neither send users off-site nor make the redirect itself fail.
 *
 * Rejected (→ `fallback`):
 * - anything not starting with a single "/" (absolute URLs, "//evil",
 *   "/\evil");
 * - backslashes, whitespace and control characters anywhere (browsers strip
 *   or rewrite them, e.g. "/\t/evil" becomes "//evil");
 * - values that a URL parser resolves to another origin;
 * - the auth pages themselves (avoids redirect loops).
 */
export function safeRedirect(value: unknown, fallback = "/dashboard"): string {
  if (typeof value !== "string") return fallback
  if (!value.startsWith("/") || value.startsWith("//")) return fallback
  // eslint-disable-next-line no-control-regex -- control characters are exactly what is rejected
  if (/[\u0000- \u007F-\u009F\\]/.test(value)) return fallback
  let url: URL
  try {
    url = new URL(value, BASE)
  } catch {
    return fallback
  }
  if (url.origin !== BASE) return fallback
  if (url.pathname === "/sign-in" || url.pathname === "/sign-up")
    return fallback
  return url.pathname + url.search + url.hash
}

import { createMiddleware } from "@tanstack/react-start"
import { getRequestHeaders } from "@tanstack/react-start/server"
import { redirect } from "@tanstack/react-router"

import { auth } from "@/lib/auth.server"

/**
 * Requires a Better Auth session. Adds the session and the incoming request
 * headers (needed by every `auth.api.crm*` call) to the server function
 * context. Unauthenticated calls are redirected to the sign-in page.
 * (Cross-site calls are already rejected by the CSRF middleware in `start.ts`.)
 */
export const authMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const headers = new Headers(getRequestHeaders())
  const session = await auth.api.getSession({ headers })
  if (!session) {
    throw redirect({ to: "/sign-in" })
  }
  return next({ context: { session, headers } })
})

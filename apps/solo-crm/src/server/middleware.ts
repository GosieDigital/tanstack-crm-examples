import { createMiddleware } from "@tanstack/react-start"
import { getRequestHeaders } from "@tanstack/react-start/server"

import { auth } from "@/lib/auth.server"

/**
 * Requires a Better Auth session. Adds the session and the incoming request
 * headers (needed by every `auth.api.crm*` call) to the server function
 * context. Calls without a session fail with HTTP 401; protected pages never
 * get here signed out, because the `_app` route guard redirects them first.
 * Cross-site calls are rejected earlier by the CSRF middleware in `start.ts`.
 */
export const authMiddleware = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const headers = new Headers(getRequestHeaders())
    const session = await auth.api.getSession({ headers })
    if (!session) {
      // A thrown Response keeps its status (a thrown Error would be sent in
      // the body of a 200 response), so API clients see a real 401.
      throw Response.json(
        { message: "You are signed out. Sign in again to continue." },
        { status: 401 }
      )
    }
    return next({ context: { session, headers } })
  }
)

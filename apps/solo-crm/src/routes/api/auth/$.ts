import { createFileRoute } from "@tanstack/react-router"

import { auth } from "@/lib/auth.server"

/**
 * Better Auth HTTP handler (sign-in, sign-up, sign-out, session…) mounted at
 * `/api/auth/*`. The CRM plugin's HTTP endpoints live under `/api/auth/crm/*`
 * and keep their own session, scope and policy checks.
 */
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => auth.handler(request),
      POST: ({ request }) => auth.handler(request),
    },
  },
})

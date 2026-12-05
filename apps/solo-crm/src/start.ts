import { createCsrfMiddleware, createStart } from "@tanstack/react-start"

/**
 * Rejects cross-site server function calls (Sec-Fetch-Site / Origin /
 * Referer checks). Only applied to server function RPC requests: page loads
 * (typed URLs, links from other sites) must keep working, and during SSR the
 * server functions run in-process with the page request. Better Auth's own
 * `/api/auth/*` endpoints have their own origin checks.
 */
const csrfMiddleware = createCsrfMiddleware({
  filter: ({ handlerType }) => handlerType === "serverFn",
})

export const startInstance = createStart(() => ({
  requestMiddleware: [csrfMiddleware],
}))

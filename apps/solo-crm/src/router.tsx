import { createRouter as createTanStackRouter } from "@tanstack/react-router"

import {
  DefaultError,
  DefaultNotFound,
  DefaultPending,
} from "@/components/route-defaults"
import { routeTree } from "./routeTree.gen"

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    // Used by every route that does not define its own components
    // (a route does not inherit these from its parent route).
    defaultErrorComponent: DefaultError,
    defaultNotFoundComponent: DefaultNotFound,
    defaultPendingComponent: DefaultPending,
  })

  return router
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}

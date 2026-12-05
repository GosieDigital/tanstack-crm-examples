import "@/lib/ui-sdk-css"
import { useEffect } from "react"
import { HeadContent, Scripts, createRootRoute } from "@tanstack/react-router"
import type { ErrorComponentProps } from "@tanstack/react-router"

import appCss from "../styles.css?url"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ErrorState } from "@/components/error-state"
import { DefaultNotFound } from "@/components/route-defaults"

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Solo CRM" },
      {
        name: "description",
        content:
          "A personal CRM built with TanStack Start, Redact and Better Auth.",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico" },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: DefaultNotFound,
  errorComponent: RootError,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <TooltipProvider>{children}</TooltipProvider>
        <HydrationMarker />
        <Toaster position="bottom-right" />
        <Scripts />
      </body>
    </html>
  )
}

/**
 * Sets `<html data-app-ready>` once the client has hydrated (an app-owned
 * marker: Redact exposes no React fiber internals). The end-to-end tests
 * wait for it before interacting after a full page load.
 */
function HydrationMarker() {
  useEffect(() => {
    document.documentElement.dataset.appReady = "true"
  }, [])
  return null
}

function RootError({ error, reset }: ErrorComponentProps) {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <ErrorState error={error} onRetry={reset} />
    </main>
  )
}

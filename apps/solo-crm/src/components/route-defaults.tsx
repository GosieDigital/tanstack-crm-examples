import type { ErrorComponentProps } from "@tanstack/react-router"

import { ButtonLink } from "@/components/button-link"
import { ErrorState } from "@/components/error-state"
import { Spinner } from "@/components/ui/spinner"

/** Router-wide fallback for loader/render errors. */
export function DefaultError({ error, reset }: ErrorComponentProps) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <ErrorState error={error} onRetry={reset} />
    </main>
  )
}

/** Router-wide fallback for unknown URLs and `notFound()`. */
export function DefaultNotFound() {
  return (
    <main className="flex min-h-[60svh] flex-1 items-center justify-center p-6">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <h1 className="text-lg font-semibold">Page not found</h1>
        <p className="text-sm text-muted-foreground">
          The page you are looking for does not exist.
        </p>
        <ButtonLink to="/">Go home</ButtonLink>
      </div>
    </main>
  )
}

/** Router-wide loading state (shown after the router's pending delay). */
export function DefaultPending() {
  return (
    <div className="flex flex-1 items-center justify-center p-6 text-muted-foreground">
      <Spinner className="size-5" />
    </div>
  )
}

import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"

/**
 * Top bar of every app page: sidebar toggle, title (and optional
 * description) and page actions on the right.
 */
export function PageHeader({
  title,
  description,
  actions,
  backLink,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  backLink?: React.ReactNode
}) {
  return (
    <header className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur md:px-6">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="h-5" />
      <div className="flex min-w-0 flex-1 flex-col">
        {backLink}
        <h1 className="truncate text-base font-semibold">{title}</h1>
        {description && (
          <p className="truncate text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  )
}

/** Main content area below the page header. */
export function PageBody({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">{children}</div>
}

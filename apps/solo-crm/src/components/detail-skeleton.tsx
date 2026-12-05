import { PageBody, PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"

/** Loading state of the contact and company detail pages. */
export function DetailSkeleton() {
  return (
    <>
      <PageHeader title={<Skeleton className="h-5 w-40" />} />
      <PageBody>
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-80 rounded-xl" />
          <Skeleton className="h-80 rounded-xl lg:col-span-2" />
        </div>
      </PageBody>
    </>
  )
}

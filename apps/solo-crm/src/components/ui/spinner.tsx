import { cn } from "cn"
import { RiLoaderLine } from "@remixicon/react"

// Props are the icon's own props: the generated `React.ComponentProps<"svg">`
// does not type-check against @remixicon/react (`children?: undefined`).
function Spinner({
  className,
  ...props
}: React.ComponentProps<typeof RiLoaderLine>) {
  return (
    <RiLoaderLine
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  )
}

export { Spinner }

import { forwardRef } from "react"
import { createLink } from "@tanstack/react-router"
import type { VariantProps } from "class-variance-authority"
import { cn } from "cn"

import { buttonVariants } from "@/components/ui/button"

type AnchorProps = React.AnchorHTMLAttributes<HTMLAnchorElement> &
  VariantProps<typeof buttonVariants>

const ButtonAnchor = forwardRef<HTMLAnchorElement, AnchorProps>(
  function ButtonAnchorImpl(
    { className, variant = "default", size = "default", ...props },
    ref
  ) {
    return (
      <a
        ref={ref}
        data-slot="button"
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    )
  }
)

/**
 * A router link styled as a button. Navigation keeps real link semantics
 * (`<a href>`: middle-click, "open in new tab", announced as a link) instead
 * of a Base UI `<Button render={<Link />}>`, which gives it `role="button"`.
 * Typed like `<Link>`: `to`, `params` and `search` are checked.
 */
export const ButtonLink = createLink(ButtonAnchor)

"use client"

import * as React from "react"
import {
  Combobox,
  ComboboxClear as ComboboxClearPrimitive,
  ComboboxContent as ComboboxContentPrimitive,
  ComboboxEmpty as ComboboxEmptyPrimitive,
  ComboboxInput as ComboboxInputPrimitive,
  ComboboxItem as ComboboxItemPrimitive,
  ComboboxItemIndicator,
  ComboboxList as ComboboxListPrimitive,
  ComboboxStatus as ComboboxStatusPrimitive,
  ComboboxTrigger as ComboboxTriggerPrimitive,
} from "@ui-sdk/react/combobox"
import { RiArrowDownSLine, RiCheckLine, RiCloseLine } from "@remixicon/react"
import { cn } from "cn"

import { claimEscape } from "@/components/ui/escape-claim"

// shadcn-style wrapper over the UI SDK combobox (ADR-0006). UI SDK owns the
// behavior; the classes below match Input and Select so it looks the same.
// UI SDK already sets `data-slot` on every part (`combobox-input`, …).

/** Lays out the input with its clear and trigger buttons. */
function ComboboxControl({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="combobox-control"
      className={cn("relative flex w-full items-center", className)}
      {...props}
    />
  )
}

/** While the list is open, Escape belongs to it, not to a surrounding dialog. */
function claimEscapeWhileOpen(input: HTMLInputElement | null) {
  if (!input) return
  const onKeyDown = (event: KeyboardEvent) => {
    if (
      event.key === "Escape" &&
      input.getAttribute("aria-expanded") === "true"
    )
      claimEscape(event)
  }
  input.addEventListener("keydown", onKeyDown)
  return () => input.removeEventListener("keydown", onKeyDown)
}

function ComboboxInput({
  className,
  size = "default",
  ...props
}: Omit<React.ComponentProps<typeof ComboboxInputPrimitive>, "size" | "ref"> & {
  size?: "sm" | "default"
}) {
  return (
    <ComboboxInputPrimitive
      ref={claimEscapeWhileOpen}
      data-size={size}
      className={cn(
        "w-full min-w-0 rounded-2xl border border-transparent bg-input/50 py-1 pr-14 pl-3 text-base transition-[color,box-shadow] duration-200 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[size=default]:h-8 data-[size=sm]:h-7 md:text-sm dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

const iconButton =
  "flex size-6 items-center justify-center rounded-xl text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0"

function ComboboxClear({
  className,
  children,
  ...props
}: React.ComponentProps<typeof ComboboxClearPrimitive>) {
  return (
    <ComboboxClearPrimitive
      className={cn(iconButton, "absolute right-7", className)}
      {...props}
    >
      {children ?? <RiCloseLine aria-hidden="true" />}
    </ComboboxClearPrimitive>
  )
}

function ComboboxTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof ComboboxTriggerPrimitive>) {
  return (
    <ComboboxTriggerPrimitive
      className={cn(iconButton, "absolute right-1", className)}
      {...props}
    >
      {children ?? <RiArrowDownSLine aria-hidden="true" />}
    </ComboboxTriggerPrimitive>
  )
}

function ComboboxContent({
  className,
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof ComboboxContentPrimitive>) {
  return (
    <ComboboxContentPrimitive
      sideOffset={sideOffset}
      className={cn(
        "z-50 flex max-h-(--available-height) w-(--anchor-width) min-w-36 flex-col overflow-hidden rounded-2xl bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/5 duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 dark:ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95",
        className
      )}
      {...props}
    />
  )
}

function ComboboxList({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxListPrimitive>) {
  return (
    <ComboboxListPrimitive
      className={cn(
        "max-h-72 scroll-my-1 overflow-y-auto empty:hidden",
        className
      )}
      {...props}
    />
  )
}

function ComboboxItem({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxItemPrimitive>, "children"> & {
  children?: React.ReactNode
}) {
  return (
    <ComboboxItemPrimitive
      className={cn(
        "relative flex min-h-7 w-full cursor-default items-center gap-2 rounded-xl py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <span className="flex-1 truncate">{children}</span>
      <ComboboxItemIndicator className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
        <RiCheckLine aria-hidden="true" />
      </ComboboxItemIndicator>
    </ComboboxItemPrimitive>
  )
}

const messageClass = "px-2 py-1.5 text-sm text-muted-foreground empty:hidden"

function ComboboxStatus({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxStatusPrimitive>) {
  return (
    <ComboboxStatusPrimitive
      className={cn(messageClass, className)}
      {...props}
    />
  )
}

function ComboboxEmpty({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxEmptyPrimitive>) {
  return (
    <ComboboxEmptyPrimitive
      className={cn(messageClass, className)}
      {...props}
    />
  )
}

export {
  Combobox,
  ComboboxClear,
  ComboboxContent,
  ComboboxControl,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxStatus,
  ComboboxTrigger,
}

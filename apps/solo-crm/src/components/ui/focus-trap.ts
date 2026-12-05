import type * as React from "react"

// Base UI's modal layers trap Tab with focus guards, which move focus back
// into the layer one animation frame later (`enqueueFocus` uses
// requestAnimationFrame). A Tab within that frame, from fast typing, key
// repeat or automation, starts from the guard and leaves the layer for the
// page behind it. That page is only `aria-hidden`, not `inert`.
// This handler wraps Tab and Shift+Tab synchronously at the first and last
// tabbable element, so focus never reaches a guard from the keyboard.

const TABBABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]",
  "[contenteditable=true]",
]
  .map((selector) => `${selector}:not([tabindex="-1"])`)
  .join(",")

function tabbables(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (el) =>
      !el.hasAttribute("data-base-ui-focus-guard") &&
      !el.closest("[inert]") &&
      el.getClientRects().length > 0
  )
}

/** `onKeyDown` for a modal layer's popup: keeps Tab inside it. */
export function trapTab(event: React.KeyboardEvent<HTMLElement>) {
  if (event.key !== "Tab" || event.defaultPrevented || event.altKey) return
  const items = tabbables(event.currentTarget)
  if (items.length === 0) return
  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement
  if (event.shiftKey && active === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first.focus()
  }
}

/**
 * Composes a caller's `onKeyDown` with `trapTab`: the caller's handler runs
 * first, and the trap runs unless it called `preventDefault()`. Spread props
 * before this, so a caller's handler never replaces the trap.
 */
export function withTabTrap<TEvent extends React.KeyboardEvent<HTMLElement>>(
  onKeyDown?: (event: TEvent) => void
): (event: TEvent) => void {
  return (event) => {
    onKeyDown?.(event)
    trapTab(event)
  }
}

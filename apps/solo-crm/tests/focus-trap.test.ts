import type * as React from "react"
import { afterEach, describe, expect, test, vi } from "vitest"

import { trapTab, withTabTrap } from "@/components/ui/focus-trap"

// O2: a caller's `onKeyDown` on a Dialog, Sheet or AlertDialog popup must not
// replace the synchronous Tab trap. These tests use minimal stand-ins for
// the DOM, because the unit tests run in Node.

function fakeElement() {
  return {
    focus: vi.fn(),
    hasAttribute: () => false,
    closest: () => null,
    getClientRects: () => [{}],
  }
}

function tabEvent(shiftKey = false) {
  const first = fakeElement()
  const last = fakeElement()
  let defaultPrevented = false
  const event = {
    key: "Tab",
    shiftKey,
    altKey: false,
    get defaultPrevented() {
      return defaultPrevented
    },
    preventDefault: vi.fn(() => {
      defaultPrevented = true
    }),
    currentTarget: { querySelectorAll: () => [first, last] },
  }
  return {
    event: event as unknown as React.KeyboardEvent<HTMLElement>,
    first,
    last,
  }
}

function focusOn(element: unknown) {
  vi.stubGlobal("document", { activeElement: element })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("trapTab", () => {
  test("Tab on the last element wraps to the first", () => {
    const { event, first, last } = tabEvent()
    focusOn(last)
    trapTab(event)
    expect(event.preventDefault).toHaveBeenCalled()
    expect(first.focus).toHaveBeenCalled()
  })

  test("Shift+Tab on the first element wraps to the last", () => {
    const { event, first, last } = tabEvent(true)
    focusOn(first)
    trapTab(event)
    expect(last.focus).toHaveBeenCalled()
  })
})

describe("withTabTrap", () => {
  test("runs the caller's handler, then the trap", () => {
    const { event, first, last } = tabEvent()
    focusOn(last)
    const calls: string[] = []
    const onKeyDown = vi.fn(() => calls.push("caller"))
    first.focus.mockImplementation(() => calls.push("trap"))
    withTabTrap(onKeyDown)(event)
    expect(calls).toEqual(["caller", "trap"])
  })

  test("still traps Tab without a caller's handler", () => {
    const { event, first, last } = tabEvent()
    focusOn(last)
    withTabTrap()(event)
    expect(first.focus).toHaveBeenCalled()
  })

  test("leaves Tab to a caller's handler that prevents the default", () => {
    const { event, first, last } = tabEvent()
    focusOn(last)
    withTabTrap((e) => e.preventDefault())(event)
    expect(first.focus).not.toHaveBeenCalled()
  })
})

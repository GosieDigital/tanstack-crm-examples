// Base UI layers (Dialog, Sheet, AlertDialog) and UI SDK popups each keep
// their own dismiss stack, and both listen on the document. A UI SDK list
// open inside a Base UI dialog would therefore close together with the dialog
// on one Escape or one outside press, and the form would be lost.
//
// While a UI SDK popup is open, this module claims every Escape and every
// pointer press. It listens on the window in the capture phase, so it sees
// each event before either library does. The Base UI wrappers then ignore a
// claimed dismissal (`guardNestedPopups`) and let the event through, so the
// UI SDK popup closes. The next Escape or press closes the layer.

const claimed = new WeakSet<Event>()

/** UI SDK content in the top layer while open (`popover` + `data-open`). */
const OPEN_UI_SDK_POPUP = "[data-slot][popover][data-open]"

function popupOpen() {
  return document.querySelector(OPEN_UI_SDK_POPUP) !== null
}

if (typeof window !== "undefined") {
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && popupOpen()) claimed.add(event)
    },
    true
  )
  // A press is one sequence of events. Base UI may judge "outside" on any of
  // them, so the whole sequence is claimed when it starts with a popup open.
  let pressClaimed = false
  window.addEventListener(
    "pointerdown",
    (event) => {
      pressClaimed = popupOpen()
      if (pressClaimed) claimed.add(event)
    },
    true
  )
  for (const type of ["mousedown", "pointerup", "mouseup", "touchstart"]) {
    window.addEventListener(
      type,
      (event) => {
        if (pressClaimed) claimed.add(event)
      },
      true
    )
  }
  window.addEventListener(
    "click",
    (event) => {
      if (!pressClaimed) return
      claimed.add(event)
      setTimeout(() => (pressClaimed = false))
    },
    true
  )
}

interface LayerChangeDetails {
  reason: string
  event: Event | undefined
  cancel: () => void
  allowPropagation: () => void
}

/**
 * Wraps a Base UI layer's `onOpenChange`: an Escape or outside press that an
 * open UI SDK popup claimed does not close the layer.
 */
export function guardNestedPopups<D extends LayerChangeDetails>(
  onOpenChange?: (open: boolean, details: D) => void
) {
  return (open: boolean, details: D) => {
    if (
      !open &&
      (details.reason === "escape-key" || details.reason === "outside-press") &&
      details.event !== undefined &&
      claimed.has(details.event)
    ) {
      details.cancel()
      // Base UI stops propagation even when cancelled; UI SDK needs the event.
      details.allowPropagation()
      return
    }
    onOpenChange?.(open, details)
  }
}

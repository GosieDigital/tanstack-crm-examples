// Base UI layers (dialog, sheet) and UI SDK popups both close on an Escape
// that reaches the document, so one Escape inside a dialog would close an
// open combobox list and the dialog together. The combobox input claims the
// Escape while its list is open (it sees the key first); the dialog then
// ignores that one event, and the next Escape closes the dialog.

const claimed = new WeakSet<Event>()

/** Marks this Escape as handled by an open popup inside the layer. */
export function claimEscape(event: Event) {
  claimed.add(event)
}

/** Whether an open popup inside the layer already handles this Escape. */
export function isEscapeClaimed(event: Event | undefined) {
  return event !== undefined && claimed.has(event)
}

import type { z } from "zod"

/** Field → first error message, from a failed zod parse. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form")
    out[key] ??= issue.message
  }
  return out
}

/** All string fields of a form as a plain object. */
export function formValues(form: HTMLFormElement): Record<string, string> {
  const out: Record<string, string> = {}
  new FormData(form).forEach((value, key) => {
    if (typeof value === "string") out[key] = value
  })
  return out
}

/** Message of an error thrown by a server function. */
export function errorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (error instanceof Error && error.message) return error.message
  return fallback
}

/**
 * After a failed submit, moves keyboard and screen-reader focus to the first
 * invalid field (`aria-invalid="true"`) of `form`, or, when the failure is
 * not about a field (a server error), to the form's error alert
 * (`data-form-error`, focusable with `tabIndex={-1}`).
 *
 * Runs on the next frame, once React has rendered the error state.
 */
export function focusFirstInvalid(form: HTMLFormElement | null) {
  requestAnimationFrame(() => {
    if (!form?.isConnected) return
    const target =
      form.querySelector<HTMLElement>(
        '[aria-invalid="true"]:not([type="hidden"]):not([aria-hidden="true"])'
      ) ?? form.querySelector<HTMLElement>("[data-form-error]")
    target?.focus()
  })
}

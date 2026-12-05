import { crmContactDisplayName } from "@gosiedigital/better-auth-crm/client"

/** Display name of a contact: "First Last", else the email, else "Unnamed contact". */
export function contactName(contact: {
  firstName?: string | null
  lastName?: string | null
  email?: string | null
}): string {
  return crmContactDisplayName(contact) ?? "Unnamed contact"
}

// Fixed locale and time zone: SSR (server) and hydration (browser) must
// produce identical text, so formatting never depends on the machine.
const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
})
const dateTimeFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
})

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—"
  return dateFormat.format(new Date(value))
}

/** Date and time, in UTC (labelled), so server and browser render the same. */
export function formatDateTime(
  value: Date | string | null | undefined
): string {
  if (!value) return "—"
  return `${dateTimeFormat.format(new Date(value))} UTC`
}

export function formatCount(value: { count: number; capped: boolean }): string {
  return `${value.count.toLocaleString("en-US")}${value.capped ? "+" : ""}`
}

/** `datetime-local` input value (UTC) for a date. */
export function toDateTimeInput(value: Date): string {
  return value.toISOString().slice(0, 16)
}

/** A deal amount stored in minor units (cents), e.g. 120050 USD → "$1,200.50". */
export function formatMoney(
  amount: number | null | undefined,
  currency: string | null | undefined
): string {
  if (amount === null || amount === undefined) return "—"
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency ?? "USD",
  }).format(amount / 100)
}

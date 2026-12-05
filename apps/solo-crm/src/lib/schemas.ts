import { z } from "zod"

import { CONTACT_STAGES, DEAL_STAGES } from "./crm-config"
import type { ContactStage, DealStage } from "./crm-config"

/**
 * Input schemas shared by forms (client) and server functions (server).
 * The server always validates again: client validation is only for UX.
 *
 * Create inputs drop empty optional fields; update inputs turn them into
 * `null`, which the CRM API treats as "clear this field".
 */

const text = (max: number) =>
  z.string().trim().max(max, `At most ${max} characters`)
const optionalText = (max: number) =>
  text(max)
    .optional()
    .transform((v) => (v ? v : undefined))
const clearableText = (max: number) =>
  text(max)
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "" ? null : v))

const id = z.string().trim().min(1).max(200)
const optionalId = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((v) => (v ? v : undefined))
const clearableId = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((v) => (v === undefined ? undefined : v === "" ? null : v))

const emailText = z
  .string()
  .trim()
  .max(254)
  .refine(
    (v) => v === "" || z.email().safeParse(v).success,
    "Enter a valid email address"
  )

const stageIds = CONTACT_STAGES.map((s) => s.id) as [
  ContactStage,
  ...ContactStage[],
]
export const contactStageSchema = z.enum(stageIds)

// ─── Contacts ────────────────────────────────────────────────────────────────

const contactFields = {
  firstName: text(100).optional(),
  lastName: text(100).optional(),
  email: emailText.optional(),
  phone: text(50).optional(),
  jobTitle: text(150).optional(),
  description: text(2000).optional(),
  companyId: z.string().trim().max(200).optional(),
  lifecycleStage: contactStageSchema.optional(),
}

const hasIdentity = (v: {
  firstName?: string
  lastName?: string
  email?: string
}) => Boolean(v.firstName?.trim() || v.lastName?.trim() || v.email?.trim())
const identityMessage = {
  message: "Enter at least a first name, last name or email",
  path: ["firstName"],
}

/** The contact form's values (all strings, as typed by the user). */
export const contactFormSchema = z
  .object(contactFields)
  .refine(hasIdentity, identityMessage)
export type ContactFormValues = z.input<typeof contactFormSchema>

export const createContactSchema = z
  .object({
    firstName: optionalText(100),
    lastName: optionalText(100),
    email: emailText.optional().transform((v) => (v ? v : undefined)),
    phone: optionalText(50),
    jobTitle: optionalText(150),
    description: optionalText(2000),
    companyId: optionalId,
    lifecycleStage: contactStageSchema.optional(),
  })
  .refine(hasIdentity, identityMessage)

export const updateContactSchema = z
  .object({
    contactId: id,
    firstName: clearableText(100),
    lastName: clearableText(100),
    email: emailText
      .optional()
      .transform((v) => (v === undefined ? undefined : v === "" ? null : v)),
    phone: clearableText(50),
    jobTitle: clearableText(150),
    description: clearableText(2000),
    companyId: clearableId,
    lifecycleStage: contactStageSchema.optional(),
  })
  .refine((v) => Boolean(v.firstName || v.lastName || v.email), identityMessage)

export const listContactsSchema = z.object({
  q: z.string().trim().max(100).optional(),
  stage: contactStageSchema.optional(),
  companyId: optionalId,
  cursor: z.string().max(500).optional(),
})

// ─── Companies ───────────────────────────────────────────────────────────────

const websiteText = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => v === "" || /^https?:\/\/[^\s]+$/i.test(v),
    "Enter a full URL starting with http:// or https://"
  )
const domainText = z
  .string()
  .trim()
  .max(253)
  .refine(
    (v) => v === "" || /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v),
    "Enter a domain such as example.com"
  )

export const companyFormSchema = z.object({
  name: text(200).min(1, "Name is required"),
  domain: domainText.optional(),
  website: websiteText.optional(),
  industry: text(100).optional(),
  phone: text(50).optional(),
  description: text(2000).optional(),
})
export type CompanyFormValues = z.input<typeof companyFormSchema>

export const createCompanySchema = z.object({
  name: text(200).min(1, "Name is required"),
  domain: domainText.optional().transform((v) => (v ? v : undefined)),
  website: websiteText.optional().transform((v) => (v ? v : undefined)),
  industry: optionalText(100),
  phone: optionalText(50),
  description: optionalText(2000),
})

export const updateCompanySchema = z.object({
  companyId: id,
  name: text(200).min(1, "Name is required").optional(),
  domain: domainText
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "" ? null : v)),
  website: websiteText
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "" ? null : v)),
  industry: clearableText(100),
  phone: clearableText(50),
  description: clearableText(2000),
})

export const listCompaniesSchema = z.object({
  q: z.string().trim().max(100).optional(),
  cursor: z.string().max(500).optional(),
})

// ─── Activities ──────────────────────────────────────────────────────────────

export const ACTIVITY_TYPES = [
  { id: "call", label: "Call" },
  { id: "meeting", label: "Meeting" },
  { id: "email", label: "Email" },
  { id: "task", label: "Task" },
] as const
export type ActivityType = (typeof ACTIVITY_TYPES)[number]["id"]
export const activityTypeSchema = z.enum(["call", "meeting", "email", "task"])

export const TASK_STATUSES = [
  { id: "open", label: "Open" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
] as const
export const taskStatusSchema = z.enum(["open", "completed", "cancelled"])

/**
 * Dates the CRM stores portably (it rejects anything outside this range,
 * which every supported database can represent). Not exported by the
 * package, so mirrored here for friendlier form errors; the server still
 * enforces the real limit.
 */
export const CRM_DATE_RANGE = {
  min: new Date("1970-01-02T00:00:00.000Z"),
  max: new Date("2038-01-18T00:00:00.000Z"),
}

/** A `<input type="datetime-local">` value or an ISO string; empty = not set. */
const dateTimeText = z
  .string()
  .trim()
  .max(40)
  .refine(
    (v) => v === "" || !Number.isNaN(parseDateTime(v).getTime()),
    "Enter a valid date"
  )
  .refine((v) => {
    if (v === "") return true
    const t = parseDateTime(v).getTime()
    return (
      t >= CRM_DATE_RANGE.min.getTime() && t <= CRM_DATE_RANGE.max.getTime()
    )
  }, "Pick a date between 1970 and January 2038")

export const activityFormSchema = z.object({
  type: activityTypeSchema,
  title: text(200).min(1, "Title is required"),
  description: text(2000).optional(),
  occurredAt: dateTimeText.optional(),
  dueAt: dateTimeText.optional(),
  contactId: z.string().trim().max(200).optional(),
  companyId: z.string().trim().max(200).optional(),
})
export type ActivityFormValues = z.input<typeof activityFormSchema>

/**
 * Parses a date-time. A bare `datetime-local` value ("2026-01-31T09:30") has
 * no zone: the app treats it as UTC (and labels it so), so the server and the
 * browser always agree on the instant.
 */
export function parseDateTime(value: string): Date {
  return new Date(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value) ? `${value}Z` : value
  )
}
const toDate = (v: string | undefined) => (v ? parseDateTime(v) : undefined)

export const createActivitySchema = z.object({
  type: activityTypeSchema,
  title: text(200).min(1, "Title is required"),
  description: optionalText(2000),
  occurredAt: dateTimeText.optional().transform(toDate),
  dueAt: dateTimeText.optional().transform(toDate),
  contactId: optionalId,
  companyId: optionalId,
})

export const setTaskStatusSchema = z.object({
  activityId: id,
  status: taskStatusSchema,
})

export const deleteActivitySchema = z.object({ activityId: id })

export const listActivitiesSchema = z.object({
  type: activityTypeSchema.optional(),
  status: taskStatusSchema.optional(),
  contactId: optionalId,
  companyId: optionalId,
  cursor: z.string().max(500).optional(),
})

// ─── Records shared by notes, tags and the timeline ─────────────────────────

export const RECORD_TYPES = ["contact", "company", "deal"] as const
export type RecordType = (typeof RECORD_TYPES)[number]

/** A contact, company or deal, e.g. the subject of a note or a tag. */
export const recordRefSchema = z.object({
  entityType: z.enum(RECORD_TYPES),
  entityId: id,
})
export type RecordRef = z.infer<typeof recordRefSchema>

/** `{ contactId }`, `{ companyId }` or `{ dealId }` for the CRM APIs. */
export function recordSubject(ref: RecordRef) {
  switch (ref.entityType) {
    case "contact":
      return { contactId: ref.entityId }
    case "company":
      return { companyId: ref.entityId }
    case "deal":
      return { dealId: ref.entityId }
  }
}

// ─── Notes ───────────────────────────────────────────────────────────────────

/** Mirrors the CRM's `NOTE_MAX_LENGTH`. */
export const NOTE_MAX_LENGTH = 10_000

export const noteFormSchema = z.object({
  content: text(NOTE_MAX_LENGTH).min(1, "Write something first"),
})

export const createNoteSchema = recordRefSchema.extend(noteFormSchema.shape)
export const listNotesSchema = recordRefSchema
export const deleteNoteSchema = z.object({ noteId: id })

// ─── Timeline ────────────────────────────────────────────────────────────────

export const listTimelineSchema = recordRefSchema.extend({
  cursor: z.string().max(500).optional(),
})

// ─── Tags ────────────────────────────────────────────────────────────────────

/** Mirrors the CRM's tag name rules closely enough for form feedback. */
export const tagNameSchema = text(50).min(1, "Enter a tag name")

/** Adds an existing tag (`tagId`) or a new one (`name`) to a record. */
export const assignTagSchema = recordRefSchema
  .extend({ tagId: id.optional(), name: tagNameSchema.optional() })
  .refine((v) => Boolean(v.tagId) !== Boolean(v.name), {
    message: "Pick a tag or enter a new name",
    path: ["name"],
  })

export const unassignTagSchema = recordRefSchema.extend({ tagId: id })

// ─── Deals ───────────────────────────────────────────────────────────────────

export const DEAL_CURRENCIES = ["USD", "EUR", "GBP", "CHF"] as const
export const dealCurrencySchema = z.enum(DEAL_CURRENCIES)

/** The CRM's `CRM_DEAL_AMOUNT_MAX`, in minor units (cents). */
export const DEAL_AMOUNT_MAX_MINOR = 2_147_483_647

const dealStageIds = DEAL_STAGES.map((s) => s.id) as [DealStage, ...DealStage[]]
export const dealStageSchema = z.enum(dealStageIds)
export const dealStatusSchema = z.enum(["open", "won", "lost"])

/** An amount typed in major units ("1200" or "1200.50"); empty = not set. */
const amountText = z
  .string()
  .trim()
  .max(20)
  .refine(
    (v) => v === "" || /^\d+(\.\d{1,2})?$/.test(v),
    "Enter an amount such as 1200 or 1200.50"
  )
  .refine(
    (v) => v === "" || toMinorUnits(v) <= DEAL_AMOUNT_MAX_MINOR,
    "That amount is too large"
  )

/** "1200.5" → 120050. Exact: no floating-point arithmetic. */
export function toMinorUnits(value: string): number {
  const [whole = "0", fraction = ""] = value.split(".")
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"))
}

/** 120050 → "1200.50", the form value of a stored amount. */
export function fromMinorUnits(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return ""
  const whole = Math.floor(amount / 100)
  const cents = String(amount % 100).padStart(2, "0")
  return cents === "00" ? String(whole) : `${whole}.${cents}`
}

/** A `<input type="date">` value ("2026-03-31"); empty = not set. */
const dateText = z
  .string()
  .trim()
  .max(10)
  .refine(
    (v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v),
    "Enter a valid date"
  )
  .refine((v) => {
    if (v === "") return true
    const t = new Date(`${v}T00:00:00.000Z`).getTime()
    return (
      !Number.isNaN(t) &&
      t >= CRM_DATE_RANGE.min.getTime() &&
      t <= CRM_DATE_RANGE.max.getTime()
    )
  }, "Pick a date between 1970 and January 2038")
const toDay = (v: string) => new Date(`${v}T00:00:00.000Z`)

export const dealFormSchema = z.object({
  name: text(200).min(1, "Name is required"),
  amount: amountText.optional(),
  currency: dealCurrencySchema,
  expectedCloseDate: dateText.optional(),
  companyId: z.string().trim().max(200).optional(),
  description: text(2000).optional(),
  stage: dealStageSchema.optional(),
})
export type DealFormValues = z.input<typeof dealFormSchema>

export const createDealSchema = z.object({
  name: text(200).min(1, "Name is required"),
  amount: amountText
    .optional()
    .transform((v) => (v ? toMinorUnits(v) : undefined)),
  currency: dealCurrencySchema,
  expectedCloseDate: dateText
    .optional()
    .transform((v) => (v ? toDay(v) : undefined)),
  companyId: optionalId,
  description: optionalText(2000),
  stage: dealStageSchema.optional(),
  /** Contact to link right away (when created from a contact's page). */
  contactId: optionalId,
})

export const updateDealSchema = z.object({
  dealId: id,
  name: text(200).min(1, "Name is required").optional(),
  amount: amountText
    .optional()
    .transform((v) =>
      v === undefined ? undefined : v === "" ? null : toMinorUnits(v)
    ),
  currency: dealCurrencySchema.optional(),
  expectedCloseDate: dateText
    .optional()
    .transform((v) =>
      v === undefined ? undefined : v === "" ? null : toDay(v)
    ),
  companyId: clearableId,
  description: clearableText(2000),
})

export const moveDealStageSchema = z.object({
  dealId: id,
  stage: dealStageSchema,
})
export const dealIdSchema = z.object({ dealId: id })
export const dealContactSchema = z.object({ dealId: id, contactId: id })

export const listDealsSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: dealStatusSchema.optional(),
})

/** Validator of server functions that take no input: any payload is rejected. */
export const noInputSchema = z.undefined()

/** Search text of a record picker (company or contact combobox). */
export const recordSearchSchema = z.object({
  q: z.string().trim().max(100).optional(),
})

/** Ids whose company names a page needs (one page of rows at most). */
export const companyNamesSchema = z.object({
  companyIds: z.array(id).max(100),
})

export const contactIdSchema = z.object({ contactId: id })
export const companyIdSchema = z.object({ companyId: id })

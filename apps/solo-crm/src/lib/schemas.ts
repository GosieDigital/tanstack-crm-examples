import { z } from "zod"

import { CONTACT_STAGES } from "./crm-config"
import type { ContactStage } from "./crm-config"

/**
 * Input schemas shared by forms (client) and server functions (server).
 * The server always validates again: client validation is only for UX.
 *
 * Create inputs drop empty optional fields; update inputs turn them into
 * `null`, which the CRM API treats as "clear this field".
 */

const text = (max: number) => z.string().trim().max(max, `At most ${max} characters`)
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
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address")

const stageIds = CONTACT_STAGES.map((s) => s.id) as [ContactStage, ...ContactStage[]]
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

const hasIdentity = (v: { firstName?: string; lastName?: string; email?: string }) =>
  Boolean(v.firstName?.trim() || v.lastName?.trim() || v.email?.trim())
const identityMessage = {
  message: "Enter at least a first name, last name or email",
  path: ["firstName"],
}

/** The contact form's values (all strings, as typed by the user). */
export const contactFormSchema = z.object(contactFields).refine(hasIdentity, identityMessage)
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
    email: emailText.optional().transform((v) => (v === undefined ? undefined : v === "" ? null : v)),
    phone: clearableText(50),
    jobTitle: clearableText(150),
    description: clearableText(2000),
    companyId: clearableId,
    lifecycleStage: contactStageSchema.optional(),
  })
  .refine(
    (v) => Boolean(v.firstName || v.lastName || v.email),
    identityMessage,
  )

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
    "Enter a full URL starting with http:// or https://",
  )
const domainText = z
  .string()
  .trim()
  .max(253)
  .refine(
    (v) => v === "" || /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v),
    "Enter a domain such as example.com",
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
  domain: domainText.optional().transform((v) => (v === undefined ? undefined : v === "" ? null : v)),
  website: websiteText.optional().transform((v) => (v === undefined ? undefined : v === "" ? null : v)),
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
  .refine((v) => v === "" || !Number.isNaN(parseDateTime(v).getTime()), "Enter a valid date")
  .refine((v) => {
    if (v === "") return true
    const t = parseDateTime(v).getTime()
    return t >= CRM_DATE_RANGE.min.getTime() && t <= CRM_DATE_RANGE.max.getTime()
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
  return new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value) ? `${value}Z` : value)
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

// ─── Notes ───────────────────────────────────────────────────────────────────

/** Mirrors the CRM's `NOTE_MAX_LENGTH`. */
export const NOTE_MAX_LENGTH = 10_000

const noteSubject = z.union([
  z.object({ contactId: id, companyId: z.undefined().optional() }),
  z.object({ companyId: id, contactId: z.undefined().optional() }),
])

export const noteFormSchema = z.object({
  content: text(NOTE_MAX_LENGTH).min(1, "Write something first"),
})

export const createNoteSchema = z
  .object({ content: text(NOTE_MAX_LENGTH).min(1, "Write something first") })
  .and(noteSubject)

export const listNotesSchema = noteSubject
export const deleteNoteSchema = z.object({ noteId: id })

export const contactIdSchema = z.object({ contactId: id })
export const companyIdSchema = z.object({ companyId: id })

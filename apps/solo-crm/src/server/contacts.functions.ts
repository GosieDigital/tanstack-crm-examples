import { createServerFn } from "@tanstack/react-start"
import type { CrmQueryFilter } from "@gosiedigital/better-auth-crm"

import { auth } from "@/lib/auth.server"
import { contactName } from "@/lib/format"
import {
  contactIdSchema,
  createContactSchema,
  listContactsSchema,
  noInputSchema,
  updateContactSchema,
} from "@/lib/schemas"
import { toSearchTerm } from "@/lib/search"
import { crmCall } from "./crm.server"
import { authMiddleware } from "./middleware"

const PAGE_SIZE = 25

/** Text fields searched by the contact search box. */
const SEARCH_FIELDS = [
  "firstName",
  "lastName",
  "email",
  "jobTitle",
  "phone",
] as const

/**
 * Lists contacts, newest first. Without a search term this uses the CRM's
 * list endpoint; with one it uses the CRM query model (`contains` is
 * case-insensitive for ASCII letters) combined with the stage/company
 * filters. The term is sanitized first (see `toSearchTerm`).
 */
export const listContacts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(listContactsSchema)
  .handler(async ({ data, context: { headers } }) => {
    const term = toSearchTerm(data.q)
    if (!term) {
      return crmCall(() =>
        auth.api.crmListContacts({
          query: {
            limit: PAGE_SIZE,
            cursor: data.cursor,
            lifecycleStage: data.stage,
            companyId: data.companyId,
          },
          headers,
        })
      )
    }
    const search: CrmQueryFilter = {
      or: SEARCH_FIELDS.map((field) => ({
        field,
        op: "contains" as const,
        value: term,
      })),
    }
    const and: CrmQueryFilter[] = [search]
    if (data.stage)
      and.push({ field: "lifecycleStage", op: "eq", value: data.stage })
    if (data.companyId)
      and.push({ field: "companyId", op: "eq", value: data.companyId })
    return crmCall(() =>
      auth.api.crmQueryContacts({
        body: {
          filter: and.length === 1 ? search : { and },
          sortBy: { field: "createdAt", direction: "desc" },
          limit: PAGE_SIZE,
          cursor: data.cursor,
        },
        headers,
      })
    )
  })

/** One contact with its company (if any). */
export const getContact = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(contactIdSchema)
  .handler(async ({ data, context: { headers } }) => {
    const contact = await crmCall(() =>
      auth.api.crmGetContact({ query: { contactId: data.contactId }, headers })
    )
    const company = contact.companyId
      ? await crmCall(() =>
          auth.api.crmGetCompany({
            query: { companyId: contact.companyId! },
            headers,
          })
        ).catch(() => null)
      : null
    return { contact, company }
  })

export const createContact = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(createContactSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmCreateContact({ body: data, headers }))
  )

export const updateContact = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(updateContactSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmUpdateContact({ body: data, headers }))
  )

export const deleteContact = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(contactIdSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() =>
      auth.api.crmDeleteContact({
        body: { contactId: data.contactId },
        headers,
      })
    )
  )

/** Contacts as `{ id, name }` options (first 500, sorted by name). */
export const listContactOptions = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(noInputSchema)
  .handler(async ({ context: { headers } }) => {
    const options: Array<{ id: string; name: string }> = []
    let cursor: string | undefined
    do {
      const page = await crmCall(() =>
        auth.api.crmListContacts({ query: { limit: 100, cursor }, headers })
      )
      options.push(
        ...page.items.map((c) => ({ id: c.id, name: contactName(c) }))
      )
      cursor = page.nextCursor ?? undefined
    } while (cursor && options.length < 500)
    return options.sort((a, b) => a.name.localeCompare(b.name))
  })

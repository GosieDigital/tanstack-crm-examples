import { createServerFn } from "@tanstack/react-start"
import type { CrmQueryFilter } from "@gosiedigital/better-auth-crm"

import { auth } from "@/lib/auth.server"
import {
  contactIdSchema,
  createContactSchema,
  listContactsSchema,
  updateContactSchema,
} from "@/lib/schemas"
import { crmCall } from "./crm.server"
import { authMiddleware } from "./middleware"

const PAGE_SIZE = 25

/** Text fields searched by the contact search box. */
const SEARCH_FIELDS = ["firstName", "lastName", "email", "jobTitle", "phone"] as const

/**
 * Lists contacts, newest first. Without a search term this uses the CRM's
 * list endpoint; with one it uses the CRM query model (`contains` is
 * case-insensitive) combined with the stage/company filters.
 */
export const listContacts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(listContactsSchema)
  .handler(async ({ data, context: { headers } }) => {
    if (!data.q) {
      return crmCall(() =>
        auth.api.crmListContacts({
          query: {
            limit: PAGE_SIZE,
            cursor: data.cursor,
            lifecycleStage: data.stage,
            companyId: data.companyId,
          },
          headers,
        }),
      )
    }
    const search: CrmQueryFilter = {
      or: SEARCH_FIELDS.map((field) => ({ field, op: "contains" as const, value: data.q! })),
    }
    const and: CrmQueryFilter[] = [search]
    if (data.stage) and.push({ field: "lifecycleStage", op: "eq", value: data.stage })
    if (data.companyId) and.push({ field: "companyId", op: "eq", value: data.companyId })
    return crmCall(() =>
      auth.api.crmQueryContacts({
        body: {
          filter: and.length === 1 ? search : { and },
          sortBy: { field: "createdAt", direction: "desc" },
          limit: PAGE_SIZE,
          cursor: data.cursor,
        },
        headers,
      }),
    )
  })

/** One contact with its company (if any). */
export const getContact = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(contactIdSchema)
  .handler(async ({ data, context: { headers } }) => {
    const contact = await crmCall(() =>
      auth.api.crmGetContact({ query: { contactId: data.contactId }, headers }),
    )
    const company = contact.companyId
      ? await crmCall(() =>
          auth.api.crmGetCompany({ query: { companyId: contact.companyId! }, headers }),
        ).catch(() => null)
      : null
    return { contact, company }
  })

export const createContact = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(createContactSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmCreateContact({ body: data, headers })),
  )

export const updateContact = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(updateContactSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmUpdateContact({ body: data, headers })),
  )

export const deleteContact = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(contactIdSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmDeleteContact({ body: { contactId: data.contactId }, headers })),
  )

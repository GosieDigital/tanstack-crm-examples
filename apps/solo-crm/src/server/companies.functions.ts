import { createServerFn } from "@tanstack/react-start"

import { auth } from "@/lib/auth.server"
import {
  companyIdSchema,
  createCompanySchema,
  listCompaniesSchema,
  noInputSchema,
  updateCompanySchema,
} from "@/lib/schemas"
import { toSearchTerm } from "@/lib/search"
import { crmCall } from "./crm.server"
import { authMiddleware } from "./middleware"

const PAGE_SIZE = 25

/** Lists companies, newest first; `q` searches name, domain and industry. */
export const listCompanies = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(listCompaniesSchema)
  .handler(async ({ data, context: { headers } }) => {
    const q = toSearchTerm(data.q)
    if (!q) {
      return crmCall(() =>
        auth.api.crmListCompanies({
          query: { limit: PAGE_SIZE, cursor: data.cursor },
          headers,
        })
      )
    }
    return crmCall(() =>
      auth.api.crmQueryCompanies({
        body: {
          filter: {
            or: (["name", "domain", "industry"] as const).map((field) => ({
              field,
              op: "contains" as const,
              value: q,
            })),
          },
          sortBy: { field: "createdAt", direction: "desc" },
          limit: PAGE_SIZE,
          cursor: data.cursor,
        },
        headers,
      })
    )
  })

/**
 * Company options for pickers (contact form, activity form): id and name of
 * up to 500 companies, alphabetical.
 */
export const listCompanyOptions = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(noInputSchema)
  .handler(async ({ context: { headers } }) => {
    const options: Array<{ id: string; name: string }> = []
    let cursor: string | undefined
    do {
      const page = await crmCall(() =>
        auth.api.crmListCompanies({ query: { limit: 100, cursor }, headers })
      )
      options.push(...page.items.map((c) => ({ id: c.id, name: c.name })))
      cursor = page.nextCursor ?? undefined
    } while (cursor && options.length < 500)
    return options.sort((a, b) => a.name.localeCompare(b.name))
  })

/** One company with its contacts (first 100). */
export const getCompany = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(companyIdSchema)
  .handler(async ({ data, context: { headers } }) => {
    const company = await crmCall(() =>
      auth.api.crmGetCompany({ query: { companyId: data.companyId }, headers })
    )
    const contacts = await crmCall(() =>
      auth.api.crmListContacts({
        query: { companyId: company.id, limit: 100 },
        headers,
      })
    )
    return {
      company,
      contacts: contacts.items,
      moreContacts: contacts.nextCursor !== null,
    }
  })

export const createCompany = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(createCompanySchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmCreateCompany({ body: data, headers }))
  )

export const updateCompany = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(updateCompanySchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmUpdateCompany({ body: data, headers }))
  )

/** Deletes a company. Its contacts stay and are detached (`companyId` → null). */
export const deleteCompany = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(companyIdSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() =>
      auth.api.crmDeleteCompany({
        body: { companyId: data.companyId },
        headers,
      })
    )
  )

import { createServerFn } from "@tanstack/react-start"

import { auth } from "@/lib/auth.server"
import {
  companyIdSchema,
  createCompanySchema,
  listCompaniesSchema,
  recordSearchSchema,
  companyNamesSchema,
  updateCompanySchema,
} from "@/lib/schemas"
import {
  everyTokenInSomeField,
  toSearchTerm,
  toSearchTokens,
} from "@/lib/search"
import { companyNamesFor } from "./company-names.server"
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

/** Most results a record picker shows; typing narrows the search. */
const OPTION_LIMIT = 20

/**
 * Company picker options: the newest companies, or with `q` those where every
 * word of `q` is in the name, domain or industry (sanitized like the list
 * search), alphabetical. POST keeps the search text out of URLs and logs.
 */
export const searchCompanyOptions = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(recordSearchSchema)
  .handler(async ({ data, context: { headers } }) => {
    const filter = everyTokenInSomeField(toSearchTokens(data.q), [
      "name",
      "domain",
      "industry",
    ] as const)
    const page = filter
      ? await crmCall(() =>
          auth.api.crmQueryCompanies({
            body: {
              filter,
              sortBy: { field: "name", direction: "asc" },
              limit: OPTION_LIMIT,
            },
            headers,
          })
        )
      : await crmCall(() =>
          auth.api.crmListCompanies({ query: { limit: OPTION_LIMIT }, headers })
        )
    return page.items.map((c) => ({ value: c.id, label: c.name }))
  })

/**
 * Names of the given companies, keyed by id, for labels in lists and the
 * selected value of a picker. Missing or inaccessible companies are left out.
 * POST: the ids stay out of URLs and logs.
 */
export const getCompanyNames = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(companyNamesSchema)
  .handler(({ data, context: { headers } }) =>
    companyNamesFor(data.companyIds, headers)
  )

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

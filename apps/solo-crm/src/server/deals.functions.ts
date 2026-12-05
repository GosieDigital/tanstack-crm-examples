import { createServerFn } from "@tanstack/react-start"
import type { CrmQueryFilter } from "@gosiedigital/better-auth-crm"

import { auth } from "@/lib/auth.server"
import { DEAL_STAGES } from "@/lib/crm-config"
import {
  contactIdSchema,
  companyIdSchema,
  createDealSchema,
  dealContactSchema,
  dealIdSchema,
  listDealsSchema,
  moveDealStageSchema,
  updateDealSchema,
} from "@/lib/schemas"
import { toSearchTerm } from "@/lib/search"
import { CRM_MAX_PAGE_SIZE, crmCall } from "./crm.server"
import { authMiddleware } from "./middleware"

/** Most records loaded for one board column or one related list. */
const COLUMN_SIZE = CRM_MAX_PAGE_SIZE
const RELATED_LIMIT = 50

/**
 * The deal board: one column per pipeline stage, newest first, at most 100
 * deals per column (`more` tells the UI when a column is cut off). `q`
 * searches deal names through the CRM query model.
 */
export const listDealBoard = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(listDealsSchema)
  .handler(async ({ data, context: { headers } }) => {
    const term = toSearchTerm(data.q)
    const columns = await Promise.all(
      DEAL_STAGES.map(async ({ id: stage }) => {
        const and: CrmQueryFilter[] = [
          { field: "stage", op: "eq", value: stage },
        ]
        if (term) and.push({ field: "name", op: "contains", value: term })
        if (data.status)
          and.push({ field: "status", op: "eq", value: data.status })
        const page = await crmCall(() =>
          auth.api.crmQueryDeals({
            body: {
              filter: { and },
              sortBy: { field: "createdAt", direction: "desc" },
              limit: COLUMN_SIZE,
            },
            headers,
          })
        )
        return { stage, deals: page.items, more: page.nextCursor !== null }
      })
    )
    // Company names for the cards (one lookup per distinct company).
    const companyIds = [
      ...new Set(
        columns.flatMap((c) =>
          c.deals.map((d) => d.companyId).filter((v): v is string => !!v)
        )
      ),
    ]
    const companies = await Promise.all(
      companyIds.map((companyId) =>
        crmCall(() =>
          auth.api.crmGetCompany({ query: { companyId }, headers })
        ).catch(() => null)
      )
    )
    const companyNames: Record<string, string> = {}
    for (const company of companies)
      if (company) companyNames[company.id] = company.name
    return { columns, companyNames }
  })

/** One deal with its company and linked contacts. */
export const getDeal = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(dealIdSchema)
  .handler(async ({ data, context: { headers } }) => {
    const deal = await crmCall(() =>
      auth.api.crmGetDeal({ query: { dealId: data.dealId }, headers })
    )
    const [company, links] = await Promise.all([
      deal.companyId
        ? crmCall(() =>
            auth.api.crmGetCompany({
              query: { companyId: deal.companyId! },
              headers,
            })
          ).catch(() => null)
        : null,
      crmCall(() =>
        auth.api.crmListDealContacts({
          query: { dealId: deal.id, limit: RELATED_LIMIT },
          headers,
        })
      ),
    ])
    const contacts = await Promise.all(
      links.items.map((link) =>
        crmCall(() =>
          auth.api.crmGetContact({
            query: { contactId: link.contactId },
            headers,
          })
        ).catch(() => null)
      )
    )
    return {
      deal,
      company,
      contacts: contacts.filter((c) => c !== null),
      moreContacts: links.nextCursor !== null,
    }
  })

/** Deals linked to a contact (first 50). */
export const listContactDeals = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(contactIdSchema)
  .handler(async ({ data, context: { headers } }) => {
    const links = await crmCall(() =>
      auth.api.crmListContactDeals({
        query: { contactId: data.contactId, limit: RELATED_LIMIT },
        headers,
      })
    )
    const deals = await Promise.all(
      links.items.map((link) =>
        crmCall(() =>
          auth.api.crmGetDeal({ query: { dealId: link.dealId }, headers })
        ).catch(() => null)
      )
    )
    return deals.filter((d) => d !== null)
  })

/** Deals of a company, newest first (first 50). */
export const listCompanyDeals = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(companyIdSchema)
  .handler(async ({ data, context: { headers } }) => {
    const page = await crmCall(() =>
      auth.api.crmListDeals({
        query: { companyId: data.companyId, limit: RELATED_LIMIT },
        headers,
      })
    )
    return page.items
  })

/** Creates a deal in the sales pipeline; optionally links a contact. */
export const createDeal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(createDealSchema)
  .handler(async ({ data: { contactId, ...input }, context: { headers } }) => {
    const deal = await crmCall(() =>
      auth.api.crmCreateDeal({ body: input, headers })
    )
    if (contactId) {
      await crmCall(() =>
        auth.api.crmLinkDealContact({
          body: { dealId: deal.id, contactId },
          headers,
        })
      )
    }
    return deal
  })

export const updateDeal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(updateDealSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmUpdateDeal({ body: data, headers }))
  )

/**
 * Moves a deal to another stage. The CRM decides whether the move is allowed
 * (closed deals cannot move) and sets the won/lost status; its error message
 * is shown to the user as is.
 */
export const moveDealStage = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(moveDealStageSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmMoveDealStage({ body: data, headers }))
  )

export const deleteDeal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(dealIdSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmDeleteDeal({ body: data, headers }))
  )

export const linkDealContact = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(dealContactSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmLinkDealContact({ body: data, headers }))
  )

export const unlinkDealContact = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(dealContactSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmUnlinkDealContact({ body: data, headers }))
  )

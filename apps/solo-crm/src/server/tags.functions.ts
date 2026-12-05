import { createServerFn } from "@tanstack/react-start"

import { auth } from "@/lib/auth.server"
import {
  assignTagSchema,
  noInputSchema,
  recordRefSchema,
  unassignTagSchema,
} from "@/lib/schemas"
import { CRM_MAX_PAGE_SIZE, CrmActionError, crmCall } from "./crm.server"
import { authMiddleware } from "./middleware"

/** All tags (first 100), for the tag picker. */
export const listTags = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(noInputSchema)
  .handler(async ({ context: { headers } }) => {
    const page = await crmCall(() =>
      auth.api.crmListTags({ query: { limit: CRM_MAX_PAGE_SIZE }, headers })
    )
    return page.items.sort((a, b) => a.name.localeCompare(b.name))
  })

/** Tags of one contact, company or deal. */
export const listRecordTags = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(recordRefSchema)
  .handler(async ({ data, context: { headers } }) => {
    const page = await crmCall(() =>
      auth.api.crmListRecordTags({
        query: { ...data, limit: CRM_MAX_PAGE_SIZE },
        headers,
      })
    )
    return page.items
  })

/**
 * Puts a tag on a record: an existing one (`tagId`) or one created from
 * `name`. A name that already exists (the CRM compares normalized names)
 * reuses that tag instead of failing.
 */
export const assignTag = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(assignTagSchema)
  .handler(async ({ data, context: { headers } }) => {
    let tagId = data.tagId
    if (!tagId) {
      const name = data.name!
      try {
        tagId = (
          await crmCall(() =>
            auth.api.crmCreateTag({ body: { name }, headers })
          )
        ).id
      } catch (error) {
        if (!(error instanceof CrmActionError) || error.status !== 409)
          throw error
        const existing = await crmCall(() =>
          auth.api.crmListTags({ query: { name, limit: 1 }, headers })
        )
        if (!existing.items[0]) throw error
        tagId = existing.items[0].id
      }
    }
    const resolvedTagId = tagId
    return crmCall(() =>
      auth.api.crmAssignTag({
        body: {
          tagId: resolvedTagId,
          entityType: data.entityType,
          entityId: data.entityId,
        },
        headers,
      })
    )
  })

export const unassignTag = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(unassignTagSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmUnassignTag({ body: data, headers }))
  )

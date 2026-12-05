import { createServerFn } from "@tanstack/react-start"

import { auth } from "@/lib/auth.server"
import { createNoteSchema, deleteNoteSchema, listNotesSchema } from "@/lib/schemas"
import { crmCall } from "./crm.server"
import { authMiddleware } from "./middleware"

/** Notes of one contact or company, newest first (first 100). */
export const listNotes = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(listNotesSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() =>
      auth.api.crmListNotes({
        query: data.contactId
          ? { contactId: data.contactId, limit: 100 }
          : { companyId: data.companyId!, limit: 100 },
        headers,
      }),
    ),
  )

/** Adds a note; the CRM records the signed-in user as its author. */
export const createNote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(createNoteSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() =>
      auth.api.crmCreateNote({
        body: data.contactId
          ? { contactId: data.contactId, content: data.content }
          : { companyId: data.companyId!, content: data.content },
        headers,
      }),
    ),
  )

export const deleteNote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(deleteNoteSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmDeleteNote({ body: data, headers })),
  )

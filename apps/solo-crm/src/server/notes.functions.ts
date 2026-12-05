import { createServerFn } from "@tanstack/react-start"

import { auth } from "@/lib/auth.server"
import {
  createNoteSchema,
  deleteNoteSchema,
  listNotesSchema,
  recordSubject,
} from "@/lib/schemas"
import { crmCall } from "./crm.server"
import { authMiddleware } from "./middleware"

/** Notes of one contact, company or deal, newest first (first 100). */
export const listNotes = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(listNotesSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() =>
      auth.api.crmListNotes({
        query: { ...recordSubject(data), limit: 100 },
        headers,
      })
    )
  )

/** Adds a note; the CRM records the signed-in user as its author. */
export const createNote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(createNoteSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() =>
      auth.api.crmCreateNote({
        body: { ...recordSubject(data), content: data.content },
        headers,
      })
    )
  )

export const deleteNote = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(deleteNoteSchema)
  .handler(async ({ data, context: { headers } }) =>
    crmCall(() => auth.api.crmDeleteNote({ body: data, headers }))
  )

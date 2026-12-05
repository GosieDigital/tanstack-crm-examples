import { createServerFn } from "@tanstack/react-start"
import { getRequestHeaders } from "@tanstack/react-start/server"

import { auth } from "@/lib/auth.server"
import { noInputSchema } from "@/lib/schemas"

export interface SessionUser {
  id: string
  name: string
  email: string
  image: string | null
}

/**
 * Current user, or `null` when signed out. Used by route guards in
 * `beforeLoad`; returns only the fields the UI needs.
 */
export const getSessionUser = createServerFn({ method: "GET" })
  .validator(noInputSchema)
  .handler(async (): Promise<SessionUser | null> => {
    const session = await auth.api.getSession({
      headers: new Headers(getRequestHeaders()),
    })
    if (!session) return null
    const { id, name, email, image } = session.user
    return { id, name, email, image: image ?? null }
  })

/**
 * Whether the first-run sign-up is still open, i.e. no owner exists yet.
 * Only decides what the sign-up page shows: the server-side guard in
 * `create-auth.ts` is what actually rejects a second sign-up.
 */
export const getSignUpOpen = createServerFn({ method: "GET" })
  .validator(noInputSchema)
  .handler(async (): Promise<boolean> => {
    const context = await auth.$context
    return (await context.internalAdapter.countTotalUsers()) === 0
  })

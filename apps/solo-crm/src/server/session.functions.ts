import { createServerFn } from "@tanstack/react-start"
import { getRequestHeaders } from "@tanstack/react-start/server"

import { auth } from "@/lib/auth.server"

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
export const getSessionUser = createServerFn({ method: "GET" }).handler(
  async (): Promise<SessionUser | null> => {
    const session = await auth.api.getSession({ headers: new Headers(getRequestHeaders()) })
    if (!session) return null
    const { id, name, email, image } = session.user
    return { id, name, email, image: image ?? null }
  },
)

import { createFileRoute, redirect } from "@tanstack/react-router"

import { getSessionUser } from "@/server/session.functions"

/** `/` sends signed-in users to the dashboard and everyone else to sign-in. */
export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const user = await getSessionUser()
    throw redirect({ to: user ? "/dashboard" : "/sign-in" })
  },
})

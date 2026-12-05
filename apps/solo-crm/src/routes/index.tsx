import { createFileRoute, redirect } from "@tanstack/react-router"

import { getSessionUser, getSignUpOpen } from "@/server/session.functions"

/**
 * `/` sends the signed-in owner to the dashboard. Signed out, it opens the
 * first-run sign-up while no owner exists, and sign-in afterwards.
 */
export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    if (await getSessionUser()) throw redirect({ to: "/dashboard" })
    throw redirect({ to: (await getSignUpOpen()) ? "/sign-up" : "/sign-in" })
  },
})

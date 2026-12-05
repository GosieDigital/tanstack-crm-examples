import { betterAuth } from "better-auth"
import { tanstackStartCookies } from "better-auth/tanstack-start"
import { crm } from "@gosiedigital/better-auth-crm"
import type { DatabaseSync } from "node:sqlite"

import { crmModules, lifecycleModels } from "./crm-config"

/**
 * Builds the Better Auth instance with the CRM plugin.
 *
 * Kept as a factory so the integration tests run the exact production
 * configuration against an in-memory SQLite database. The app itself uses
 * the singleton in `auth.server.ts`.
 *
 * Solo CRM tenancy: every user owns a private CRM. The CRM scope is the
 * signed-in user's id, resolved on the server for every request, so one
 * user's records are never visible to another.
 */
export function createAuth(database: DatabaseSync) {
  return betterAuth({
    appName: "Solo CRM",
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database,
    emailAndPassword: {
      enabled: true,
      disableSignUp: process.env.DISABLE_SIGN_UP === "true",
      minPasswordLength: 8,
    },
    plugins: [
      crm({
        ...crmModules,
        lifecycle: { models: lifecycleModels },
        scope: {
          // The scope is never chosen by the client: it is the caller's id.
          resolve: ({ session }) => session.user.id,
          // Only the owner of a solo CRM may be referenced as an owner.
          isUserInScope: ({ userId, scopeId }) => userId === scopeId,
        },
        // CRM HTTP actions are denied unless a policy allows them. In a solo
        // CRM the signed-in user may do everything inside their own scope.
        authorize: ({ session, scope }) => session.user.id === scope,
      }),
      // Must be last: forwards Set-Cookie headers of `auth.api.*` calls made
      // inside server functions to the TanStack Start response.
      tanstackStartCookies(),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>

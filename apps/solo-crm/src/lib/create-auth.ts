import { betterAuth } from "better-auth"
import { APIError } from "better-auth/api"
import { tanstackStartCookies } from "better-auth/tanstack-start"
import { crm } from "@gosiedigital/better-auth-crm"
import type { DatabaseSync } from "node:sqlite"

import { clientIpHeader } from "./client-ip.server"
import { crmModules, lifecycleModels } from "./crm-config"

export const SIGN_UP_CLOSED_MESSAGE =
  "Sign-up is closed: this CRM already has an owner."

export interface AuthConfig {
  database: DatabaseSync
  /** Public origin of the app (`BETTER_AUTH_URL`). */
  baseURL: string
  /** `BETTER_AUTH_SECRET`, at least 32 characters. */
  secret: string
  /** `TRUSTED_IP_HEADER`: a reverse proxy's client-IP header, if any. */
  trustedIpHeader?: string
}

/**
 * Builds the Better Auth instance with the CRM plugin.
 *
 * A factory so the integration tests run the exact production configuration
 * against a temporary database. The app uses the singleton in
 * `auth.server.ts`.
 *
 * Solo CRM (docs/decisions/0003): one operator owns the whole CRM.
 * - The first sign-up creates the owner; every later sign-up is rejected on
 *   the server, whichever way the request arrives.
 * - The CRM is single-tenant: `crm()` has no `scope`.
 */
export function createAuth({
  database,
  baseURL,
  secret,
  trustedIpHeader,
}: AuthConfig) {
  return betterAuth({
    appName: "Solo CRM",
    baseURL,
    secret,
    database,
    advanced: {
      // Rate limiting is per client IP: read it only from a header the server
      // entry or a trusted proxy sets, never from a header clients control.
      ipAddress: { ipAddressHeaders: [clientIpHeader(trustedIpHeader)] },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
    databaseHooks: {
      user: {
        create: {
          // First-run owner bootstrap. This hook runs inside the sign-up
          // transaction, so it must use the transaction-aware
          // `internalAdapter`: `ctx.context.adapter` waits on that open
          // transaction and hangs forever on node:sqlite. The single SQLite
          // connection serializes concurrent sign-ups, so exactly one wins.
          before: async (_user, ctx) => {
            if (!ctx)
              throw new APIError("FORBIDDEN", {
                message: SIGN_UP_CLOSED_MESSAGE,
              })
            const users = await ctx.context.internalAdapter.countTotalUsers()
            if (users > 0)
              throw new APIError("FORBIDDEN", {
                message: SIGN_UP_CLOSED_MESSAGE,
              })
          },
        },
      },
    },
    plugins: [
      crm({
        ...crmModules,
        lifecycle: { models: lifecycleModels },
        // CRM HTTP actions are denied unless this policy allows them. Every
        // authenticated session may do everything. That is safe only because
        // the sign-up guard above allows exactly one user: the owner.
        // See docs/decisions/0003-solo-auth-and-crm-authorization.md.
        authorize: ({ session }) => Boolean(session.user.id),
      }),
      // Must be last: forwards Set-Cookie headers of `auth.api.*` calls made
      // inside server functions to the TanStack Start response.
      tanstackStartCookies(),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>

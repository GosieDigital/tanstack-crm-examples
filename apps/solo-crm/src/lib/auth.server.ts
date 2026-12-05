import { createAuth } from "./create-auth"
import { database } from "./db.server"
import { serverEnv } from "./env.server"

/**
 * The app's Better Auth instance (with the CRM plugin). Server-only: the
 * `.server.ts` suffix makes TanStack Start refuse to bundle it for the client.
 * Also the entry point of the Better Auth CLI (`npm run db:migrate`).
 */
export const auth = createAuth({
  database,
  baseURL: serverEnv.BETTER_AUTH_URL,
  secret: serverEnv.BETTER_AUTH_SECRET,
  trustedIpHeader: serverEnv.TRUSTED_IP_HEADER,
})

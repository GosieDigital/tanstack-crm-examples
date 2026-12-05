import { createAuth } from "./create-auth"
import { database } from "./db.server"

/**
 * The app's Better Auth instance (with the CRM plugin). Server-only: the
 * `.server.ts` suffix makes TanStack Start refuse to bundle it for the client.
 * Also the entry point of the Better Auth CLI (`pnpm db:migrate`).
 */
export const auth = createAuth(database)

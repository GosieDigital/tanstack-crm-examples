import { createAuthClient } from "better-auth/react"

/**
 * Browser client for Better Auth's own endpoints (sign-in, sign-up,
 * sign-out) on the same origin under `/api/auth`. CRM data is never read or
 * written from here: it goes through server functions (`src/server`).
 */
export const authClient = createAuthClient()

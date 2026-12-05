import { parseServerEnv } from "./env-schema.server"

/**
 * The server environment, validated once when the server starts
 * (`src/server.ts` imports this module first). A missing or weak secret or a
 * malformed URL stops the server with a clear message instead of failing
 * later on the first request.
 *
 * Server-only (`.server.ts`): never bundled for the browser.
 */
export const serverEnv = parseServerEnv(process.env)

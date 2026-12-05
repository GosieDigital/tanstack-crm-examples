import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { afterAll } from "vitest"
import { getMigrations } from "better-auth/db/migration"

import { createAuth } from "@/lib/create-auth"

export const TEST_ORIGIN = "http://localhost:3000"
const directories: string[] = []
afterAll(() => {
  for (const directory of directories)
    rmSync(directory, { recursive: true, force: true })
})

/**
 * The production auth configuration on a fresh SQLite file in a temporary
 * directory, migrated with Better Auth's migrations. Removed after the test file.
 */
export async function createTestAuth({ migrate = true } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "solo-crm-test-"))
  directories.push(directory)
  const database = new DatabaseSync(join(directory, "crm.db"))
  database.exec("PRAGMA foreign_keys = ON;")
  const auth = createAuth({
    database,
    baseURL: TEST_ORIGIN,
    secret: "test-secret-test-secret-test-secret-123",
  })
  if (migrate) await (await getMigrations(auth.options)).runMigrations()
  return { auth, database }
}

export type TestAuth = Awaited<ReturnType<typeof createTestAuth>>["auth"]

/** A browser-like `POST /api/auth/sign-up/email` through Better Auth's handler. */
export function signUpRequest(auth: TestAuth, email: string) {
  return auth.handler(
    new Request(`${TEST_ORIGIN}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: TEST_ORIGIN },
      body: JSON.stringify({
        name: "Owner",
        email,
        password: "correct-horse-battery",
      }),
    })
  )
}

/** Signs up the owner and returns request headers carrying their session cookie. */
export async function signUpOwner(auth: TestAuth) {
  const res = await signUpRequest(auth, "owner@example.com")
  if (!res.ok)
    throw new Error(`sign-up failed: ${res.status} ${await res.text()}`)
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ")
  const headers = new Headers({ cookie })
  const session = await auth.api.getSession({ headers })
  if (!session) throw new Error("no session after sign-up")
  return { headers, user: session.user }
}

/** Fails the test instead of hanging when a promise never settles. */
export function withTimeout<T>(promise: Promise<T>, ms = 5000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms)
    ),
  ])
}

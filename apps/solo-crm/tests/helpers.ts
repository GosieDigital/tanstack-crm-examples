import { DatabaseSync } from "node:sqlite"
import { getMigrations } from "better-auth/db/migration"

import { createAuth } from "@/lib/create-auth"

/** A fresh in-memory database, migrated with the production configuration. */
export async function createTestAuth() {
  process.env.BETTER_AUTH_SECRET ??= "test-secret-test-secret-test-secret-123"
  process.env.BETTER_AUTH_URL ??= "http://localhost:3000"
  const database = new DatabaseSync(":memory:")
  database.exec("PRAGMA foreign_keys = ON;")
  const auth = createAuth(database)
  const { runMigrations } = await getMigrations(auth.options)
  await runMigrations()
  return { auth, database }
}

let userCounter = 0

/** Signs up a user and returns request headers carrying their session cookie. */
export async function signUp(auth: Awaited<ReturnType<typeof createTestAuth>>["auth"]) {
  userCounter++
  const email = `user${userCounter}-${Date.now()}@example.com`
  const res = await auth.api.signUpEmail({
    body: { name: `User ${userCounter}`, email, password: "correct-horse-battery" },
    asResponse: true,
  })
  if (!res.ok) throw new Error(`sign-up failed: ${res.status} ${await res.text()}`)
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ")
  const headers = new Headers({ cookie })
  const session = await auth.api.getSession({ headers })
  if (!session) throw new Error("no session after sign-up")
  return { headers, user: session.user, email }
}

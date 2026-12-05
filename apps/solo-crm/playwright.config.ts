import { randomBytes } from "node:crypto"
import { defineConfig, devices } from "@playwright/test"

export const E2E_PORT = 3100
const baseURL = `http://localhost:${E2E_PORT}`

/** Shared with the spec, which starts a second server on the same database. */
export const E2E_ENV = {
  DATABASE_PATH: "./data/e2e.db",
  BETTER_AUTH_SECRET:
    process.env.E2E_SECRET ?? randomBytes(32).toString("base64"),
}
process.env.E2E_SECRET = E2E_ENV.BETTER_AUTH_SECRET

/**
 * End-to-end tests against the PRODUCTION build served exactly like
 * production (`npm start`: srvx), on a fresh SQLite file (`data/e2e.db`)
 * that is deleted and migrated before the server starts.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  // A stray test.only must not pass CI silently.
  forbidOnly: !!process.env.CI,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  // On failure, test-results/ (uploaded by CI) gets a screenshot.
  use: { baseURL, trace: "off", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command:
      "rm -f data/e2e.db data/e2e.db-* && npm run db:migrate && npm run build && npm start",
    url: `${baseURL}/sign-in`,
    // A fresh database is part of the test: never reuse a running server.
    reuseExistingServer: false,
    timeout: 180_000,
    env: { ...E2E_ENV, PORT: String(E2E_PORT), BETTER_AUTH_URL: baseURL },
  },
})

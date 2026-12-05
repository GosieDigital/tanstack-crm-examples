import { randomBytes } from "node:crypto"
import { defineConfig, devices } from "@playwright/test"

const PORT = 3100
const baseURL = `http://localhost:${PORT}`

/** `E2E_PROD=1`: test the production build (`vite build` + `srvx`) instead of `vite dev`. */
const prod = process.env.E2E_PROD === "1"

/**
 * End-to-end tests against a real server and a separate SQLite file
 * (`data/e2e.db`), migrated before the server starts.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL, trace: "off" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: prod
      ? "pnpm db:migrate && pnpm build && pnpm start"
      : `pnpm db:migrate && pnpm exec vite dev --port ${PORT} --strictPort`,
    url: `${baseURL}/sign-in`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      PORT: String(PORT),
      DATABASE_PATH: "./data/e2e.db",
      BETTER_AUTH_URL: baseURL,
      BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
    },
  },
})

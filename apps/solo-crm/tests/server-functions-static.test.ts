import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, test } from "vitest"

// Static guard for the app convention in AGENTS.md: every CRM server
// function has a validator and runs behind `authMiddleware`. The session
// functions are public by design (route guards and the sign-up page).
const dir = join(import.meta.dirname, "../src/server")
const PUBLIC_FILES = new Set(["session.functions.ts"])

/** Each `createServerFn(…)` chain up to its `.handler(`. */
function serverFnChains(source: string): string[] {
  return source
    .split("createServerFn(")
    .slice(1)
    .map((chain) => chain.slice(0, chain.indexOf(".handler(")))
}

describe("server functions", () => {
  const files = readdirSync(dir).filter((f) => f.endsWith(".functions.ts"))

  test.each(files.filter((f) => !PUBLIC_FILES.has(f)))(
    "%s: every function validates its input and requires a session",
    (file) => {
      const chains = serverFnChains(readFileSync(join(dir, file), "utf8"))
      expect(chains.length).toBeGreaterThan(0)
      for (const chain of chains) {
        expect(chain).toContain(".middleware([authMiddleware])")
        expect(chain).toContain(".validator(")
      }
    }
  )

  test("the record picker searches are among them", () => {
    const companies = readFileSync(join(dir, "companies.functions.ts"), "utf8")
    const contacts = readFileSync(join(dir, "contacts.functions.ts"), "utf8")
    expect(companies).toContain("export const searchCompanyOptions")
    expect(companies).toContain("export const getCompanyNames")
    expect(contacts).toContain("export const searchContactOptions")
  })
})

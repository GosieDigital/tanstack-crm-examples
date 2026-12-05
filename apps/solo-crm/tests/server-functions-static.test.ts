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

// Typed search terms and looked-up ids are personal data: the picker
// functions use POST, so they stay out of URLs and access logs (P3-L4).
test("picker search and lookup functions use POST", () => {
  for (const [file, fn] of [
    ["companies.functions.ts", "searchCompanyOptions"],
    ["companies.functions.ts", "getCompanyNames"],
    ["contacts.functions.ts", "searchContactOptions"],
  ])
    expect(readFileSync(join(dir, file), "utf8")).toContain(
      `export const ${fn} = createServerFn({ method: "POST" })`
    )
})

// O2: the modal layers compose a caller's onKeyDown with the Tab trap,
// after the spread props, so the trap can't be replaced by accident.
test("modal layers keep the Tab trap after the caller's props", () => {
  for (const file of ["dialog.tsx", "sheet.tsx", "alert-dialog.tsx"]) {
    const source = readFileSync(join(dir, "../components/ui", file), "utf8")
    expect(source, file).toContain(
      "{...props}\n        onKeyDown={withTabTrap(props.onKeyDown)}"
    )
    expect(source, file).not.toContain("onKeyDown={trapTab}")
  }
})

// Static guards for the UI SDK rules in AGENTS.md (ADR-0006).
describe("UI SDK integration", () => {
  const src = join(import.meta.dirname, "../src")
  const read = (path: string) => readFileSync(join(src, path), "utf8")

  test("the CSS-variable registration is the root route's first import", () => {
    expect(read("routes/__root.tsx").split("\n")[0]).toBe(
      'import "@/lib/ui-sdk-css"'
    )
    expect(read("lib/ui-sdk-css.ts")).toContain("inherits: true")
  })

  test("layer.css is the stylesheet's first line; web.css is never imported", () => {
    const styles = read("styles.css")
    expect(styles.split("\n")[0]).toBe('@import "@ui-sdk/core/layer.css";')
    expect(styles).not.toContain("web.css")
  })

  test("UI SDK is imported from component entries only", () => {
    const files = readdirSync(src, {
      recursive: true,
      encoding: "utf8",
    }).filter((f) => /\.(ts|tsx)$/.test(f))
    for (const file of files) {
      const source = read(file)
      expect(source, file).not.toMatch(/from "@ui-sdk\/(react|core)"/)
      expect(source, file).not.toContain("@ui-sdk/core/internal")
    }
  })
})

import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { afterAll, describe, expect, test } from "vitest"

/**
 * The migration command as a deploy step runs it: a failure must exit
 * non-zero, so `npm run db:migrate && npm start` never starts a server on an
 * unmigrated database (review finding N2).
 *
 * The command is taken from the `db:migrate` script in package.json, so the
 * test follows any change to it. It runs from an EMPTY working directory: the
 * Better Auth CLI loads `.env` from its working directory, and a developer's
 * `.env` would otherwise turn a "missing environment" run into a successful
 * migration (which is the CLI working as intended, not a swallowed error).
 */

const APP = join(import.meta.dirname, "..")
const directory = mkdtempSync(join(tmpdir(), "solo-crm-migrate-"))
const emptyCwd = join(directory, "cwd")
mkdirSync(emptyCwd)
afterAll(() => rmSync(directory, { recursive: true, force: true }))

const packageJson = JSON.parse(
  readFileSync(join(APP, "package.json"), "utf8")
) as { scripts: Record<string, string> }
const [command, ...args] = packageJson.scripts["db:migrate"]
  .split(" ")
  .map((part) => (part.startsWith("src/") ? join(APP, part) : part))

/** Runs the migrate command with exactly `env` (plus PATH and HOME). */
function migrate(env: Record<string, string>) {
  return spawnSync(join(APP, "node_modules/.bin", command), args, {
    cwd: emptyCwd,
    env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...env },
    encoding: "utf8",
    timeout: 60_000,
  })
}

const VALID_ENV = {
  BETTER_AUTH_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-123",
}

describe("npm run db:migrate", () => {
  test("is the Better Auth CLI migrate command", () => {
    expect(command).toBe("auth")
    expect(args).toContain("migrate")
  })

  test("exits non-zero when the environment is missing or invalid", () => {
    const missing = migrate({ DATABASE_PATH: join(directory, "missing.db") })
    expect(missing.status).not.toBe(0)
    expect(missing.stderr + missing.stdout).toContain(
      "BETTER_AUTH_SECRET is not set"
    )

    const weak = migrate({
      ...VALID_ENV,
      BETTER_AUTH_SECRET: "too-short",
      DATABASE_PATH: join(directory, "weak.db"),
    })
    expect(weak.status).not.toBe(0)
    expect(weak.stderr + weak.stdout).toContain("at least 32 characters")
  }, 120_000)

  test("exits 0, creates the 16 tables, and is idempotent", () => {
    const file = join(directory, "valid.db")
    const env = { ...VALID_ENV, DATABASE_PATH: file }
    const first = migrate(env)
    expect(first.status, first.stderr).toBe(0)
    const database = new DatabaseSync(file)
    const tables = database
      .prepare(
        "select count(*) as n from sqlite_master where type = 'table' and name not like 'sqlite_%'"
      )
      .get() as { n: number }
    database.close()
    expect(tables.n).toBe(16)

    const again = migrate(env)
    expect(again.status, again.stderr).toBe(0)
  }, 120_000)
})

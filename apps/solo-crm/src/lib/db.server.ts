import { mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"

import { serverEnv } from "./env.server"

/**
 * SQLite database (Node's built-in `node:sqlite`, Node >= 22.13).
 * Better Auth detects a `DatabaseSync` instance and uses its Kysely adapter.
 */
const configuredPath = serverEnv.DATABASE_PATH
// ":memory:" (used by `npm run db:schema`) is an in-memory database, not a file.
const databasePath =
  configuredPath === ":memory:" ? configuredPath : resolve(configuredPath)
if (databasePath !== ":memory:")
  mkdirSync(dirname(databasePath), { recursive: true })

export const database = new DatabaseSync(databasePath)
// Enforce foreign keys (off by default in SQLite) and allow concurrent reads.
database.exec("PRAGMA foreign_keys = ON;")
database.exec("PRAGMA journal_mode = WAL;")

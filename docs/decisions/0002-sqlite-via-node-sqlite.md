# 0002 — Solo CRM database: SQLite via `node:sqlite`

Status: Accepted (2026-12-05)

## Context
TanStack Redact's Start integration requires `ssr: { noExternal: true }`, so Vite bundles every server
dependency. Native addons such as `better-sqlite3` cannot be bundled. A solo CRM needs no database server.
Better Auth 1.7 ships a Kysely dialect for Node's built-in `node:sqlite` (`DatabaseSync`), and
`@gosiedigital/better-auth-crm` is tested on SQLite.

## Decision
Use a SQLite file opened with `node:sqlite`, passed to Better Auth. Schema is created by Better Auth's
migration mechanism (core + CRM plugin tables). Node ≥ 22.13 is required.

## Consequences
- Zero native dependencies; nothing to compile; `noExternal: true` stays valid.
- Single-writer, single-node deployment — appropriate for a solo app, not for the multi-tenant examples.
- `node:sqlite` may print an experimental warning on some Node 22 versions.
- Swapping to PostgreSQL later only changes the `database` option (CRM package is adapter-agnostic).

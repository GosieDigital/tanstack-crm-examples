# 0004 — Server-first data flow through Start server functions

Status: Accepted (2026-12-05)

## Context
The CRM package offers both `auth.api.crm*` (server) and a typed client plugin (`authClient.crm.*`).
TanStack Start offers route loaders and server functions with SSR.

## Decision
Route loaders and mutations call `createServerFn` functions that validate input and call `auth.api.crm*`
with the incoming request headers. Session checks and the `authorize` policy therefore stay inside the
plugin. The `auth` instance and database are server-only modules. The browser uses the Better Auth client
only for sign-in, sign-up and sign-out.

## Alternatives
Calling `authClient.crm.*` from the browser (with TanStack Query) — works, but loses SSR of data and spreads
data access across client code. Kept as a possible variant for a future example.

## Consequences
Pages render with data on first load; one place to look for every CRM call; no CRM logic duplicated.

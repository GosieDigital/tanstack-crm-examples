# Decision log (short form; full ADRs in docs/decisions/)
- D1 Plain repo, per-app npm lockfile, no monorepo tooling. → ADR-0001
- D2 SQLite via node:sqlite (Redact `ssr.noExternal: true` forbids native addons in the SSR bundle). → ADR-0002
- D3 Solo auth: first-user-only sign-up enforced server-side; CRM single-tenant, authorize = authenticated. → ADR-0003
- D4 Server-first data flow via Start server functions → `auth.api.crm*` with forwarded headers. → ADR-0004
- D5 Redact `redact()` with defaults (full preset); no feature disabled. → ADR-0005
- D6 (from PRÜFER Phase 1, reproduced) Sign-up guard uses `ctx.context.internalAdapter.countTotalUsers()`; never `ctx.context.adapter` inside transactional hooks on node:sqlite (deadlock). `tanstackStartCookies()` is the last plugin. Forwarded to BUILDER 10:11.

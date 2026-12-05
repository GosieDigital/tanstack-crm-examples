# Decision log (short form; full ADRs in docs/decisions/)
- D1 Plain repo, per-app npm lockfile, no monorepo tooling. → ADR-0001
- D2 SQLite via node:sqlite (Redact `ssr.noExternal: true` forbids native addons in the SSR bundle). → ADR-0002
- D3 Solo auth: first-user-only sign-up enforced server-side; CRM single-tenant, authorize = authenticated. → ADR-0003
- D4 Server-first data flow via Start server functions → `auth.api.crm*` with forwarded headers. → ADR-0004
- D5 Redact `redact()` with defaults (full preset); no feature disabled. → ADR-0005
- D6 (from PRÜFER Phase 1, reproduced) Sign-up guard uses `ctx.context.internalAdapter.countTotalUsers()`; never `ctx.context.adapter` inside transactional hooks on node:sqlite (deadlock). `tanstackStartCookies()` is the last plugin. Forwarded to BUILDER 10:11.
- D7 PRÜFER Phase-1 review (`reviews/00-architecture-review.md`, 48ac75a) accepted in full: R1–R8 are binding for BUILDER; its Phase-3 checklist and e2e plan are the acceptance test. Prod server = srvx (pinned); CSRF = Start default (no src/start.ts) or explicit createCsrfMiddleware; search via crmQuery* with input sanitizing.
- D8 PRÜFER round 1 (01-implementation-review.md, 111e899): REJECTED, concurs with ORCHESTRA. F1/F2/F4/F11 covered by REWORK-1; F3, F5, F6, F7, F8 (configurable trusted IP header + docs), F9, F10 must be FIXED in the same round, none accepted as limitations. BUILDER's late reaction explained by message-delivery lag (decisions arrived after its first handoff).
- D9 PRÜFER corrections accepted (ORCHESTRA was wrong): `srvx serve --prod` already sets NODE_ENV=production (R4 satisfied by that mechanism; explicit NODE_ENV in the script stays allowed but is not required); 23040c6 did have prod e2e (test:e2e:prod). New F12 (tests bypass server fns; no tests for sanitizer, safeRedirect, CSRF 403, sign-up rejection) is binding for REWORK-1.

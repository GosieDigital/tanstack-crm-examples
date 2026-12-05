# Final report — Solo CRM (TanStack CRM Examples)

Author: ORCHESTRA · Date: 2026-12-05 · Integration branch: `claude/eloquent-meitner-gxh50d`

## 1. Repository structure

```
README.md                         index of examples
docs/decisions/                   ADR 0001–0005 (repo-level)
apps/solo-crm/                    standalone app (own package.json + package-lock.json)
  src/routes/                     sign-in, sign-up, _app/{dashboard, contacts, companies, deals, activities}, api/auth/$
  src/server/                     *.functions.ts (createServerFn) → crm.server.ts → auth.api.crm*
  src/lib/                        create-auth.ts (Better Auth + crm()), auth.server.ts, db.server.ts (node:sqlite),
                                  env-schema/env.server.ts (fail-fast), client-ip.server.ts, safe-redirect.ts, search.ts
  src/server.ts                   custom server entry: env validation + trusted client IP
  src/start.ts                    createStart with createCsrfMiddleware (server functions)
  migrations/schema.sql           committed reference schema (16 tables)
  tests/                          Vitest (62 tests): config, app layer, schemas, migrate CLI
  e2e/                            Playwright (10 tests) against the production build
.coordination/                    status, architecture, decisions, handoffs, reviews (00–04), this report
```

## 2. Architecture decisions
- ADR-0001 Independent apps, no monorepo tooling, per-app npm lockfile.
- ADR-0002 SQLite via Node's built-in `node:sqlite` (Redact's `ssr.noExternal: true` cannot bundle native addons).
- ADR-0003 One owner: sign-up only while no user exists (server-side, `internalAdapter.countTotalUsers()`);
  `crm()` without `scope`; `authorize` = authenticated session.
- ADR-0004 Server-first: route loaders/mutations → `createServerFn` (+ zod `.validator`) → `auth.api.crm*` with
  forwarded request headers. Browser auth client only for sign-in/up/out.
- ADR-0005 Redact per official Start guide, `redact()` defaults.
- Further binding decisions D6–D13 in `.coordination/DECISIONS.md` (CSRF middleware, srvx prod server,
  search sanitizing, error-status mapping, trusted IP header).

## 3. Implemented functionality
Auth (first-run owner sign-up, sign-in/out, protected routes with safe redirect) · Dashboard (counts, open
pipeline value per currency, tasks open/overdue, contacts by stage, recent activity) · Contacts (search, stage
and company filters, cursor pagination, CRUD, lifecycle stage) · Companies (search, CRUD, related contacts and
deals) · Deals (pipeline board Qualification → Proposal → Negotiation → Won/Lost, stage moves with package
transition rules, amounts in minor units, contact links) · Activities (call, meeting, email, task; complete,
reopen, cancel, delete) · Notes · Tags · Timeline on contact, company and deal pages. Loading, empty, error and
not-found (real HTTP 404) states; responsive shell with mobile sheet; focus to first invalid field.

## 4. Exact versions
Node ≥ 22.13 (validated on 22.23.5), npm 10.9.9. @tanstack/react-start 1.170.0, @tanstack/react-router 1.170.46,
@tanstack/redact 0.3.1, better-auth 1.7.29, @gosiedigital/better-auth-crm 0.1.4, react / react-dom 19.3.1,
vite 8.4.1, @vitejs/plugin-react 6.3.1, shadcn 4.24.1 (preset `b27Gdxdw` → style base-rhea), @base-ui/react 1.9.0,
tailwindcss 4.3.5, srvx 1.0.8, zod 4.6.7, typescript 6.0.3, vitest 5.1.2, @playwright/test 1.63.0. All exact pins.

## 5. Better Auth + CRM integration
`betterAuth({ database: DatabaseSync, emailAndPassword, databaseHooks.user.create.before (owner guard),
advanced.ipAddress (trusted header), plugins: [crm({ companies, deals, activities, notes, tags,
lifecycle: { contact, deal }, authorize }), tanstackStartCookies()] })`. Search uses the package query model
(`crmQueryContacts` / `crmQueryCompanies`, `%`/`_`/`\` sanitized). Package `APIError` statuses are kept
(`setResponseStatus`) and shown as readable messages. Custom attributes, segments and webhooks not enabled.

## 6. Database and migrations
SQLite file (`DATABASE_PATH`, default `./data/solo-crm.db`, WAL, foreign keys on). `npm run db:migrate`
(Better Auth CLI) creates 16 tables (user, session, account, verification + 12 CRM tables), idempotent,
exits non-zero on failure (regression-tested). `migrations/schema.sql` equals the generated schema (tested).

## 7. Results (ORCHESTRA, merged integration tree, fresh `npm ci`)
npm ci: 0 vulnerabilities · typecheck ✅ · lint ✅ · prettier check ✅ · build ✅ ·
Vitest 62/62, 5 consecutive runs exit 0 · Playwright 10/10 against `npm start` (srvx) on a fresh DB.
Manual: unauthenticated `/dashboard` → 307 sign-in; `/api/auth/crm/*` → 401; second sign-up → 403; real browser
desktop + 375 px, 0 console errors; client bundle runs on Redact (no react-dom internals), no server code/secrets.

## 8. PRÜFER's independent review
Six documents in `.coordination/reviews/`: architecture review (00), round 1 REJECTED (01), round 2 approved
with conditions (02), round 3 verification incl. IP-forgery probes (03), final verdict **APPROVED** (04),
addendum for the final SHA 8f081e9: APPROVED unchanged, N2 withdrawn, optional low note O1 (05).
PRÜFER ran every check itself in clean clones, including CSRF replays, concurrent sign-ups and 10× test runs.

## 9. Issues discovered and resolved
Critical: R1 sign-up guard deadlock on node:sqlite. High: R2 CSRF trap with `src/start.ts`; F1 per-user scope +
open sign-up (multi-tenancy contrary to brief); F2 deals/tags/timeline missing. Medium: search 500 on `_`/`%`;
pnpm workspace and caret ranges; mobile sheet not closing; tests bypassing the app layer; flaky test exit code.
Low: control characters in redirect → 500; CRM 4xx surfaced as 500; shared rate-limit bucket; formatting; focus
on invalid fields. All fixed and verified. Process issue: cross-session message delays caused BUILDER's first
delivery to miss the decisions; resolved by rework. ORCHESTRA's own false positives (NODE_ENV, N2) were caught
and withdrawn.

## 10. Remaining limitations
UTC-only display · dashboard counts cap at 1,000 (no count endpoint) · next/first pagination only · pickers
≤ 500 entries, board ≤ 100 deals per stage · ASCII-only case-insensitive search · in-memory rate limiter · no
email verification / password reset · PostgreSQL untested · node:sqlite ExperimentalWarning · server bundle
~1.8 MB (noExternal) · single-node deployment.

## 11. Local installation
```sh
cd apps/solo-crm
cp .env.example .env            # set BETTER_AUTH_SECRET (openssl rand -base64 32)
npm ci
npm run db:migrate
npm run dev                     # http://localhost:3000 → first visit creates the owner
# production
npm run build && npm start
```

## 12. Recommended next example
**Team CRM (multi-tenant via Better Auth organizations):** `organization()` + `crm({ scope:
crmOrganizationScope() })`, role-based `authorize` (admin / sales rep: own records via list constraints),
invitations, PostgreSQL. It reuses this app's patterns while exercising the package's scope and
authorization model — the natural contrast to the solo architecture.

# 04 — Final verdict: Solo CRM (`6cc0a71`)

Reviewer: PRÜFER · Date: 2026-12-05
Reviewed: `claude/peaceful-hawking-a3jl4p` @ `6cc0a71916d5ca0a9fc78d02be792de556414807`.
Earlier rounds: `00-architecture-review.md`, `01-implementation-review-23040c6.md`, `02-implementation-review-ed01d37.md`,
`03-verification-1ff9f71.md`.

## 1. Overall verdict: **APPROVED**

No Critical, High, Medium or Low finding is unresolved. Every finding from the four review rounds (R1–R8, F1–F12, N1)
is fixed and verified individually, at runtime where applicable.

## 2. Scope of this round

`git diff --stat 1ff9f71 6cc0a71` covers 4 files, and **no application code changed**:

| File | Change |
|---|---|
| `apps/solo-crm/tests/app-layer.test.ts` | N1 fix: the three `crmGet*` calls became thunks (`() => auth.api…`, `await crmError(call())`) |
| `apps/solo-crm/README.md`, `apps/solo-crm/.env.example` | `TRUSTED_IP_HEADER` must be a header the proxy **overwrites**, never one it appends to (e.g. `x-forwarded-for`), with the reason stated |
| `.coordination/handoffs/builder-01.md` | handoff note |

The runtime verification of `1ff9f71` (round 3, incl. §3a F8 forgery probes) therefore carries over unchanged. I
scanned the other test files for the same eager-promise pattern and found no other occurrence.

## 3. Test results (run by me on `6cc0a71`, clean clone, `npm ci`)

| Check | Result |
|---|---|
| `npm ci` | ✅ exit 0, exact pins |
| `npm run typecheck` / `lint` / `check` / `build` | ✅ all exit 0 |
| `npx vitest run` (full suite) **× 10** | ✅ exit codes `0 0 0 0 0 0 0 0 0 0`; 59/59 every run |
| `npx vitest run tests/app-layer.test.ts` **× 10** | ✅ exit codes `0 0 0 0 0 0 0 0 0 0` |
| Unhandled rejections in those 20 runs | ✅ none |
| `npm run test:e2e` (prod build + srvx, fresh `data/e2e.db`) | ✅ 10/10 |

## 4. Findings by severity: final status

| Severity | Findings | Status |
|---|---|---|
| Critical | R1 (sign-up guard deadlock on node:sqlite) | ✅ fixed: `internalAdapter.countTotalUsers()`, tested with timeouts and concurrency |
| High | R2 (CSRF), F1 (open multi-user sign-up / per-user scope), F2 (deals, tags, timeline missing) | ✅ fixed and verified at runtime |
| Medium | R3–R6, F3 (search), F4 (npm/pins), F5 (mobile sheet), F12 (test quality), N1 (flaky test) | ✅ fixed |
| Low | R7, R8, F6 (redirect 500), F7 (error statuses), F8 (rate-limit bucket), F9 (Prettier), F10 (focus), F11 (branch base, merged; accepted by ORCHESTRA) | ✅ fixed / accepted |

## 5. Security assessment

- **Single owner.** Enforced server-side and race-free. A second sign-up via direct POST returns 403, and concurrent
  sign-ups leave exactly 1 user.
- **Single tenant.** `crm()` has no `scope`.
- **Unauthenticated access.**
  - Pages redirect to sign-in.
  - Server functions return 401.
  - `/api/auth/crm/*` returns 401.
- **CSRF.** A server-function call from another site, or with a foreign `Origin`, is rejected with 403, and nothing
  is written.
- **Redirects.** No open redirect. Control-character payloads fall back to `/dashboard`.
- **Rate limiting.** Buckets are keyed by the real connection address, and forged IP headers can't change which
  bucket a request lands in (§3a of round 3).
- **Startup checks.** The server refuses to start with a weak secret, a malformed URL or an invalid IP header name.
- **Browser bundle.** No server code, and no secret value.

## 6. Framework integration assessment

The Redact config matches the official Start guide: `ssr.noExternal: true`, Start → React → Redact. In the
production build, in Chromium, these all work:
- Hydration and direct loads.
- Refresh and client navigation.
- Forms.
- Base UI dialog, menu, select and sheet.
- The 375px layout.

## 7. Better Auth and CRM integration assessment

- **Package and versions.** `@gosiedigital/better-auth-crm@0.1.4` on `better-auth@1.7.29`, with
  `tanstackStartCookies()` as the last plugin.
- **Data flow.** The app uses 36 `auth.api.crm*` endpoints, all server-side with forwarded headers.
- **Package rules.** Transitions, final stages, tag uniqueness and cascade behaviour come from the package and are
  shown to the user, not reimplemented.

## 8. Database and migration assessment

`node:sqlite`, with migrations through the Better Auth CLI. A fresh database gets 16 tables, a re-run is a no-op, and
the committed `schema.sql` is checked by a test. There are no manual SQL steps.

## 9. UI/UX assessment

The shadcn preset `b27Gdxdw` (`base-rhea`) is applied, and loading, empty, error and not-found states exist. The
dashboard numbers match the database. Forms have labels, mark invalid fields with `aria-invalid`, and move focus to
the first invalid field. The mobile sheet closes after navigation.

## 10. Remaining risks (accepted, documented in the app README)

- **Postgres.** Documented but untested; only SQLite is tested.
- **Rate limiter.** In memory, so it resets on restart; single node only.
- **`TRUSTED_IP_HEADER`.** Safe only behind a proxy that overwrites the header. The README now says so explicitly.
- **Times.** Shown in UTC only.
- **Lists and counts.** Pagination is next-only, and dashboard counts are capped at 1,000. Both are disclosed
  trade-offs.
- **Password reset.** No email verification and no password reset (out of scope).

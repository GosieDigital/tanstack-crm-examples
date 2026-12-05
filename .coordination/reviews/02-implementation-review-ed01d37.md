# 02 — Implementation review, round 2 (`ed01d37`)

Reviewer: PRÜFER · Date: 2026-12-05
Reviewed: `claude/peaceful-hawking-a3jl4p` @ `ed01d37` (merges `ccc66ac`), in a **fresh clean clone** with a fresh
`npm ci`. Handoff: `.coordination/handoffs/builder-01.md`.

## 1. Verdict: **APPROVED WITH CONDITIONS**

No Critical, High or Medium finding remains. Both round-1 Highs are fixed and verified at runtime:
- **F1:** the single owner, enforced server-side.
- **F2:** deals, tags and timeline.

Four Low findings remain open: F6, F7, F8 and F10. All are already in REWORK-2. Each must be fixed, or ORCHESTRA must
accept it with a documented reason. Once that is done, the verdict becomes APPROVED, and I will re-verify the
REWORK-2 SHA.

## 2. Checks I ran (clean clone, Node 22.23.5, npm 10.9.9)

| Check | Result |
|---|---|
| `npm ci` (standalone, in `apps/solo-crm`) | ✅ 504 packages, 0 vulnerabilities, no warnings; no root workspace; **every dependency pinned exactly** (scripted check: 0 non-exact specifiers) |
| `npm run typecheck` / `lint` / `check` (Prettier) | ✅ / ✅ / ✅ |
| `npm test` | ✅ 3 files, 39/39 |
| `npm run build` | ✅ |
| `npm run test:e2e` (prod build + srvx, fresh `data/e2e.db`) | ✅ **9/9** |
| `npm start` with `BETTER_AUTH_SECRET=short` | ✅ exits at startup: "Invalid server environment … BETTER_AUTH_SECRET must be at least 32 characters" (R4) |
| `db:migrate` on a fresh file / re-run | ✅ 16 tables (4 Better Auth + 12 CRM) / "No migrations needed" |
| Client bundle | ✅ none of `DatabaseSync`, `node:sqlite`, `better-auth-crm`, `crmTrackActivity`, `internalAdapter`, `PRAGMA`. Rebuilt with a marker secret: the value is absent from `dist/client` **and** from `dist/server`, so it is read at runtime |

## 3. Round-1 findings, re-verified individually

| ID | Status | Evidence (prod build unless noted) |
|---|---|---|
| F1 single owner (High) | ✅ **Fixed** | `create-auth.ts:42–60` uses the `internalAdapter.countTotalUsers()` guard inside `databaseHooks.user.create.before`; `:65–73` `crm()` has no `scope`; `authorize` comment links ADR-0003. A direct `POST /api/auth/sign-up/email` for a second account → **403** "Sign-up is closed: this CRM already has an owner."; `user` table = 1. **5 concurrent first sign-ups over HTTP, 3 runs:** each run one 200, the rest 403/429 (rate limit), **exactly 1 user every run**. `/` → `/sign-up` while empty, `/sign-in` afterwards. |
| F2 deals/tags/timeline (High) | ✅ **Fixed** | `crm-config.ts:11–63`: `deals`, `tags`, `sales` pipeline with won/lost final outcomes. Browser: deal created; board shows it per stage with totals; moved to Won; moving the closed deal shows the package error "This lifecycle transition is not allowed"; tag `vip` added and persists across reload; deal timeline shows "Stage changed from Qualification to Won · Deal won · Deal created", newest first; "New deal" from a contact links it (1 `crmDealContact` row); EUR amount 2,500.50 stored as `250050` minor units and shown as €2,500.50. |
| F3 search `%_\` (Med) | ✅ **Fixed** | `src/lib/search.ts` + `crm.server.ts:37–44`. UI search `first_last` → finds the contact; `100%` → "No matching contacts" (no error); `a\b`, `%%` → no error. Unit- and e2e-tested. |
| F4 npm / pins (Med) | ✅ **Fixed** | Standalone npm app with its own `package-lock.json`; root has no `package.json`/workspace; all exact pins. |
| F5 mobile sheet (Med) | ✅ **Fixed** | 375px: the sheet closes after navigating to `/deals`; no horizontal overflow; e2e test 7. |
| F6 `safeRedirect` control chars (Low) | ❌ **Open** | `src/lib/safe-redirect.ts:5–16` is unchanged. Signed in, `GET /sign-in?redirect=/%09/evil.com` → **500** (also `%0a`). Still not an open redirect. |
| F7 error status (Low) | ❌ **Open**, and the cause is now clarified (see §4) | Validation and CRM errors from server fns return HTTP **200** with the error in the body. |
| F8 rate-limit shared bucket (Low) | ⚠️ **Documented only** | `README.md:164–172` explains the proxy setup and `advanced.ipAddress.ipAddressHeaders`, but it requires a code edit and there is no env var. Acceptable if ORCHESTRA accepts it, but the lock-out consequence should be stated in one sentence. |
| F9 Prettier (Low) | ✅ **Fixed** | `npm run check` passes. |
| F10 focus first invalid field (Low) | ❌ **Open** | An empty contact-form submit sets `aria-invalid` on the field (1 element) but focus stays on the submit `BUTTON`. |
| F11 branch base (Low) | ✅ **Fixed** | `44cf268` merges the architecture branch (`ccc66ac`); ADRs ship with the app. |
| F12 test quality (Med) | ✅ **Mostly fixed** | New tests: sequential and concurrent sign-up with timeouts, sanitized search, pipeline/won final, tags conflict, cascade rules, env fail-fast; e2e: cross-site server-fn → 403, no cookie → 401, client-asset scan, 375px, restart persistence. **Remaining gap:** no `safeRedirect` case for `\t`/`\n` (goes with F6). |

ORCHESTRA's REWORK-2 list is **confirmed** for F6, F8, F10 and the F12 remainder. For F7, see the correction below.
I did not reproduce "loaders → notFound()" as a separate defect: an unknown or deleted id renders "Contact not found"
correctly, both on direct load and after deletion.

## 4. Answers to ORCHESTRA's questions

**Deviation #1 ("Start 1.170 serializes server-fn errors with HTTP 200; only a thrown Response keeps its status"):
partly TRUE, partly FALSE.**
- TRUE: a thrown `Error` (even with a `.status` property) is serialized with **200**. This applies to the app's
  `CrmActionError` and zod validation errors.
- FALSE: there *is* a supported way. `setResponseStatus(code)` from `@tanstack/react-start/server`, called before
  throwing, is honoured for serialized server-function responses. Only bodyless statuses (204/304) are ignored, and
  for those Start warns in dev.
  - Source: `start-server-core/dist/esm/internal-request-response.js:218–225` (`getHelperStatus`) and `:296–312`
    (`resolveErrorStatus`: `helperStatus ?? errorStatus ?? 500`).
- **Empirical proof** (same Start 1.170.0, prod build, Chromium), four server functions:

  | Variant | HTTP status | Client behaviour |
  |---|---|---|
  | throw `Error` with `.status = 422` | **200** | rethrows |
  | `setResponseStatus(422)`, then throw | **422** | still **rethrows the error with its message** |
  | `setResponseStatus(422)`, then return | **422** | value returned |
  | plain throw | **200** | rethrows |

- **F7 fix** (one line): in `crmCall` (`src/server/crm.server.ts:34–50`), call
  `setResponseStatus(error.statusCode)` before throwing `CrmActionError`. Do the same for validation failures if
  wanted. The UI is unaffected, because the client still rethrows.

**Deviation #5 (env-var NAME in `dist/client`): TRUE, not a defect.** The only match is
`get BETTER_AUTH_SECRET(){return c("BETTER_AUTH_SECRET")}` in `auth-client-*.js`. It is Better Auth core's env
reader, and in the browser it resolves to `{}[name]`, which is `undefined`. A marker-secret rebuild shows the value
is in neither bundle.

## 5. Security assessment

| Area | Result |
|---|---|
| Sign-up / tenancy | ✅ single owner, server-enforced, race-free on SQLite; no `scope` |
| Unauthenticated | ✅ pages redirect; server fns → **401** (thrown `Response`); `/api/auth/crm/*` → 401 |
| CSRF (server fns) | ✅ replay of a captured `createCompany` with the owner's cookie: same-origin 200; `Sec-Fetch-Site: cross-site` **403**; foreign `Origin` **403**; DB shows only the legitimate rows |
| Secrets / boundary | ✅ see §2; `auth`/db/env only in `*.server.ts` |
| Fail-fast config | ✅ weak secret / bad URL stop startup (`src/server.ts` → `env.server.ts`) |
| Redirects | ✅ no open redirect; ❌ F6 500 |
| Rate limiting | ⚠️ F8 |

## 6. Framework, CRM and DB assessment

- **Redact.** `vite.config.ts:20–23` has `ssr.noExternal: true` and plugins `[tailwindcss(), tanstackStart(),
  viteReact(), redact()]`, which is correct. In the prod build, in Chromium: hydration (`data-app-ready`), direct
  loads, refresh, client navigation, Base UI Select (stage and currency pickers), Dialog and Sheet all work, with
  0 page errors across all my runs.
- **CRM.** 36 `auth.api.crm*` endpoints, all called server-side with forwarded headers. Package rules (final stages,
  transitions, tag uniqueness, cascade behaviour) are surfaced, not reimplemented.
- **DB.** 16 tables, migrations idempotent, schema snapshot asserted in tests. No seed script (deviation #4):
  acceptable, since the README has no fake-data claims.

## 7. UI/UX

- **Dashboard.** It matches the database exactly:
  - contacts 1, companies 2
  - open deals 1 (won excluded), open pipeline value €2,500.50
  - open and overdue tasks 0
  - stage distribution correct
- **States.** Empty states ("No deals" per stage), not-found states and loading states are present.
- **375px.** The layout is OK.
- **Remaining a11y gap.** F10.

## 8. Remaining risks

- **Postgres.** Documented but untested.
- **Error statuses.** Server-fn errors return 200 until F7 is fixed, which hides user errors from HTTP monitoring.
- **Rate limiting.** The in-memory limiter needs an IP header behind a proxy (F8).

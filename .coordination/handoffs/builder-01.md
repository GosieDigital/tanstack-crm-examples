# BUILDER handoff 01: Solo CRM (`apps/solo-crm`)

**Revision 2 (REWORK-2).** This revision adds §8 with an "F-id → fix → test" table for PRÜFER's findings
F1–F12 (`reviews/01-implementation-review-23040c6.md`) and updates §5 and §6. The integration branch was
merged again (`012ca2f`) to pick up D8 and D9.

- **Branch:** `claude/peaceful-hawking-a3jl4p`
- **Scope:** BUILDER owns `apps/solo-crm/**` and this file (ADR-0001). ORCHESTRA's root files, `docs/` and the
  rest of `.coordination/` were merged unchanged (merge commit `44cf268`); BUILDER did not edit them.

The app README (`apps/solo-crm/README.md`) is the user-facing documentation. This file is for ORCHESTRA and PRÜFER.

## 1. Exact versions (`apps/solo-crm/package.json`, all pinned, `package-lock.json` committed)

| Package | Version | Package | Version |
| --- | --- | --- | --- |
| `@tanstack/react-start` | 1.170.0 | `better-auth` | 1.7.29 |
| `@tanstack/react-router` | 1.170.46 | `auth` (Better Auth CLI, dev) | 1.7.29 |
| `@tanstack/router-cli` (dev) | 1.168.1 | `@gosiedigital/better-auth-crm` | 0.1.4 |
| `@tanstack/redact` (dev) | 0.3.1 | `srvx` | 1.0.8 |
| `vite` (dev) | 8.4.1 | `zod` | 4.6.7 |
| `@vitejs/plugin-react` (dev) | 6.3.1 | `react`, `react-dom` | 19.3.1 |
| `@base-ui/react` | 1.9.0 | `shadcn` | 4.24.1 |
| `tailwindcss`, `@tailwindcss/vite` | 4.3.5 | `typescript` (dev) | 6.0.3 |
| `vitest` (dev) | 5.1.2 | `@playwright/test` (dev) | 1.63.0 |
| `eslint` (dev) | 10.16.0 | `@tanstack/eslint-config` (dev) | 0.5.0 |
| `prettier` (dev) | 3.10.2 | `@types/node` (dev) | 22.20.7 |

Other settings:

- `engines.node`: `>=22.13`.
- `.nvmrc`: `22`.
- Node used for the runs below: v22.23.5, npm 10.9.9.

## 2. Features per screen

| Route | Content |
| --- | --- |
| `/` | Redirects to `/dashboard` (signed in), `/sign-up` (no user yet) or `/sign-in`. |
| `/sign-up` | First run: "Create the owner account" (name, email, password ≥ 8). Afterwards: "Sign-up is closed" plus "Go to sign in". |
| `/sign-in` | Email and password. Supports `?redirect=` (same-site only). Shows the sign-up link only while sign-up is open. |
| App shell (`_app`) | Server-side session guard; collapsible sidebar (Dashboard, Contacts, Companies, Deals, Activities); header; user menu with sign-out. On mobile the sidebar is a sheet that closes after navigation. |
| `/dashboard` | 6 stat cards (contacts, companies, open deals, open pipeline value per currency, open tasks, overdue tasks), contacts by stage, recent contacts, upcoming tasks, recent activity. Real data only. |
| `/contacts` | Search (name, email, job title, phone; sanitized), filter by stage and company, cursor pagination, empty and error states. |
| `/contacts/new`, `/contacts/$id/edit` | Form with Zod validation on client and server; stage and company pickers. |
| `/contacts/$id` | Details, Tags, Deals (with "New deal"), Activities, Notes, Timeline. Delete through a confirm dialog. |
| `/companies` (+ new, edit) | Search (name, domain, industry), CRUD. |
| `/companies/$id` | Details, Contacts, Tags, Deals, Activities, Notes, Timeline. Delete detaches contacts and deals. |
| `/deals` | Board with one region per stage (Qualification, Proposal, Negotiation, Won, Lost), per-stage totals, search by name. |
| `/deals/new`, `/deals/$id/edit` | Name, amount, currency (USD, EUR, GBP, CHF), expected close date, company. "New deal" from a contact links that contact. |
| `/deals/$id` | Details; Pipeline ("Move to" + "Move deal", which shows the CRM's error for a closed deal); Tags; Contacts (link and unlink); Notes; Timeline. |
| `/activities` | Log call, meeting or email; create a task with a due date; complete, reopen, cancel, delete; filter by type or open tasks. |

Loading states use the route pending UI and disabled buttons with spinners. Errors use the route error boundaries
and toasts. A `data-app-ready` attribute on `<html>` is set after hydration.

## 3. CRM APIs used (server only, `auth.api.*` with forwarded request headers, ADR-0004)

| Area | APIs |
| --- | --- |
| Contacts | `crmCreateContact`, `crmGetContact`, `crmListContacts`, `crmUpdateContact`, `crmDeleteContact`, `crmQueryContacts` |
| Companies | `crmCreateCompany`, `crmGetCompany`, `crmListCompanies`, `crmUpdateCompany`, `crmDeleteCompany`, `crmQueryCompanies` |
| Deals | `crmCreateDeal`, `crmGetDeal`, `crmListDeals`, `crmUpdateDeal`, `crmDeleteDeal`, `crmQueryDeals`, `crmMoveDealStage`, `crmLinkDealContact`, `crmUnlinkDealContact`, `crmListContactDeals`, `crmListDealContacts` |
| Activities | `crmCreateActivity`, `crmListActivities`, `crmUpdateActivity`, `crmDeleteActivity` |
| Notes | `crmCreateNote`, `crmListNotes`, `crmDeleteNote` |
| Tags | `crmCreateTag`, `crmListTags`, `crmAssignTag`, `crmUnassignTag`, `crmListRecordTags` |
| Timeline | `crmListTimeline` |

Configuration (`src/lib/create-auth.ts`, `src/lib/crm-config.ts`):

- **Plugin call.** `crm({ companies, deals, activities, notes, tags: true, lifecycle: { models }, authorize })`.
  It has no `scope`, webhooks, segments or custom attributes.
- **`authorize`.** `({ session }) => Boolean(session.user.id)`, with a comment that links ADR-0003.
- **Plugin order.** `tanstackStartCookies()` is the last plugin.

## 4. Review findings R1–R8 (D7): where each is implemented and tested

| # | Implementation | Test |
| --- | --- | --- |
| R1 | `databaseHooks.user.create.before` in `create-auth.ts`. It throws 403 when there is no `ctx` or when `ctx.context.internalAdapter.countTotalUsers() > 0`. The page state uses the same count (`getSignUpOpen`). | Vitest: sequential (HTTP 200 → 403, server API → 403) and concurrent (`[200,403,403]`, 1 user), both under `withTimeout`. e2e: the UI shows the closed state; a direct POST returns 403. |
| R2 | `src/start.ts`: `createCsrfMiddleware({ filter: handlerType === "serverFn" })`. All mutations use `createServerFn({ method: "POST" })`. | e2e test 3: a recorded server-function call is replayed. Same origin → 200; `Sec-Fetch-Site: cross-site` → 403; foreign `Origin` → 403; no cookie → 401. |
| R3 | `src/lib/search.ts` `toSearchTerm` (longest segment between `%`, `_`, `\`). `crmCall` maps `INVALID_QUERY` to "This search can't be run. Try other words." | Vitest: the raw `first_last` gives `INVALID_QUERY`; the sanitized term finds the record; `ada`/`ADA`. e2e: searching `first_last` in the UI finds the contact and shows no error. |
| R4 | `start` sets `NODE_ENV=production`. `src/server.ts` imports `env.server.ts` first; Zod requires a secret of at least 32 characters. | Unit tests of `parseServerEnv`. Checked by hand: `npm start` with a short secret exits at startup with "Invalid server environment … BETTER_AUTH_SECRET …". |
| R5 | `"start": "NODE_ENV=production srvx serve --prod --entry ./dist/server/server.js --static=../client"`, with `srvx` 1.0.8 pinned. | e2e runs against exactly this script. |
| R6 | `BETTER_AUTH_URL` must be an `http(s)` origin and is normalized. The README documents reverse proxies, `ipAddressHeaders` and the public origin. | Unit tests: a path, another scheme or a missing value are rejected. |
| R7 | Comment on `authorize` that links ADR-0003. | Review the code. |
| R8 | `engines.node >=22.13`, `.nvmrc`, and the ExperimentalWarning documented in the README (Database section). | Review the files. |

## 5. Deviations from the plan, with reasons

1. **Withdrawn: "server errors arrive with HTTP 200".** That claim in revision 1 was wrong. It came from a
   replay that lacked Start's `x-tsr-serverfn` header.
   - Start 1.170 does apply `setResponseStatus` with an error status to serialized server-function replies,
     and the client still decodes the error body.
   - `crmCall` now sets the CRM's status: 404, 400, 409 and so on.
   - Unauthenticated calls get 401 (a thrown Response from the auth middleware).
   - Only unexpected errors give 500.
   - See F7 in §8.
2. **Custom server entry, `src/server.ts`.** It uses `createServerEntry` from Start. The entry does two things:
   - It validates the environment when the process starts (R4), not on the first request.
   - It sets the trusted client-IP header (F8).

   It builds a new `Request` from the parts of the incoming one, because srvx's lightweight request class
   cannot be passed to `new Request(request, init)`. The e2e suite runs through this path.
3. **shadcn scaffolding.** It was done with `shadcn init` and the preset `b27Gdxdw`, not with
   `create --no-monorepo`. The result is the same: `components.json` has style `base-rhea`, Remix Icon and neutral colors.
4. **No seed script.** The checklist says "seed uses `auth.api.*` only", but no seed was built, to keep the
   no-fake-data rule. The tests create their data through `auth.api.*` or through the UI.
5. **Client-bundle grep, name versus value.** The checklist greps `dist/client` for `BETTER_AUTH_SECRET`.
   - The name is present in `dist/client/assets/auth-client-*.js`. It comes from Better Auth's own env reader
     (`@better-auth/core`), which `better-auth/react` pulls in: a getter that reads `process.env` and yields
     `undefined` in the browser. No value is bundled.
   - The e2e test therefore checks the secret value. The other four strings (`DatabaseSync`, `node:sqlite`,
     `better-auth-crm`, `crmTrackActivity`) are checked by name and are absent.
   - I verified by hand that the 44-character `.env` secret is not in `dist/client`.
6. **Prettier.** The code is formatted with the repository's `.prettierrc`. `src/routeTree.gen.ts` is in
   `.prettierignore` because the router generator owns it.
7. **R4 wording.** `srvx serve --prod` already sets `NODE_ENV=production` (D9). The explicit
   `NODE_ENV=production` in the `start` script is kept, as allowed.
8. **Formatting changed 74 files.** The first version had not been formatted with `.prettierrc`, so formatting
   changed 74 files. The change is whitespace only. All checks were run again after it (section 6).

## 6. Command results (run from `apps/solo-crm` on 2026-12-05 after `rm -rf node_modules dist`, final code)

| Command | Result |
| --- | --- |
| `npm ci` | exit 0. Added 504 packages, 0 vulnerabilities, 0 warnings. |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0, no findings |
| `npm run check` (Prettier) | exit 0: "All matched files use Prettier code style!" |
| `npm test` | exit 0. 4 files, **59 tests passed**: `app-layer` 8, `crm-config` 12, `helpers-unit` 11, `schemas` 28. |
| `for i in $(seq 10); do npx vitest run \|\| break; done` (after N1) | **10/10 runs exit 0**, 59/59 each, no unhandled errors. |
| `npm run build` | exit 0 |
| `npm run test:e2e` | exit 0. **10 passed** (27.3 s) against the production build (`npm start`, srvx) on a fresh `data/e2e.db`. |
| `npm run db:migrate` (fresh file) | Creates 16 tables. A re-run is a no-op (Vitest asserts both). `migrations/schema.sql` equals `compileMigrations()` (asserted). |
| Manual F8 check | Production build, 5 sign-in attempts with a different forged `x-forwarded-for` and `x-solo-crm-client-ip` on each: `400 400 400 429 429`. No "could not determine a client IP" warning. |

The e2e tests cover the 10-step plan from the review:

| Plan step | e2e test |
| --- | --- |
| 1 | 1 |
| 2, 3 | 2 |
| 4 | 9 |
| 5, 6, 7 | 6, and 7 for pagination |
| 8 | 10: a second `npm start` on port 3101 against the same database |
| 9 | 1, 3 and 5 |
| 10 | 8 |

Test 4 is new: not-found pages and unsafe redirects.

Every e2e test fails on a browser console error. The workflow test also fails on any unexpected failed
response. The only failed responses it allows are:
- the 400 of the refused deal move;
- the 404 of the deleted contact's page.

## 7. Known gaps and limitations (also in the README)

- **Times.** All times are UTC.
- **Dashboard counts.** They stop at 1,000 and show "1,000+" above that, because the CRM API has no count endpoint.
  The open pipeline value then covers the first 1,000 open deals.
- **Pagination.** Next and First page only; the CRM returns no previous cursor.
- **Size limits.**
  - Pickers show at most 500 entries.
  - The board shows 100 deals per stage.
  - A deal shows 50 linked contacts.
- **Search.**
  - Case-insensitive for ASCII letters only (SQLite `LIKE`).
  - A term containing `%`, `_` or `\` is reduced to its longest segment.
- **Rate limiting.**
  - Better Auth's limiter is in memory, so it resets on restart.
  - Behind a reverse proxy, the operator must set `TRUSTED_IP_HEADER` (see F8). Otherwise every client
    shares the proxy's address.
  - The e2e tests reuse the owner's stored session to stay under 3 sign-ins per 10 s.
- **Not included.**
  - Email verification and password reset.
  - Custom attributes, segments and webhooks: ADR scope.
- **Postgres** is not tested; only SQLite.
- **`node:sqlite`** prints an ExperimentalWarning on start.
- **`src/components/ui/spinner.tsx`** has one type fix compared with the generated file.
- **Build size.** The server bundle `auth.server-*.js` is about 1.8 MB because of `ssr.noExternal: true`, which Redact requires.

## 8. Review findings F1–F12: F-id → fix → test

| F | Fix (where) | Test |
| --- | --- | --- |
| F1 | Single operator: `crm()` without `scope`; sign-up guard in `databaseHooks.user.create.before` using `internalAdapter.countTotalUsers()`; `DISABLE_SIGN_UP` removed; `/sign-up` shows "Sign-up is closed" plus a link once a user exists (`create-auth.ts`, `session.functions.ts`, `sign-up.tsx`). | Vitest `crm-config`: sequential 200 → 403 over HTTP and the server API; concurrent `[200,403,403]` leaves 1 user (with timeouts). e2e 2: UI closed state; direct POST `/api/auth/sign-up/email` → 403. |
| F2 | `deals`, `tags`, deal pipeline with won/lost, deal board, detail, edit and move pages, tags panel, timeline panel (contact, company, deal), dashboard open deals and pipeline value. | Vitest `crm-config` (deals, tags, timeline, company delete); e2e 6 (full workflow). |
| F3 | `toSearchTerm` (longest segment between `%`, `_`, `\`) in contact and company search; `INVALID_QUERY` → readable message. | Vitest `helpers-unit` (`first_last`, `100%`, `back\slash`, only special characters); `app-layer` (raw `first_last` → readable 400; sanitized terms run); e2e 6 searches `first_last`. |
| F4 | Standalone npm app with `package-lock.json`, exact pins, no root workspace files. | `npm ci` from a clean `node_modules` (§6). |
| F5 | `app-sidebar.tsx`: `setOpenMobile(false)` on pathname change. | e2e 8 (375px: the sheet closes after navigating; no horizontal scroll). |
| F6 | `safe-redirect.ts`: rejects anything not starting with a single `/`; rejects backslashes, whitespace and C0/C1 control characters anywhere; parses with `URL` and requires the same origin; excludes the auth pages. | Vitest `schemas` (18 cases: `\t`, `\n`, `\r\n`, NUL, space, `\\`, `//evil`, `/\evil`, `https://evil`, `javascript:`, `http:/evil`, empty…). e2e 4: signed-in `/sign-in?redirect=` with `%09`, `%0a`, `%5C`, `//evil`, `https://evil` → status < 400 and lands on `/dashboard`. |
| F7 | `server/crm-errors.ts` `mapCrmError` (pure) plus `crmCall` → `setResponseStatus(status)`: CRM 404 → `notFound()` with 404; 400/409/422 → `CrmActionError` with the CRM message and status; unexpected → 500. The tag-name 409 is resolved inside `crmCall`, so a reused tag never answers 409. | Vitest `app-layer`: real CRM errors → contact, company and deal 404 → `notFound()`; invalid deal transition → 400 "This lifecycle transition is not allowed"; duplicate tag → 409; unknown error → 500. e2e 4: direct load of an unknown contact, company or deal → HTTP 404 with the not-found page, never "Something went wrong". e2e 6: the refused move's server-function response is 400 and the message is shown. |
| F8 | `TRUSTED_IP_HEADER` env (optional, validated). `client-ip.server.ts` plus `server.ts`: without it, the socket's peer address goes into the private `x-solo-crm-client-ip` (any client value is dropped); `advanced.ipAddress.ipAddressHeaders` = that header, or `TRUSTED_IP_HEADER` behind a proxy. Documented in `.env.example` and the README. | Vitest `app-layer` (4 tests): forged header replaced by the peer; proxy mode passes the request unchanged; Better Auth configured with the right header; env parsing. Manual check in §6: forged headers still give 429 on the 4th attempt. |
| F9 | Prettier applied (`.prettierrc`); `src/routeTree.gen.ts` in `.prettierignore`. | `npm run check` (§6). |
| F10 | `focusFirstInvalid(form)` (`form-utils.ts`) after every failed submit in the contact, company, deal, activity, note, tag, move-stage, sign-in and sign-up forms. It focuses the first `aria-invalid` field, otherwise the form's error alert (`tabIndex={-1}`, `data-form-error`). The textareas got `aria-invalid`. Sign-in and sign-up also rely on native validation, which focuses the invalid field itself. | e2e 6: invalid email focuses Email; invalid domain focuses Domain; refused deal move focuses the alert. |
| F11 | Branch now contains the integration branch, merged (`44cf268`, `012ca2f`), so the ADRs ship with the app. I merged rather than force-pushing a rebuilt history; the resulting tree is the same. | `git log` |
| F12 | Tests of the app's own code, listed below. | (1) `toSearchTerm` → `helpers-unit` "drops the characters…" plus `app-layer` "rejected search term". (2) `safeRedirect` → `schemas` "safeRedirect" (control characters, `//evil`, `/\evil`, `https://evil`). (3) CSRF → e2e 3: a recorded `createContact` POST replayed with `Sec-Fetch-Site: cross-site` and with `Origin: https://evil.example` → 403 both times, and the CRM then holds exactly one probe contact (nothing written). GET replays: cross-site 403, anonymous 401. (4) Sign-up → `crm-config` "first sign-up…" and "concurrent…", e2e 2 direct POST → 403. (5) Error mapping → `app-layer` "CRM error mapping…" (4 tests) plus e2e 4 and e2e 6. |

### Round 3 condition (PRÜFER `03-implementation-review-1ff9f71.md`)

| ID | Fix | Verification |
| --- | --- | --- |
| N1 | `tests/app-layer.test.ts`: the three `crmGet*` calls are now thunks, started one at a time, so no rejected promise is left unhandled. The rest of the suite was checked: the only other `Promise.all` (concurrent sign-ups) resolves to HTTP responses and never rejects. | `npx vitest run` 10 times in a row: all exit 0. |
| Docs | README and `.env.example`: `TRUSTED_IP_HEADER` must name a header the proxy **overwrites**, never one it appends to (e.g. `x-forwarded-for`); otherwise clients can spoof it. | Review the docs. |

### ORCHESTRA final check N2 (`db:migrate` exit code)

**Finding: not reproducible. No migration wrapper was added; a regression test was added instead.**

The `auth@1.7.29` CLI's `fail()` (`node_modules/auth/dist/index.mjs:1265-1274`) prints the error and calls
`process.exit(1)` when the config can't be loaded.

| Run (from `apps/solo-crm` unless noted) | Exit |
| --- | --- |
| No environment at all (`env -i`), no `.env` | **1**, printing "Couldn't load your auth config … BETTER_AUTH_SECRET is not set" |
| Secret too short | **1** |
| Empty working directory, no environment | **1** |
| Valid environment | **0** |

**Why a run "without env" can exit 0.** The CLI loads `.env` from its working directory: `import "dotenv/config"`
plus its config loader. With the app's `.env` present, a run without exported variables uses that file and
migrates successfully, which is correct.

**Likely cause of the repro.** An exit status of 0 together with the error text has not reproduced here. It is
probably the status of a later command in a pipeline: with `npm run db:migrate | tail`, `$?` is `tail`'s
status. Please send the exact command if it reproduces without a pipe.

**Regression guard.** `tests/migrate-cli.test.ts` (3 tests) takes the `db:migrate` command from package.json
and runs it from an empty directory, so no `.env` can be found:
- missing environment → non-zero exit with "BETTER_AUTH_SECRET is not set";
- weak secret → non-zero exit;
- valid environment → exit 0, 16 tables, and a re-run also exits 0.

`db:generate` and `db:schema` use the same CLI and the same `fail()` path. The README (Migrations section)
documents how `.env` is loaded and the exit status.

**Results after this change:**
- typecheck, lint and check: clean;
- `npx vitest run` 10 times in a row: all exit 0, **62/62** tests in 5 files each;
- build: OK;
- e2e: **10/10**.

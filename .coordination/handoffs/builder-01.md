# BUILDER handoff 01: Solo CRM (`apps/solo-crm`)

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

1. **Server errors other than 401 arrive with HTTP 200.**
   - TanStack Start 1.170 serializes errors thrown in a server function into the response body with status 200.
   - `setResponseStatus` and an Error's `status` property have no effect on this.
   - Only a thrown `Response` keeps its status. The auth middleware therefore throws
     `Response.json({ message }, { status: 401 })`, so the "every server fn → 401" requirement holds.
   - CRM errors such as `INVALID_TRANSITION` reach the UI as readable messages, but with status 200.
   - The e2e test does not assert a 4xx status for them.
2. **Custom server entry, `src/server.ts`.** It uses `createServerEntry` from Start, so the environment is validated
   when the process starts (R4) and not on the first request.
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
7. **Formatting changed 74 files.** The first version had not been formatted with `.prettierrc`, so formatting
   changed 74 files. The change is whitespace only. All checks were run again after it (section 6).

## 6. Command results (run from `apps/solo-crm` on 2026-12-05, after the final change)

| Command | Result |
| --- | --- |
| `npm ci` | exit 0. Added 504 packages, 0 vulnerabilities, no warnings. |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0, no findings |
| `npm run check` (Prettier) | exit 0: "All matched files use Prettier code style!" |
| `npm test` | exit 0. 3 files, **39 tests passed** (`crm-config.test.ts` 12, `helpers-unit.test.ts`, `schemas.test.ts`). |
| `npm run build` | exit 0 |
| `npm run test:e2e` | exit 0. **9 passed** (21.8 s) against the production build on a fresh `data/e2e.db`. |
| `npm run db:migrate` (fresh file) | Creates 16 tables. A re-run is a no-op (Vitest asserts both). `migrations/schema.sql` equals `compileMigrations()` (asserted). |

The e2e tests cover the 10-step plan from the review:

| Plan step | e2e test |
| --- | --- |
| 1 | 1 |
| 2, 3 | 2 |
| 4 | 8 |
| 5, 6, 7 | 5, and 6 for pagination |
| 8 | 9: a second `npm start` on port 3101 against the same database |
| 9 | 1, 3 and 4 |
| 10 | 7 |

Every e2e test fails on a browser console error. The workflow test also fails on an unexpected failed response.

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
  - Without a trusted client-IP header, all clients share one bucket. The README documents the proxy setup.
  - The e2e tests reuse the owner's stored session to stay under 3 sign-ins per 10 s.
- **Errors return HTTP 200.** See deviation 1.
- **Not included.**
  - Email verification and password reset.
  - Custom attributes, segments and webhooks: ADR scope.
- **Postgres** is not tested; only SQLite.
- **`node:sqlite`** prints an ExperimentalWarning on start.
- **`src/components/ui/spinner.tsx`** has one type fix compared with the generated file.
- **Build size.** The server bundle `auth.server-*.js` is about 1.8 MB because of `ssr.noExternal: true`, which Redact requires.

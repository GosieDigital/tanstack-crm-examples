# 01 — Implementation review (Phase 3, round 1)

Reviewer: PRÜFER · Date: 2026-12-05
Reviewed: `claude/peaceful-hawking-a3jl4p` @ `23040c6` (one commit; `apps/solo-crm`), in a **clean clone**.
Measured against: ARCHITECTURE.md, ADR-0001…0005 and D1–D7 on `claude/eloquent-meitner-gxh50d` @ `ccc66ac`.

## 1. Overall verdict: **REJECTED**

The engineering quality is high. Checks pass, the Redact integration is correct, CSRF holds, and per-user
data isolation is solid. But two **High** findings remain:

- **F1:** the binding solo-auth decision (ADR-0003, D3, D6) was replaced by an unapproved per-user multi-tenant
  design with open sign-up.
- **F2:** deals, tags and the timeline, which are required functionality, are missing. BUILDER's known-issues
  list does not mention this.

## 2. Review scope and method

Clean `git clone` → `pnpm install --frozen-lockfile` → `typecheck`, `lint`, `test`, `build`, `check` →
fresh-DB `db:migrate` plus a re-run → `pnpm start` (prod build, srvx) → curl security probes → Chromium (Playwright)
flows at desktop and 375px → BUILDER's `test:e2e:prod`. Source read for every security-relevant file.

## 3. Test results (all run by me)

| Check | Result |
|---|---|
| `pnpm install --frozen-lockfile` | ✅ 488 packages, no peer warnings |
| `pnpm typecheck` / `pnpm lint` | ✅ / ✅ (`src/components/ui/**` excluded from lint) |
| `pnpm test` (vitest) | ✅ 24/24 |
| `pnpm build` | ✅ |
| `pnpm check` (Prettier, the repo's own script) | ❌ 57 files unformatted (F9) |
| `db:migrate` on a fresh file | ✅ 9 tables (user, session, account, verification, crmContact, crmCompany, crmActivity, crmActivityRecord, crmNote) |
| `db:migrate` re-run | ✅ "No migrations needed" |
| `migrations/schema.sql` vs generator output | ✅ identical |
| `test:e2e:prod` (BUILDER's suite) | ✅ 3/3 |
| Client bundle grep for server code | ✅ clean; the only hit is the *name* `BETTER_AUTH_SECRET` in Better Auth's env helper, which reads `{}` in the browser |

## 4. Findings

### High

**F1 — High · Architecture/Security · Solo-auth decision not implemented; open multi-user sign-up**
- Where: `apps/solo-crm/src/lib/create-auth.ts:27` (`disableSignUp: process.env.DISABLE_SIGN_UP === "true"`),
  `:34–42` (`scope.resolve = session.user.id`, `isUserInScope`, `authorize: session.user.id === scope`),
  `.env.example:8` (`DISABLE_SIGN_UP=false`), `src/routes/sign-up.tsx:62`, `e2e/solo-crm.spec.ts:188`.
- What: ADR-0003, D3 and D6 (binding) require `crm()` **without `scope`**, and sign-up allowed **only while zero users
  exist**, enforced server-side with `internalAdapter.countTotalUsers()`. Instead, every user gets a private CRM scope
  and sign-up is open by default. This is exactly the "unnecessary multi-tenant complexity" the brief forbids. No
  ORCHESTRA decision authorizes the change.
- Why it matters: anyone who can reach a deployment can create accounts and use the server. AC5 ("second sign-up
  rejected server-side") fails. Closing sign-up depends on the operator remembering to flip an env var, and the
  default is open. The scope machinery (`isUserInScope`, scope-equality `authorize`) is extra surface area a solo
  example should not teach.
- Evidence (prod build): `POST /api/auth/sign-up/email` as `owner@x.io` → 200, then as `attacker@evil.io` → **200**;
  the `user` table holds 2 rows. Isolation itself holds: B's `contact/list` → `[]`, and B's `contact/get` on A's id → 404.
  So this is not a data leak.
- Fix: implement ADR-0003 as decided: no `scope`; `authorize: ({ session }) => Boolean(session?.user)`;
  `databaseHooks.user.create.before` with `ctx.context.internalAdapter.countTotalUsers() > 0` → `APIError("FORBIDDEN")`.
  Remove `DISABLE_SIGN_UP`. `/sign-up` redirects to `/sign-in` once a user exists. Replace the "users cannot see each
  other" e2e test with "second sign-up rejected (UI + direct POST)" plus the concurrent-sign-up integration test from R1.
  If BUILDER believes per-user tenancy is better, that is an ORCHESTRA decision to record first, not an
  implementation choice.

**F2 — High · Functionality · Deals, tags and timeline missing**
- Where: `src/lib/crm-config.ts:34–38` (`crmModules = { companies, activities, notes }`; no `deals`, no `tags`, no deal
  `lifecycle` model); no deal or tag routes in `src/routes/_app/`; no `crmListTimeline` call anywhere
  (`grep auth.api.crm` lists 19 endpoints, none for deals, tags or timeline).
- What: ARCHITECTURE "Solo CRM design" requires `crm({ companies, deals, activities, notes, tags, lifecycle })`, a deal
  pipeline with won/lost, a deals list (by stage) and detail with stage moves, tags, the contact timeline, and the
  dashboard's "open deals value". AC5 lists "tags, stage moves … timeline". None of this exists, and BUILDER's
  known-issues list does not disclose it.
- Fix: enable `deals: true, tags: true`. Add a `deal` lifecycle model with won/lost outcomes. Add deal server functions
  (`crmCreateDeal`, `crmListDeals`/`crmQueryDeals`, `crmGetDeal`, `crmUpdateDeal`, `crmMoveDealStage`,
  `crmDeleteDeal`, `crmLinkDealContact`) plus routes. Add tag assign/unassign on contacts, companies and deals, and a
  timeline panel (`crmListTimeline`). Surface invalid stage transitions as package errors. Extend e2e. Re-run
  `db:schema` (more tables).

### Medium

**F3 — Medium · Bug · Search fails for `_`, `%`, `\` (R3/D7 not implemented)**
- Where: `src/server/contacts.functions.ts:41–43` (raw `data.q` into `contains`); same pattern in `companies.functions.ts`
  (`crmQueryCompanies`).
- Evidence: create a contact with email `first_last@example.com`, then search `first_last` → the page shows "Something
  went wrong — The query is invalid: pattern values must not contain %, _ or \" with HTTP 500. `100%` and `a\b` behave
  the same. `jane`/`JANE` work.
- Fix: as specified in R3: split the term on `[%_\\]` and search the longest segment (or ignore those characters),
  never surface `INVALID_QUERY`. Add a unit test plus an e2e search for `first_last`.

**F4 — Medium · Architecture/Reproducibility · pnpm workspace and version ranges contrary to D1/ADR-0001 and AC1**
- Where: root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` (root); `apps/solo-crm/package.json:23–58`.
- What: D1 says "per-app npm lockfile, no monorepo tooling, a reader can copy one folder out". Instead there's a pnpm
  workspace with a root lockfile, so `apps/solo-crm` copied out has **no lockfile**. AC1 says "no ranges for framework
  deps", but the file has `@tanstack/react-router ^1.170.46`, `@tanstack/react-start ^1.170.0`, `react ^19.3.1`,
  `react-dom ^19.3.1`, `vite ^8`, `@vitejs/plugin-react ^6`, `srvx ^1.0.8` (R5 required it pinned), `zod`, `@base-ui/react`.
  The lockfile makes today's install deterministic, so this is Medium, not High.
- Fix: either follow D1 (npm, `apps/solo-crm/package-lock.json`, delete the root workspace) or get ORCHESTRA to amend
  D1 first. Pin exact versions of the TanStack packages, react, react-dom, vite, @vitejs/plugin-react, srvx and
  @tanstack/router-cli.

**F5 — Medium · UX · Mobile navigation sheet stays open after navigating (AC9)**
- Where: `src/components/app-sidebar.tsx:73–80` (menu `Link`s never call `setOpenMobile(false)`).
- Evidence: at 375px, open "Toggle Sidebar", tap "Contacts" → the URL changes to `/contacts`, but 2 s later the sheet
  still covers the page (screenshot taken). The user must close it by hand after every navigation.
- Fix: close the sheet on link click (`const { setOpenMobile } = useSidebar()`) or on location change. Add an e2e check.

### Low

**F6 — Low · Bug · `safeRedirect` accepts control characters → 500 on signed-in redirect**
- Where: `src/lib/safe-redirect.ts:7`; used in `sign-in.tsx`/`sign-up.tsx` `beforeLoad`.
- Evidence: signed-in `GET /sign-in?redirect=/%09/evil.com` (also `%0a`) → **500**. It is **not** an open redirect: after
  sign-in, the browser lands on `http://localhost:3000/evil.com` (verified in Chromium).
- Fix: reject values containing `[\u0000-\u001F\u007F\\]`, or parse with `new URL(value, "http://x")` and require
  `origin === "http://x"`. Add unit tests for `%09`, `%0a` and `\`.

**F7 — Low · Error handling · Expected CRM 4xx errors surface as HTTP 500**
- Where: `src/server/crm.server.ts:33–37`. `CrmActionError` keeps `status`, but the server-function response is 500
  (seen for `INVALID_QUERY`). Messages are package messages; no stack traces leaked.
- Fix: set the response status (`setResponseStatus(error.status)`) or return a typed result, so logs and monitoring do
  not count user input errors as server errors.

**F8 — Low · Ops · Rate limiting uses one shared bucket without a proxy IP header**
- Evidence: prod log "Rate limiting could not determine a client IP … single shared per-path bucket". Without a proxy,
  anyone hammering `/api/auth/sign-in/email` throttles the owner's own sign-in. README documents the config.
- Fix: accepted as documented if the README states the lock-out consequence, or default `advanced.ipAddress` sensibly.

**F9 — Low · Code quality · The repo's own format check fails**
- `pnpm check` → "Code style issues found in 57 files". Run `pnpm format`, and add `check` to the documented checks.

**F10 — Low · Accessibility · Focus is not moved to the first invalid field on submit**
- Evidence: an empty contact form submit shows "Enter at least a first name, last name or email", but
  `document.activeElement` stays on the button. Fix: focus the first `aria-invalid` field.

**F11 — Low · Process · Branch is not based on the architecture branch**
- `23040c6` is a root commit with no `.coordination/` or `docs/decisions/`. Rebase it onto `claude/eloquent-meitner-gxh50d`
  so the ADRs ship with the app they govern.

### Optional improvements (not defects)
- Dashboard counts walk list endpoints, capped at 1,000. This is fine for solo use and documented.
- Next-only pagination and UTC-only datetimes are disclosed trade-offs. Acceptable, but showing the user's local time
  zone would be friendlier.

## 5. Security assessment

| Area | Result |
|---|---|
| Unauthenticated access | ✅ every `_app` route 307 → `/sign-in?redirect=…` on direct load; `/api/auth/crm/*` → 401; server fns redirect |
| CSRF on server functions | ✅ `src/start.ts` adds `createCsrfMiddleware` (D7-compliant). Replay of `createContact` with the owner's cookie: same-origin 200; same-site, cross-site, foreign Origin and `text/plain` all **403**; DB confirms no write |
| Cross-user data access | ✅ isolated (but see F1: there should be only one user) |
| Secrets in client bundle | ✅ none |
| Server/client boundary | ✅ `auth`/db only in `*.server.ts`; `authClient` only for sign-in/up/out; no `authClient.crm.*` |
| Input validation | ✅ zod `.validator` on every server fn; ❌ search sanitizing (F3) |
| Open redirect | ✅ none (F6 is only a 500) |
| Sign-up control | ❌ F1 |

## 6. Framework integration assessment

`vite.config.ts:17–20`: `ssr.noExternal: true`; plugins `[tailwindcss(), tanstackStart(), viteReact(), redact()]`.
Start → React → Redact order is correct, `redact()` has no options (ADR-0005), and Tailwind first is harmless.
`tanstackStartCookies()` is last (`create-auth.ts:46`). `srvx serve --prod` sets `NODE_ENV=production` (R4 ✅). The prod
build works in Chromium: SSR, hydration, navigation, forms and Base UI select/sheet, with no unexpected console errors.

## 7. Better Auth and CRM integration assessment

The package is installed (0.1.4, better-auth 1.7.29), registered, and used through `auth.api.crm*` with forwarded
headers. No CRM logic is reimplemented, and package errors are surfaced. The issues are the configuration (F1) and
the missing modules (F2).

## 8. Database and migration assessment

`node:sqlite` with `foreign_keys=ON` and WAL. Migrations go through the official Better Auth CLI (`auth@1.7.29`, the
Better Auth CLI package, verified on npm), are idempotent, and match the committed `schema.sql`. No manual SQL. The
schema must be regenerated after F2.

## 9. UI/UX assessment

The preset is correct (`components.json` style `base-rhea`, remixicon, neutral). Pending, empty, error and not-found
states exist; the unknown contact shows "Contact not found". There's no horizontal overflow at 375px. Form controls are
labelled (the only "unlabelled" inputs are Base UI's visually hidden mirrors). Issues: F5, F10.

## 10. Remaining risks after fixes

The F2 surface area (deals, tags) needs the same CSRF, validation and e2e treatment. Re-verify F1 with concurrent
sign-ups. Postgres is documented but untested; state that clearly or remove it.

## Required for approval

F1 and F2 fixed. F3, F4 and F5 fixed, or explicitly accepted by ORCHESTRA with a reason. Low findings fixed or accepted.
I will re-verify each finding individually on the new SHA and re-run the full check list.

## Addendum: Phase 3a items (ORCHESTRA request 10:38)

These were checked on the same clean clone and prod build (`pnpm start`, srvx, Chromium):

| Item | Result |
|---|---|
| Direct load + refresh of a detail page (`/contacts/<id>`) | ✅ same URL, data rendered |
| Base UI DropdownMenu (account menu) | ✅ mouse opens it; Esc closes it and returns focus to the trigger; keyboard Enter → ArrowDown → Enter signs out → `/sign-in`; `/dashboard` afterwards → 307 to sign-in |
| Base UI AlertDialog (`confirm-delete.tsx`) | ✅ focus moves inside; Esc cancels; confirm deletes and navigates to `/contacts`; direct load of the deleted id → "Contact not found" |
| Base UI Select (stage, company) | ✅ used in forms; controls labelled |
| Activities page | ✅ renders filters, list and empty state; no console errors |
| Mutations use `method: "POST"`; reads use GET | ✅ all `*.functions.ts` |
| Every server fn has `.middleware([authMiddleware])` + `.validator(zod)` and forwards headers | ✅ (`getSessionUser` is intentionally unauthenticated and returns only id/name/email/image) |

**Corrections to the 10:38 compliance list** (verified, not opinion):
- "No NODE_ENV in start" is **not** a defect: `srvx serve --prod` sets `process.env.NODE_ENV = "production"`
  when unset (`srvx/dist/cli.mjs:12`). R4 is satisfied. An explicit `NODE_ENV=production` in the script is still
  fine for clarity.
- "Dev-mode e2e" is incomplete: `pnpm test:e2e:prod` builds and runs against srvx. I ran it: 3/3 pass.
- "16 tables" applies only once deals and tags are enabled. With the current modules, the 9 tables are correct
  and match the generator.

### F12 — Medium · Test quality · Tests exercise the package, not the app's server functions
- Where: `tests/crm-config.test.ts:116–133` (search calls `auth.api.crmQueryContacts` directly, with only letters);
  `tests/schemas.test.ts:66–77` (`safeRedirect` without control-character cases); no test for the CSRF middleware or
  for any `*.functions.ts` handler. The e2e searches only `LOVE`.
- Why it matters: F3 (search 500 on `_`), F6 (`%09` → 500) and a CSRF regression would all pass the current suite.
- Fix: unit-test the search-term sanitizer and `safeRedirect` (`/\t/x`, `/\n/x`, `/\\x`). Add an integration or e2e
  test: a server-fn POST with `Sec-Fetch-Site: cross-site` → 403. Add an e2e search for `first_last`. After F1, add the
  second-sign-up test (UI plus direct POST) and the concurrent-sign-up test with a timeout.

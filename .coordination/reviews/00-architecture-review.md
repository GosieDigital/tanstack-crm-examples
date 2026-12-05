# 00 — Architecture review (Phase 1)

Reviewer: PRÜFER · Date: 2026-12-05 · Reviewed: `claude/eloquent-meitner-gxh50d` @ `cd9ffbf`
(`.coordination/ARCHITECTURE.md`, `docs/decisions/0001–0005`).

**Verdict for Phase 1: the architecture is sound and buildable, with conditions.** All four high-risk
assumptions were checked against package sources and a running prototype. One of them (the ADR-0003
sign-up guard) fails if it is written the obvious way. Implementation must follow R1–R3 below.

## Method

Nothing below is from memory or from BUILDER's statements. Sources:

- `npm pack` of `@gosiedigital/better-auth-crm@0.1.4` and `@tanstack/redact@0.3.1`: README, `dist/*.d.ts`, `dist/index.js`.
- Installed sources of `better-auth@1.7.29`, `@tanstack/react-start@1.170.0` (start-server-core,
  start-client-core, start-plugin-core) and `@tanstack/react-router@1.170.46`.
- tanstack.com/redact/latest/docs/start, `/compatibility`, `/feature-flags`.
- **A throwaway prototype** (outside the repo) on Node 22.23.5 with Vite 8.4.1, `@vitejs/plugin-react`, React 19.3.1 and
  `@base-ui/react@1.9.0`. It used the exact Redact config from ADR-0005, Better Auth with `DatabaseSync`, `crm()` and
  `tanstackStartCookies()`, a `/api/auth/$` server route, and a GET server function forwarding
  `getRequestHeaders()`. It was built with `vite build`, served with srvx in production mode, and driven with Chromium (Playwright).

## Verified facts

### 1. `@gosiedigital/better-auth-crm@0.1.4`

| Fact | Evidence |
|---|---|
| `crm(options)`: module flags `companies`, `deals`, `activities`, `notes`, `tags`, `customAttributes`, `segments`, `webhooks`, plus `lifecycle`, `scope`, `schema`, `authorize`, `events`, `hooks`. The contacts module is always on. | `CrmOptions` in `dist/index-8w4CPFIw.d.ts` ~L2150–2215 |
| `authorize: (ctx) => boolean \| CrmListConstraint \| Promise<…>`. `ctx = { action: "<resource>:<verb>", session: { user, session }, scope, entity?, targetUserId?, getOrganizationMember }`. Anything other than `true` (or a list constraint on `*:list`) denies. If omitted, every HTTP action is denied. | `CrmAuthorizeContext`/`CrmAuthorize` L1539–1577; `index.js` `return authorize ? await authorize(context) : false` |
| HTTP endpoints use `sessionMiddleware`. `crmSessionAccess` also throws `UNAUTHORIZED` without a session (defense in depth). | `index.js` ~L771 |
| **HTTP routes** (`/api/auth/crm/...`): activity, attribute, company, contact (incl. `query`, `link-user`, `deals`), deal (incl. `move-stage`, `query`), note, segment, tag, timeline/list, webhook/*. Attribute, segment and webhook routes exist only when their module is enabled. | `crmPath("…")` list in `index.js` |
| **Server-only, path-less** (`SERVER_ONLY_METADATA`, no route, `authorize` not consulted): `crmTrackActivity`, `crmDispatchWebhooks`, `crmGetWebhookStats`, `crmPruneWebhookEvents`, `crmRetryWebhookDelivery`. Nothing privileged is reachable from the browser. With webhooks off, the webhook ones don't exist. | `index.js` L6051–6087, L10901–10921 |
| Calling an HTTP endpoint via `auth.api.*` **without** headers → 401. With forwarded headers → session + `authorize` enforced. | prototype: `crmListContacts({headers: new Headers()})` → `UNAUTHORIZED` |
| **Search**: `crmListContacts` has **no** free-text filter (only `ownerUserId`, `linkedUserId`, `email` exact, `companyId`, `stage`, `createdAfter/Before`). Text search must use `crmQueryContacts` (POST `/crm/contact/query`), which needs **no module flag**. Operators: `eq, neq, gt, gte, lt, lte, in, notIn, contains, startsWith, endsWith, isNull, isNotNull`. Limits: depth 4, 20 conditions, 255 chars, `maxMatches` 5000 for `or` groups. | `ListContactsInput` L265; `CRM_QUERY_OPERATORS` L606; `CRM_QUERY_LIMITS` |
| On SQLite, `contains` is case-insensitive for ASCII (`ada`/`ADA` → Ada) but not for non-ASCII letters. **Values containing `%`, `_` or `\` are rejected with 400 `INVALID_QUERY`.** | prototype |
| With these modules, migrations create 16 tables: `user, session, account, verification` + `crmCompany, crmContact, crmDeal, crmDealContact, crmActivity, crmActivityRecord, crmNote, crmTag, crmContactTag, crmCompanyTag, crmDealTag, crmActivityRecordTag`. A second `getMigrations` gives an empty diff (idempotent). | prototype |

### 2. `better-auth@1.7.29`

| Fact | Evidence |
|---|---|
| `database: new DatabaseSync(path)` is a supported option type and uses the bundled Kysely `node-sqlite-dialect`. | `@better-auth/core` `init-options.d.mts` L18/L544; prototype |
| `getMigrations(options)` from `better-auth/db/migration` returns `{ toBeCreated, toBeAdded, runMigrations, compileMigrations }`. `compileMigrations()` gives the SQL to commit for review. | prototype |
| `tanstackStartCookies()` from `better-auth/tanstack-start`. It must be the **last** plugin (`warnIfCookiePluginNotLast`). It sets cookies through `@tanstack/react-start/server` when `auth.api.*` is called from server functions. | `dist/integrations/tanstack-start.mjs` |
| **First-user-only guard — WORKING form:** `databaseHooks.user.create.before: async (_u, ctx) => { if (await ctx.context.internalAdapter.countTotalUsers() > 0) throw new APIError("FORBIDDEN", { message }) }`. Sequential: 200 then 403. **3 concurrent first sign-ups → `[200,403,403]`, exactly 1 user (3/3 runs)**. A direct `POST /api/auth/sign-up/email` → 403 `{"message":"Sign-up is closed"}`. | prototype |
| **DEADLOCK:** the same hook with `ctx.context.adapter.count({model:"user"})` **never settles**, even for the first sign-up on an empty DB. The hook runs inside the sign-up transaction, the plain adapter waits on it, and the request hangs forever. `internalAdapter` uses `getCurrentAdapter()`, which is transaction-aware. | prototype (`internal`/`direct` OK, `adapter` hangs) |
| Rate limiting defaults to `enabled: isProduction` (NODE_ENV) with memory storage. The default secret throws only when `isProduction`. | `context/create-context.mjs` L42, L173 |
| Better Auth's origin/CSRF check (`validateOrigin`) runs only when `ctx.request` exists **and** a cookie is present. It checks against `trustedOrigins` (incl. `baseURL`). **`auth.api.*` calls from server functions have no `ctx.request`, so this check is skipped.** CSRF for CRM writes therefore depends entirely on Start's server-function CSRF middleware (see 4). | `api/middlewares/origin-check.mjs` L96–118 |
| Only `emailAndPassword` creates users in the planned config (no social providers, no admin/anonymous/magic-link plugins). Each of those would be another user-creation path, but the `user.create.before` hook covers every path that goes through the adapter. | config review |

### 3. Redact 0.3.1 + node:sqlite + Better Auth under `ssr.noExternal: true`

| Fact | Evidence |
|---|---|
| The ADR-0005 config builds cleanly (`vite build`, client + ssr). node:sqlite stays a Node builtin; no native addon needed. **ADR-0002 is confirmed correct.** | prototype build |
| The production server works: SSR of a loader calling a server function → `auth.api.crmListContacts`, `/api/auth/*` route (unauthenticated CRM → 401), static assets 200. | curl against the built server |
| Chromium against the prod build shows **hydration OK** (app-owned `data-app-ready` marker), state updates, client-side navigation, sign-up from the page (200). The session cookie works for both **client-side server-function calls** and **SSR after reload**. **0 console errors/warnings.** | Playwright |
| **Base UI 1.9.0 under Redact (prod):** Dialog (portal, focus moves inside, Esc closes), Menu (portal, keyboard ArrowDown+Enter selects), Select (portal, option click updates state). **0 console errors.** | Playwright |
| Client bundle: no `node:sqlite`, `DatabaseSync`, `better-auth-crm` or secret strings. | grep `dist/client/assets` |

### 4. TanStack Start 1.170.0 APIs

| Fact | Evidence |
|---|---|
| `createServerFn({ method }).validator(schema \| fn).handler(fn)`. The method is **`.validator`**; there is no `inputValidator` in 1.170. | `start-client-core/dist/esm/createServerFn.d.ts` L80–119 |
| `getRequestHeaders()`, `getRequest()`, `getRequestHeader()`, `setResponseStatus()` etc. from `@tanstack/react-start/server`. | `start-server-core/.../request-response.d.ts` |
| Server routes: `createFileRoute('/api/auth/$')({ server: { handlers: { GET, POST } } })`. | prototype |
| Import protection is on by default: the client env denies `**/*.server.*` files and `@tanstack/react-start/server`. Markers `@tanstack/react-start/server-only` / `client-only`. `createServerOnlyFn` is available. | `start-plugin-core/.../import-protection/defaults.js` |
| **CSRF:** without a `src/start.ts`, Start applies a default `createCsrfMiddleware` to server-function requests. Verified on the prod build: `Sec-Fetch-Site: same-origin` → 200; `same-site`/`cross-site` → 403; foreign `Origin` → 403; no metadata → 403. **Once a `createStart()` instance exists, only its own `requestMiddleware` is used and the default CSRF middleware is dropped.** The warning about this prints only outside production. | `createStartHandler.js` L21, L349, L392; prototype |
| Build output `dist/server/server.js` (default export `{ fetch }`) + `dist/client/`. There is no Start "start" binary. A working prod command: `srvx serve --prod --entry ./dist/server/server.js --static=../client`. **`--static` is resolved relative to the entry directory**, and `--static=./dist/client` fails. srvx 1.0.8 is only a transitive dependency. | prototype |

## What in ARCHITECTURE.md is wrong or incomplete

1. **Sign-up guard (ADR-0003)** says "hook/databaseHooks" without the constraint that makes it work. As written, the obvious implementation deadlocks (R1).
2. **Contacts search** is listed as a list feature, but `crmListContacts` cannot search text. It must use `crmQueryContacts` and handle `%`/`_`/`\` (R3).
3. **Production start command** is unspecified ("`npm run start` / preview"). It needs a concrete, pinned server (R5).
4. **`tanstackStartCookies()`** is missing from the design. It must be added, and it must be the last plugin.
5. **CSRF** isn't mentioned. The design implicitly relies on Start's default middleware, which silently disappears if a `src/start.ts` is added (R2).

Everything else checks out: package versions, the Redact config, node:sqlite (ADR-0002), server-first data flow (ADR-0004), single-tenant `crm()` without `scope`, and the module selection.

## Risks (ranked) and recommendations

| ID | Sev | Risk | Recommendation |
|---|---|---|---|
| R1 | **Critical** (verified) | Sign-up guard using `ctx.context.adapter` in `databaseHooks.user.create.before` hangs every sign-up forever on node:sqlite. The same applies to **any** hook that runs in a transaction (incl. CRM `hooks`). | Use `ctx.context.internalAdapter.countTotalUsers()`. Never use `ctx.context.adapter` inside transactional hooks. Add an integration test: first sign-up 200, second 403 (direct POST), concurrent sign-ups → 1 user, each with a timeout so a hang fails the test. |
| R2 | **High** | If `src/start.ts` (`createStart`) is added, e.g. for global middleware, server-function CSRF protection is silently removed. Better Auth's origin check doesn't cover `auth.api.*` called from server functions. Result: cross-site requests could run CRM writes with the owner's cookie. | Either have no `src/start.ts`, or include `createCsrfMiddleware({ filter: ctx => ctx.handlerType === "serverFn" })` in `requestMiddleware`. All mutating server functions must be `method: "POST"`. Add an e2e/integration test: a server-fn request with `Sec-Fetch-Site: cross-site` → 403. |
| R3 | Medium | Search input containing `_`, `%` or `\` (common in emails such as `first_last@x.com`) → 400 `INVALID_QUERY`. Non-ASCII letters (ä/Ä) match case-sensitively. | In the search server function, split on those characters and use the longest remaining segment (or drop them). Never forward the raw 400 to the user. Document the non-ASCII limitation. Test with `first_last`. |
| R4 | Medium | Rate limiting and the default-secret guard only apply when `NODE_ENV=production`. | The `start` script sets `NODE_ENV=production`. Require `BETTER_AUTH_SECRET` (fail fast at startup if missing or short). Document the in-memory rate-limit store (fine for a single node). |
| R5 | Medium | No defined prod server. srvx is only transitive, and the `--static` path gotcha applies. | Add `srvx` as an exact-pinned direct dependency: `"start": "NODE_ENV=production srvx serve --prod --entry ./dist/server/server.js --static=../client"`. Alternatively use `vite preview`, but it is documented and tested either way. The e2e suite runs against this exact command. |
| R6 | Medium | `BETTER_AUTH_URL`/`baseURL` must equal the public origin. Otherwise browser sign-in/out → 403 `INVALID_ORIGIN`. Cookie `secure` follows the baseURL scheme. Behind a TLS proxy, Start's Origin fallback compares against `request.url`. | Validate `BETTER_AUTH_URL` at startup. Document the reverse-proxy setup. e2e uses the same origin as `BETTER_AUTH_URL`. |
| R7 | Low | `authorize: !!session.user` gives full access to any session. It is safe only because R1's guard prevents a second user. | Keep it, but add a comment linking ADR-0003. The e2e covers the second sign-up as in AC5. |
| R8 | Low | `node:sqlite` still prints an `ExperimentalWarning` on Node 22.23. | `engines.node: ">=22.13"`, add `.nvmrc`, and mention the warning in the README (or start with `--disable-warning=ExperimentalWarning`). |
| R9 | Low | `contains` + `or` across 3 fields hits `maxMatches` (5000) only for very large data. | Acceptable for solo; document it. |

## Phase-3 checklist (what I will verify on BUILDER's branch)

- **Versions:** exact pins for `@tanstack/*`, `better-auth@1.7.29`, `@gosiedigital/better-auth-crm@0.1.4`, `@tanstack/redact@0.3.1`, `vite@8.x`, `srvx`. No `latest`/`^` on framework deps. `npm ci` succeeds from a clean clone with no peer warnings.
- **Config:** `vite.config.ts` matches ADR-0005 exactly; `redact()` has no options; `tanstackStartCookies()` is the last plugin; `crm()` has no `scope` and no webhooks/segments/customAttributes.
- **Boundaries:** `auth`/db live only in `*.server.ts` (or behind the `server-only` marker); grep built `dist/client` for `DatabaseSync|node:sqlite|better-auth-crm|BETTER_AUTH_SECRET|crmTrackActivity`. No `authClient.crm.*` in client code (ADR-0004).
- **Sign-up guard:** uses `internalAdapter`. Tests: second sign-up via the UI and a direct POST → 403; concurrent → 1 user.
- **CSRF:** no `src/start.ts`, or one with `createCsrfMiddleware`. Cross-site server-fn request → 403. Mutations use POST.
- **Server functions:** every one has a `.validator` (zod) and forwards `getRequestHeaders()`. Package `APIError`s map to readable messages. No server fn returns raw errors or stack traces.
- **Unauthenticated access:** every `_authed` route redirects to `/sign-in` on direct load. Every server fn and `/api/auth/crm/*` → 401.
- **DB:** `npm run db:migrate` on a fresh file creates the 16 tables, and a re-run is a no-op. The committed schema SQL equals `compileMigrations()` output. Seed uses `auth.api.*` only.
- **UI:** `components.json` style `base-rhea` (preset b27Gdxdw); loading, empty and error states; labelled controls; keyboard use of dialogs and menus; 375px nav; no console errors.
- **Checks I run myself:** `npm ci`, lint, typecheck, test, build, `npm start` + the full e2e run.

## E2E test plan (Playwright, against `npm run build && npm start`, fresh DB)

1. `/` unauthenticated → redirect `/sign-in`; direct load of `/contacts/<id>` → redirect.
2. First-run sign-up (UI) → dashboard; `data-app-ready` present; no console errors.
3. Second sign-up via UI → error shown; via `request.post('/api/auth/sign-up/email')` → 403.
4. Sign out → protected routes redirect. Sign in → session persists across reload and a new page in the same context.
5. Contacts: create (validation errors shown for bad email); edit stage; detail page direct load and refresh; search `ada`, `ADA`, `first_last` (no error); stage filter; pagination; delete with confirm dialog (keyboard: Tab/Enter/Esc).
6. Companies and deals: create, link a contact, move the deal stage (an invalid transition shows the package error), won/lost status.
7. Notes, activities (task complete), tags assign/unassign; timeline shows entries newest first.
8. Persistence: restart the server process → data still present.
9. Security probes: `/api/auth/crm/contact/list` without cookie → 401; a server-fn request with `Sec-Fetch-Site: cross-site` → 403; client assets contain no server strings.
10. Mobile 375px: open the nav sheet, navigate, sheet closes; no horizontal scroll.

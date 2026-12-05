# Solo CRM — architecture & acceptance criteria (binding)

Authored by ORCHESTRA. Changes require an ORCHESTRA decision (log it in DECISIONS.md).

## Research findings (verified 2026-12-05)
- Repo was empty (no commits). Greenfield.
- `@gosiedigital/better-auth-crm@0.1.4`: peer `better-auth >=1.6.0 <1.8.0`; dep `zod ^4`. Exports `crm`, `crmClient` (`/client`).
  Modules: contacts, companies, deals, activities (calls/meetings/emails/tasks), notes, tags, timeline,
  custom attributes, query model (`crmQueryContacts|Companies|Deals`), segments, webhooks, hooks.
  HTTP CRM actions are **denied unless an `authorize` policy is configured**. No `scope` = single-tenant.
  Types: `dist/index-*.d.ts` is the API ground truth — read it; do not guess endpoint names or inputs.
- `better-auth` latest in range: **1.7.29**. Ships a `node:sqlite` Kysely dialect (`@better-auth/kysely-adapter`).
- `@tanstack/redact@0.3.1`. Official Start integration (tanstack.com/redact/latest/docs/start):
  ```ts
  import { defineConfig } from 'vite'
  import { tanstackStart } from '@tanstack/react-start/plugin/vite'
  import react from '@vitejs/plugin-react'
  import { redact } from '@tanstack/redact/vite'
  export default defineConfig({ ssr: { noExternal: true }, plugins: [tanstackStart(), react(), redact()] })
  ```
  Redact goes AFTER Start and React plugins. Keep `react`/`react-dom` installed and normal React imports.
  Use `redact()` with defaults (full preset) — do not disable features. Verify with production build:
  direct loads, navigation, forms, third-party components (Base UI portals/menus/dialogs).
  Hydration test marker: app-owned `data-app-ready` set in an effect (Redact exposes no `__reactFiber$`).
- shadcn: `npx shadcn@4.24.1 create -t start -p b27Gdxdw -n solo-crm --no-monorepo` works and yields
  style `base-rhea` (Base UI primitives, Remix icons, Inter, Tailwind v4, Vite 8, React 19.3, TS 6).
  The scaffold writes `"latest"` for several `@tanstack/*` packages → MUST be pinned to exact versions.

## Repository layout
```
README.md                     # index of examples
docs/decisions/               # ADRs (repo-level)
apps/solo-crm/                # standalone app: own package.json + package-lock.json (npm)
.coordination/                # agent coordination (small)
```
No monorepo tool, no workspace, no `packages/` until a second app needs real shared code.

## Solo CRM design
- **Auth**: Better Auth email+password. Solo = one operator: sign-up is allowed only while the user
  table is empty (first-run owner bootstrap), enforced **server-side** (Better Auth hook / databaseHooks),
  not just hidden in the UI. Secrets from env (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`); `.env.example` committed, `.env` ignored.
- **CRM plugin**: `crm({ companies, deals, activities, notes, tags, lifecycle, authorize })`, no `scope`
  (single-tenant). `authorize`: allow only an authenticated session (the solo operator). Lifecycle:
  `contact` stages (e.g. lead → prospect → customer → churned) and one `deal` pipeline with won/lost outcomes.
  Do not enable webhooks / segments / custom attributes unless needed (query model for search may require
  nothing extra — verify in the types/runtime).
- **Database**: SQLite file via `node:sqlite` (`DatabaseSync`) — no native addon (required because
  Redact needs `ssr.noExternal: true`). Path from `DATABASE_URL`/`DATABASE_PATH` env, default `./data/solo-crm.db`, gitignored.
- **Migrations**: Better Auth migrations (`getMigrations` programmatic script or `@better-auth/cli`),
  exposed as `npm run db:migrate`. Commit generated SQL schema (`db/schema.sql` or similar) for reviewability.
  Optional `npm run db:seed` with realistic demo data, created through `auth.api.*` (not raw SQL).
- **Data flow**: server-first. Route loaders + mutations call TanStack Start **server functions**
  (`createServerFn` with input validators) which call `auth.api.crm*` forwarding the incoming request
  headers — so session + `authorize` are enforced by the plugin. `auth` instance must be server-only
  (never imported by client code; use `.server.ts`/server-only module boundaries). Better Auth handler mounted
  at `/api/auth/$` server route. Browser auth client (`better-auth/react`) used for sign-in/up/out only.
  Route protection: `_authed` layout `beforeLoad` checks session via server fn → redirect to `/sign-in`.
- **Screens**: sign-in, first-run sign-up, app shell (responsive sidebar + mobile sheet), dashboard
  (counts, open deals value, recent activity/upcoming tasks), contacts list (search, stage filter,
  pagination) + detail (edit, company, timeline, notes, activities, tags, delete), companies list + detail,
  deals list (by stage) + detail (move stage), activities/tasks list (complete). Create/update/delete
  wherever the package supports it. Loading (pending components), empty and error states (errorComponent,
  notFound) everywhere. Accessible forms (labels, errors, focus), dark mode optional.
- Don't duplicate package logic (validation of stages/transitions etc. — surface its errors).

## Acceptance criteria (PRÜFER verifies each)
1. `npm ci` reproducible from committed lockfile; no `latest` / ranges for framework deps.
2. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` all pass with zero errors.
3. vite.config matches the official Redact integration (order, `ssr.noExternal: true`), `redact()` defaults.
4. `npm run db:migrate` creates all Better Auth + CRM tables on a fresh DB; re-run is idempotent.
5. Production server (`npm run start` / preview of the build) works end-to-end: sign-up (first user only),
   second sign-up rejected server-side, sign-in/out, CRUD contacts/companies/deals, notes, activities,
   tags, stage moves, search/filter, timeline — verified by Playwright e2e against the production build.
6. Unauthenticated access: pages redirect; server functions and `/api/auth/crm/*` return 401/403.
7. No secret or `auth`/db module in client bundles (grep built client assets).
8. Server-side validation on every server function input; package errors surfaced as user-readable messages.
9. Responsive (mobile nav works at 375px), keyboard accessible, labelled form controls.
10. README in `apps/solo-crm` with exact setup, env vars, scripts, architecture notes.

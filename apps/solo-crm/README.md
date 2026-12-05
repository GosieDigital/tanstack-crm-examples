# Solo CRM

A personal CRM: a working reference application for

- **[TanStack Start](https://tanstack.com/start)** (file-based routing, SSR, typed server functions),
- **[TanStack Redact](https://tanstack.com/redact)** (alternative React runtime for SSR and hydration),
- **[Better Auth](https://better-auth.com)** (email + password sign-in, sessions),
- **[`@gosiedigital/better-auth-crm`](https://github.com/GosieDigital/better-auth-crm)** (contacts, companies, activities, notes),
- **[shadcn/ui](https://ui.shadcn.com)** with the preset **`b27Gdxdw`** (Base UI, style `rhea`, neutral, Remix Icon, Inter).

Every number and record in the UI comes from the database through the CRM
package. There is no mock data.

## Features

| Area           | What you can do                                                                                                                        |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication | Sign up, sign in, sign out; protected routes (server-side redirect to `/sign-in?redirect=…`); sign-up can be disabled.                 |
| Dashboard      | Contacts, companies, open and overdue tasks; contacts by lifecycle stage; recent contacts; upcoming tasks; recent activity.             |
| Contacts       | List (newest first, cursor pagination), search (name, email, job title, phone), filter by stage and company, create, view, edit, delete. |
| Companies      | List and search (name, domain, industry), create, view (with its contacts), edit, delete (contacts are kept and detached).              |
| Activities     | Log calls, meetings, emails; create tasks with due dates; complete, reopen, cancel, delete; filter by type or open tasks.                |
| Notes          | Notes on contacts and companies (newest first), add and delete.                                                                        |

Each user has a **private CRM**: records of one user are never visible to another (see [Security](#security)).

## Requirements

- Node.js **22.13 or later** (the database is Node's built-in `node:sqlite`)
- pnpm 10 (the repository is a pnpm workspace)

## Quick start

From the repository root:

```sh
pnpm install
cp apps/solo-crm/.env.example apps/solo-crm/.env
# set BETTER_AUTH_SECRET in apps/solo-crm/.env, e.g. to the output of: openssl rand -base64 32
pnpm --filter solo-crm db:migrate   # creates data/solo-crm.db with all tables
pnpm dev                            # http://localhost:3000
```

Open <http://localhost:3000>, create an account and start adding contacts.

## Environment variables

Defined in `apps/solo-crm/.env` (see `.env.example`). They are read on the server only.

| Variable             | Required | Default              | Purpose                                                                                     |
| -------------------- | -------- | -------------------- | ------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET` | yes      | –                    | Secret that signs sessions. Use a long random value (`openssl rand -base64 32`).            |
| `BETTER_AUTH_URL`    | yes      | –                    | Public URL of the app, e.g. `http://localhost:3000`. Better Auth trusts requests from this origin. |
| `DATABASE_PATH`      | no       | `./data/solo-crm.db` | SQLite file, relative to `apps/solo-crm`. The folder is created automatically.              |
| `DISABLE_SIGN_UP`    | no       | `false`              | `true` disables new accounts (for a single-user deployment, once your account exists).       |

## Database

The app uses **SQLite** through Node's built-in `node:sqlite` driver, which
Better Auth supports natively (Kysely adapter): no native module, no database
server. Better Auth and the CRM package both create their tables through Better
Auth's schema system, so the Better Auth CLI (the `auth` package) migrates
everything.

### Tables

| Table               | Owner       | Contents                                                     |
| ------------------- | ----------- | ------------------------------------------------------------ |
| `user`              | Better Auth | Accounts                                                     |
| `session`           | Better Auth | Sessions                                                     |
| `account`           | Better Auth | Sign-in methods (password hashes)                            |
| `verification`      | Better Auth | Verification tokens                                          |
| `crmContact`        | CRM         | Contacts (`lifecycleStage`, `companyId`, `scopeId`, …)        |
| `crmCompany`        | CRM         | Companies                                                    |
| `crmActivityRecord` | CRM         | Calls, meetings, emails, tasks (status, due date)            |
| `crmActivity`       | CRM         | Timeline entries written by the CRM (stage changes, tracking) |
| `crmNote`           | CRM         | Notes on contacts and companies                              |

The full schema, with indexes and foreign keys, is in
[`migrations/schema.sql`](migrations/schema.sql). Modules that are not enabled
(deals, tags, custom attributes, segments, webhooks) add no tables.

### Migrations

| Command            | What it does                                                                                       |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| `pnpm db:migrate`  | Applies all missing tables, columns and indexes to the database at `DATABASE_PATH`. Safe to re-run. |
| `pnpm db:generate` | Writes the SQL the database still needs to `migrations/pending.sql` for review (not committed).     |
| `pnpm db:schema`   | Regenerates `migrations/schema.sql`, the full schema against an empty database (committed).        |

Run `pnpm db:migrate` after installing, after upgrading `better-auth` or
`@gosiedigital/better-auth-crm`, and after changing CRM modules or the contact
lifecycle in `src/lib/crm-config.ts` (enabling a module adds tables).
Then run `pnpm db:schema` and commit the updated snapshot. The CLI never drops
columns or tables; Better Auth refuses unsafe changes (such as a new required
column without a default on a table that has rows).

### Another database

Better Auth and the CRM package support PostgreSQL, MySQL and others. To switch,
replace the `DatabaseSync` instance passed to `createAuth()` with another
[Better Auth database adapter](https://www.better-auth.com/docs/concepts/database)
(e.g. a `pg` `Pool`) and run `pnpm db:migrate` against it. Only SQLite is tested
in this app.

## Scripts

Run from `apps/solo-crm` (or from the root with `pnpm --filter solo-crm <script>`).

| Script               | Description                                                                |
| -------------------- | -------------------------------------------------------------------------- |
| `pnpm dev`           | Development server on <http://localhost:3000>                              |
| `pnpm build`         | Production build (`dist/client`, `dist/server`)                            |
| `pnpm start`         | Serves the production build with [srvx](https://srvx.h3.dev) (`PORT`, default 3000) |
| `pnpm typecheck`     | `tsc --noEmit` (strict)                                                    |
| `pnpm lint`          | ESLint (TanStack config)                                                   |
| `pnpm test`          | Unit and integration tests (Vitest, real Better Auth + CRM on SQLite)      |
| `pnpm test:e2e`      | End-to-end tests (Playwright) against the dev server                       |
| `pnpm test:e2e:prod` | The same end-to-end tests against the production build                     |
| `pnpm db:*`          | Database commands, see [Migrations](#migrations)                          |

## Production

```sh
pnpm install --frozen-lockfile
pnpm --filter solo-crm db:migrate
pnpm --filter solo-crm build
PORT=3000 pnpm --filter solo-crm start
```

`pnpm start` loads `.env` from `apps/solo-crm`; variables set in the
environment take precedence. Set `BETTER_AUTH_URL` to the public URL and keep
`data/` on persistent storage. Put the app behind HTTPS: Better Auth then uses
secure cookies.

Better Auth rate-limits auth endpoints per client IP. When it cannot find the
client IP it logs a warning and puts all clients in one shared bucket per path.
Behind a reverse proxy, set `advanced.ipAddress.ipAddressHeaders` (for example
`["x-forwarded-for"]`) in `src/lib/create-auth.ts`, to the header your proxy
sets. Do this only when the proxy overwrites that header, because clients can
forge it otherwise.

## Architecture

```
src/
├── start.ts                     CSRF protection for server function calls
├── router.tsx                   Router + default error / not-found / pending UI
├── lib/
│   ├── create-auth.ts           betterAuth({ … crm({ … }) }) — the whole auth/CRM configuration
│   ├── auth.server.ts           The app's auth instance (server-only)
│   ├── db.server.ts             SQLite database (server-only)
│   ├── auth-client.ts           Better Auth browser client (sign-in/up/out only)
│   ├── crm-config.ts            Contact lifecycle + enabled modules, shared by server and UI
│   ├── schemas.ts               Zod input schemas, shared by forms and server functions
│   └── format.ts, safe-redirect.ts
├── server/                      Typed server functions (*.functions.ts) + server helpers
├── routes/
│   ├── __root.tsx               HTML shell, toaster, root error/not-found
│   ├── index.tsx                / → /dashboard or /sign-in
│   ├── sign-in.tsx, sign-up.tsx
│   ├── api/auth/$.ts            Better Auth HTTP handler (/api/auth/*)
│   ├── _app.tsx                 Protected layout (session guard, sidebar)
│   └── _app/                    dashboard, contacts/*, companies/*, activities
└── components/                  App components; components/ui is generated by shadcn
```

### Data flow

1. Route **loaders** call **server functions** (`createServerFn` + `.validator(zodSchema)`).
   On a direct page load they run in-process during SSR; on client navigation they are RPC calls.
2. Every CRM server function uses `authMiddleware`, which loads the Better Auth
   session from the request headers (or redirects to `/sign-in`).
3. The handler calls the CRM package's server API, `auth.api.crm*({ body | query, headers })`.
   The CRM resolves the scope and authorizes the action itself.
4. `crmCall()` turns CRM `APIError`s into messages for the UI; a 404 becomes
   TanStack Router's `notFound()`, so routes render their not-found state.

The browser never calls CRM endpoints directly. Only sign-in, sign-up and
sign-out go from the browser to Better Auth (`/api/auth/*`).

### How the CRM package is used

Configured in `src/lib/create-auth.ts`:

- **Modules**: contacts (always on), `companies`, `activities`, `notes`.
- **Lifecycle**: a `contact` model with the stages `lead`, `prospect`, `customer`, `inactive` (`src/lib/crm-config.ts`); stage ids are typed throughout the app.
- **Scope**: `resolve: ({ session }) => session.user.id`, so each user is a CRM tenant of their own.
  `isUserInScope` only admits the scope's own user as a record owner.
- **Authorize**: allows any action when the caller is the owner of the resolved scope.
- APIs used: `crmCreate/Get/List/Update/DeleteContact`, `crmQueryContacts` (search),
  `crmCreate/Get/List/Update/DeleteCompany`, `crmQueryCompanies`,
  `crmCreate/List/Update/DeleteActivity`, `crmCreate/List/DeleteNote`.

The app does not re-implement CRM logic: validation, scoping, authorization,
cascades (deleting a company detaches its contacts, deleting a contact removes
its notes and unlinks its activities) and date limits are the package's.
The app's Zod schemas mirror some rules only to show errors before a request.

### TanStack Redact

`vite.config.ts` follows the [Redact Start guide](https://tanstack.com/redact/latest/docs/start):

```ts
ssr: { noExternal: true },
plugins: [tailwindcss(), tanstackStart(), viteReact(), redact()],
```

Redact replaces `react` / `react-dom` in the client and SSR bundles; the app
keeps normal React imports. `ssr.noExternal: true` bundles server dependencies
so their React imports are redirected too. React Server Components are not
used. The end-to-end tests run against both the dev server and the production
build, and fail on any browser console error (hydration mismatches included).

### Security

- **Isolation**: the CRM scope comes from the server-side session, never from the client.
  The `users cannot see each other's records` tests (integration and e2e) check it.
- **Server-only code**: the auth instance and database live in `*.server.ts` files,
  which TanStack Start refuses to bundle for the browser. Secrets are read from `process.env` on the server only.
- **CSRF**: server function calls must be same-origin (`createCsrfMiddleware` in `src/start.ts`).
  Better Auth checks the origin of its own endpoints against `BETTER_AUTH_URL`.
- **Validation**: every server function validates its input (Zod) before calling the CRM, which validates again.
- **Redirects**: `?redirect=` only accepts same-site paths (`src/lib/safe-redirect.ts`).
- **Forms** use `method="post"` and stay disabled until hydrated, so credentials never end up in a URL.

## Known limitations

- **Times are in UTC.** Activity date inputs and displayed times are UTC
  (labelled "UTC"), so server-rendered and hydrated output always match. Per-user
  time zones are not implemented.
- **Counts on the dashboard** walk the CRM list endpoints (the CRM API has no
  count endpoint) and stop at 1,000; larger counts show as `1,000+` and the
  stage breakdown then covers the 1,000 most recent contacts.
- **Pagination** is cursor-based with "Next" and "First page" (the CRM API returns no previous cursor).
- **Pickers** list up to 500 companies.
- **CRM dates** must be between 1970-01-02 and 2038-01-18 (a portability limit of the CRM package).
- Not included: deals, tags, custom attributes, segments, webhooks, email
  verification and password reset. The CRM package supports the first five;
  enabling one adds tables (`pnpm db:migrate`).
- `src/components/ui/spinner.tsx` has one change from the generated file: its
  props are typed as the icon's props, because the generated type did not compile.

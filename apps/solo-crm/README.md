# Solo CRM

A single-operator CRM. It is a working reference application for these libraries:

- **[TanStack Start](https://tanstack.com/start)**: file-based routing, SSR and typed server functions.
- **[TanStack Redact](https://tanstack.com/redact)**: a React runtime for SSR and hydration.
- **[Better Auth](https://better-auth.com)**: email and password sign-in, and sessions.
- **[`@gosiedigital/better-auth-crm`](https://github.com/GosieDigital/better-auth-crm)**: contacts, companies, deals, activities, notes, tags and the timeline.
- **[shadcn/ui](https://ui.shadcn.com)** with the preset **`b27Gdxdw`**: Base UI, style `rhea`, neutral colors, Remix Icon and Inter.
- **[UI SDK](https://github.com/vercel-labs/ui)** (`@ui-sdk/react`): the behavior of the record pickers (async combobox), styled by shadcn. See [UI components](#ui-components-adr-0006).

Every number and record in the UI comes from the database through the CRM
package. The app contains no mock data.

The architecture decisions behind this app are in [`../../docs`](../../docs) and
[`../../.coordination/DECISIONS.md`](../../.coordination/DECISIONS.md) (ADR-0001 to ADR-0006).

## Features

| Area           | What you can do                                                                                                                                                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication | Sign in and sign out. Sign-up is open only on first run, to create the owner account. Routes are protected by a server-side redirect to `/sign-in?redirect=…`.                                                                          |
| Dashboard      | Contacts, companies, open deals, open pipeline value per currency, open and overdue tasks, contacts by lifecycle stage, recent contacts, upcoming tasks, recent activity.                                                               |
| Contacts       | List (newest first, cursor pagination), search (name, email, job title, phone), filter by stage and company, create, view, edit, delete. The detail page shows deals, activities, notes, tags and the timeline.                         |
| Companies      | List and search (name, domain, industry), create, view, edit, delete. The detail page shows the company's contacts, deals, activities, notes, tags and the timeline. Deleting a company keeps its contacts and deals and detaches them. |
| Deals          | One pipeline, shown as a board: Qualification → Proposal → Negotiation → Won or Lost. Create (also from a contact), edit, move between stages, link and unlink contacts, notes, tags, timeline. Won and Lost are final.                 |
| Activities     | Log calls, meetings and emails. Create tasks with due dates. Complete, reopen, cancel or delete them. Filter by type or by open tasks.                                                                                                  |
| Notes          | Notes on contacts, companies and deals, newest first. Add and delete.                                                                                                                                                                   |
| Tags           | Add a tag to a contact, company or deal. A new name creates the tag and an existing name reuses it. Remove a tag from a record.                                                                                                         |
| Timeline       | Changes the CRM records (created, updated, stage changes, won or lost) in plain language, newest first, with "Show older".                                                                                                              |

### Single operator (ADR-0003)

Solo CRM has exactly one user, the owner.

- **First run.** While the `user` table is empty, `/` leads to `/sign-up` ("Create the owner account").
- **Afterwards.** Sign-up is closed: the page says so and the API returns 403.

This is enforced on the server in a Better Auth `databaseHooks.user.create.before` hook, which uses
`internalAdapter.countTotalUsers()`. The page state is only a convenience.

The CRM plugin runs without `scope`. Its `authorize` callback allows any action for an authenticated session.

## Requirements

- Node.js **22.13 or later** (`.nvmrc`). The database is Node's built-in `node:sqlite`.
- npm. This app is a standalone npm project with its own `package-lock.json`; the repository has no workspace (ADR-0001).

## Quick start

```sh
cd apps/solo-crm
npm ci
cp .env.example .env
# set BETTER_AUTH_SECRET in .env (at least 32 characters), e.g.: openssl rand -base64 32
npm run db:migrate   # creates data/solo-crm.db with all 16 tables
npm run dev          # http://localhost:3000
```

Open <http://localhost:3000> and create the owner account.

## Environment variables

Set them in `.env` (see `.env.example`). Only the server reads them. They are validated with Zod in
`src/lib/env-schema.server.ts`. `src/server.ts` imports this validation first, so a bad value stops the
server at startup with a message naming the variable, instead of failing on the first request.

| Variable             | Required | Default              | Rules                                                                                                                                                 |
| -------------------- | -------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET` | yes      | –                    | At least 32 characters. Signs sessions. Generate one with `openssl rand -base64 32`.                                                                  |
| `BETTER_AUTH_URL`    | yes      | –                    | An `http(s)` origin without a path, e.g. `https://crm.example.com`. Better Auth trusts requests from this origin only.                                |
| `DATABASE_PATH`      | no       | `./data/solo-crm.db` | SQLite file, relative to `apps/solo-crm`. The folder is created automatically.                                                                        |
| `TRUSTED_IP_HEADER`  | no       | –                    | Only behind a reverse proxy: the header the proxy sets to the client's IP, e.g. `x-real-ip`. See [Rate limiting](#rate-limiting-and-reverse-proxies). |

## Database (ADR-0002)

The app uses **SQLite** through Node's built-in `node:sqlite` driver, which Better Auth supports through
its Kysely adapter. There is no native module and no database server.

Better Auth and the CRM package both define their tables through Better Auth's schema system, so the
Better Auth CLI (the `auth` package) migrates everything.

Node prints `ExperimentalWarning: SQLite is an experimental feature` on start. It is expected, and harmless
for this app.

### Tables

| Table                                                                  | Owner       | Contents                                                                               |
| ---------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------- |
| `user`                                                                 | Better Auth | The owner account                                                                      |
| `session`                                                              | Better Auth | Sessions                                                                               |
| `account`                                                              | Better Auth | Sign-in methods (password hash)                                                        |
| `verification`                                                         | Better Auth | Verification tokens                                                                    |
| `crmContact`                                                           | CRM         | Contacts (`lifecycleStage`, `companyId`, …)                                            |
| `crmCompany`                                                           | CRM         | Companies                                                                              |
| `crmDeal`                                                              | CRM         | Deals (`pipeline`, `stage`, `status`, `amount` in minor units, `currency`, `closedAt`) |
| `crmDealContact`                                                       | CRM         | Links between deals and contacts                                                       |
| `crmActivityRecord`                                                    | CRM         | Calls, meetings, emails, tasks (status, due date)                                      |
| `crmActivity`                                                          | CRM         | Timeline entries written by the CRM                                                    |
| `crmNote`                                                              | CRM         | Notes on contacts, companies and deals                                                 |
| `crmTag`                                                               | CRM         | Tags                                                                                   |
| `crmContactTag`, `crmCompanyTag`, `crmDealTag`, `crmActivityRecordTag` | CRM         | Tag assignments                                                                        |

The full schema, with indexes and foreign keys, is in [`migrations/schema.sql`](migrations/schema.sql).
A test checks that this file matches what the migrations create.

### Migrations

| Command               | What it does                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| `npm run db:migrate`  | Applies all missing tables, columns and indexes to the database at `DATABASE_PATH`. Safe to re-run. |
| `npm run db:generate` | Writes the SQL the database still needs to `migrations/pending.sql` for review (not committed).     |
| `npm run db:schema`   | Regenerates `migrations/schema.sql`, the full schema against an empty database (committed).         |

When to run `npm run db:migrate`:

- after installing;
- after upgrading `better-auth` or `@gosiedigital/better-auth-crm`;
- after changing modules, the contact lifecycle or the pipeline in `src/lib/crm-config.ts`.

After that, run `npm run db:schema` and commit the updated snapshot.

The database commands read the same variables as the app. The Better Auth CLI loads `.env` from its
working directory (`apps/solo-crm`), and variables set in the environment take precedence. If the
environment is invalid or the migration fails, `npm run db:migrate` exits non-zero, so
`npm run db:migrate && npm start` never starts a server on an unmigrated database
(`tests/migrate-cli.test.ts`).

The CLI never drops columns or tables. Better Auth refuses unsafe changes, such as a new required column
without a default on a table that has rows.

### Another database

Better Auth and the CRM package also support PostgreSQL, MySQL and others. To switch:

1. Replace the `DatabaseSync` instance passed to `createAuth()` with another
   [Better Auth database adapter](https://www.better-auth.com/docs/concepts/database), e.g. a `pg` `Pool`.
2. Run `npm run db:migrate` against it.

This app is tested with SQLite only.

## Scripts

Run these from `apps/solo-crm`.

| Script              | Description                                                                                                                                               |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`       | Development server on <http://localhost:3000>.                                                                                                            |
| `npm run build`     | Production build (`dist/client`, `dist/server`).                                                                                                          |
| `npm start`         | Serves the production build with [srvx](https://srvx.h3.dev), with `NODE_ENV=production` (`PORT`, default 3000).                                          |
| `npm run typecheck` | `tsc --noEmit` (strict).                                                                                                                                  |
| `npm run lint`      | ESLint (TanStack config).                                                                                                                                 |
| `npm test`          | Unit and integration tests with Vitest, against the real Better Auth and CRM configuration on a temporary SQLite file.                                    |
| `npm run test:e2e`  | Playwright end-to-end tests against the **production build**. It deletes and migrates `data/e2e.db`, then runs `npm run build && npm start` on port 3100. |
| `npm run db:*`      | Database commands, see [Migrations](#migrations).                                                                                                         |

For the first end-to-end run, install a browser with `npx playwright install chromium` if none is installed.

## Production

```sh
npm ci
npm run db:migrate
npm run build
PORT=3000 npm start
```

- **Environment.** `npm start` loads `.env` from `apps/solo-crm`. Variables set in the environment take precedence.
- **URL and storage.** Set `BETTER_AUTH_URL` to the public origin, and keep `data/` on persistent storage.
- **HTTPS.** Serve the app over HTTPS, so Better Auth uses secure cookies.

### Rate limiting and reverse proxies

In production, Better Auth rate-limits its auth endpoints per client IP. For example, sign-in allows 3
attempts per 10 seconds. The counters are kept in memory, so they reset on restart.

Better Auth reads the client IP only from request headers. The app decides which header it may trust
(`src/lib/client-ip.server.ts`):

- **Exposed directly (default, `TRUSTED_IP_HEADER` unset).** The server entry (`src/server.ts`) writes the
  connection's address into a private header, `x-solo-crm-client-ip`, after discarding any value the client
  sent. Better Auth reads only that header. Clients cannot pick their own rate-limit bucket by sending
  `X-Forwarded-For`, and one client cannot lock the owner out of signing in.
- **Behind a reverse proxy.** Every connection then comes from the proxy, so set `TRUSTED_IP_HEADER` to the
  header your proxy sets to the client's IP, for example `x-real-ip` (nginx) or `cf-connecting-ip`
  (Cloudflare). Name only a header the proxy **overwrites** with the client's address, never one it
  **appends** to (such as `x-forwarded-for`, which keeps whatever the client sent). Otherwise clients can
  spoof their IP. Better Auth also skips headers that contain a list of addresses.

`BETTER_AUTH_URL` must be the public origin the browser sees, not the proxy's internal address.
Otherwise Better Auth rejects requests because of a wrong origin.

## Architecture

```
src/
├── server.ts                    Server entry: validates the environment, sets the client IP, serves Start
├── start.ts                     CSRF protection for server function calls
├── router.tsx                   Router + default error / not-found / pending UI
├── lib/
│   ├── create-auth.ts           betterAuth({ … crm({ … }) }): the whole auth and CRM configuration
│   ├── auth.server.ts           The app's auth instance (server-only)
│   ├── db.server.ts             SQLite database (server-only)
│   ├── env.server.ts            Validated server environment (server-only)
│   ├── client-ip.server.ts      Trusted client-IP header for rate limiting
│   ├── auth-client.ts           Better Auth browser client (sign-in, sign-up and sign-out only)
│   ├── crm-config.ts            Contact lifecycle, deal pipeline and modules, shared by server and UI
│   ├── schemas.ts               Zod input schemas, shared by forms and server functions
│   ├── search.ts                Search-term sanitizing
│   ├── timeline.ts              Timeline entries → text
│   └── format.ts, safe-redirect.ts
├── server/                      Typed server functions (*.functions.ts), crmCall, CRM error mapping
├── routes/
│   ├── __root.tsx               HTML shell, toaster, root error/not-found, data-app-ready marker
│   ├── index.tsx                / → /dashboard, /sign-up (first run) or /sign-in
│   ├── sign-in.tsx, sign-up.tsx
│   ├── api/auth/$.ts            Better Auth HTTP handler (/api/auth/*)
│   ├── _app.tsx                 Protected layout (session guard, sidebar)
│   └── _app/                    dashboard, contacts/*, companies/*, deals/*, activities
└── components/                  App components; components/ui is generated by shadcn,
                                 plus ui/combobox.tsx (UI SDK wrapper); record-combobox.tsx is the record picker
```

### Data flow (ADR-0004)

1. Route **loaders** call **server functions** (`createServerFn` + `.validator(zodSchema)`).
   - On a direct page load they run in-process during SSR.
   - On client navigation they are RPC calls (`POST` for mutations).
2. Every CRM server function uses `authMiddleware`, which loads the Better Auth session from the
   request headers.
   - Without a session it throws a `401` Response: "You are signed out…".
   - The protected layout redirects to `/sign-in` before that point.
3. The handler calls the CRM package's server API, `auth.api.crm*({ body | query, headers })`, with the
   forwarded request headers. The CRM authorizes each call itself.
4. `crmCall()` maps CRM `APIError`s (`src/server/crm-errors.ts`) and keeps the CRM's HTTP status on the
   response (`setResponseStatus`):
   - a 404 becomes TanStack Router's `notFound()`, so routes render their not-found page, with status 404;
   - an invalid search query becomes a readable message, never the raw 400;
   - other errors (400, 409, 422…) become a `CrmActionError` with the CRM's message, e.g.
     "This lifecycle transition is not allowed", and keep their status;
   - only unexpected errors become 500.

   The browser still receives the error, so forms show the message and move focus to it.

The browser never calls CRM endpoints directly. Only sign-in, sign-up and sign-out go from the browser to
Better Auth (`/api/auth/*`). The CRM endpoints under `/api/auth/crm/*` exist because the plugin registers
them, but they also require a session.

### How the CRM package is used

Configured in `src/lib/create-auth.ts` and `src/lib/crm-config.ts`.

**Modules.** Contacts (always on), plus `companies`, `deals`, `activities`, `notes` and `tags`.

**Lifecycle.**

- `contact`: `lead`, `prospect`, `customer`, `churned`.
- Deal pipeline `sales`: `qualification`, `proposal`, `negotiation`, `won` (outcome `won`, final) and
  `lost` (outcome `lost`, final). The CRM sets the deal `status` and `closedAt` and rejects moving a closed deal.

**APIs used.**

| Area       | APIs                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Contacts   | `crmCreate/Get/List/Update/DeleteContact`, `crmQueryContacts`                                                                                          |
| Companies  | `crmCreate/Get/List/Update/DeleteCompany`, `crmQueryCompanies`                                                                                         |
| Deals      | `crmCreate/Get/List/Update/DeleteDeal`, `crmQueryDeals`, `crmMoveDealStage`, `crmLink/UnlinkDealContact`, `crmListContactDeals`, `crmListDealContacts` |
| Activities | `crmCreate/List/Update/DeleteActivity`                                                                                                                 |
| Notes      | `crmCreate/List/DeleteNote`                                                                                                                            |
| Tags       | `crmCreate/ListTags`, `crmAssign/UnassignTag`, `crmListRecordTags`                                                                                     |
| Timeline   | `crmListTimeline`                                                                                                                                      |

The app does not re-implement CRM logic. These all come from the package:

- validation and authorization;
- lifecycle transitions;
- cascades: deleting a company detaches its contacts and deals, and deleting a contact removes its notes and unlinks its activities;
- date limits.

The app's Zod schemas mirror some of these rules only to show errors before a request is sent.

### TanStack Redact (ADR-0005)

`vite.config.ts` follows the [Redact Start guide](https://tanstack.com/redact/latest/docs/start) and uses
`redact()` with its defaults:

```ts
ssr: { noExternal: true },
plugins: [tailwindcss(), tanstackStart(), viteReact(), redact()],
```

- Redact replaces `react` and `react-dom` in the client and SSR bundles. The app keeps normal React imports.
- `ssr.noExternal: true` bundles server dependencies, so their React imports are redirected too.
- React Server Components are not used.
- The end-to-end tests fail on any browser console error, hydration mismatches included.

### UI components (ADR-0006)

shadcn/ui owns the look of every component (`src/styles.css`, `src/components/ui/`). The behavior comes from
one library per widget type:

| Widget                                                                             | Behavior                   | Files                                                                  |
| ---------------------------------------------------------------------------------- | -------------------------- | ---------------------------------------------------------------------- |
| Dialog, alert dialog, dropdown menu, select, sheet, sidebar, tabs, tooltip, avatar | Base UI (`@base-ui/react`) | `src/components/ui/*.tsx`                                              |
| Combobox (record pickers searched on the server)                                   | UI SDK (`@ui-sdk/react`)   | `src/components/ui/combobox.tsx`, `src/components/record-combobox.tsx` |

**Record pickers.** The company picker (contact form, deal form, activity dialog) and the contact picker
(linking contacts to a deal) are `RecordCombobox`. It follows the "Async Search" pattern of the installed UI SDK docs
(`node_modules/@ui-sdk/react/docs/components/combobox.md`):

- `useAsyncOptions` calls the server functions `searchCompanyOptions` and `searchContactOptions`. They are
  validated (`recordSearchSchema`), require a session and return at most 20 records. They use the same
  sanitized search as the list pages. Stale requests are aborted.
- `filter={false}`: the server matches and orders. Loading, error and empty states use `ComboboxStatus`
  and `ComboboxEmpty`. The clear button keeps focus in the input.
- The selected record is passed in as `{ value, label }` from the route loader, so the server HTML already shows
  its name (`itemToLabel`). With `name`, the selected id is in the server HTML as a hidden form control.
- List pages get company names for their rows from `getCompanyNames` (at most 100 ids per call). They no longer
  load every company.

**Wrapper.** `src/components/ui/combobox.tsx` wraps the UI SDK parts in shadcn style: `cn()`, shadcn tokens,
and the same sizes, focus ring and `aria-invalid` styles as `Input` and `Select`. UI SDK sets the
`data-slot` attributes. App code imports the wrapper, never `@ui-sdk/react` parts directly. The one
exception is the `useAsyncOptions` hook. `@import "@ui-sdk/core/layer.css";` is the first line of
`src/styles.css`. `web.css` is not imported.

**Popups in the top layer.** UI SDK popups render in place in the browser's top layer, next to Base UI's
portalled popups. These measures keep the two libraries working together:

- **Nested dismissal.** Inside a Base UI dialog, one Escape or one press on the backdrop used to close both the
  list and the dialog, and the form was lost. Both libraries listen on the document.
  - While a UI SDK popup is open, `src/components/ui/nested-popup.ts` claims each Escape and pointer press,
    in the capture phase on the window.
  - The Dialog, Sheet and AlertDialog wrappers cancel a claimed close and let the event through to UI SDK.
  - The record picker also sets `modal="pointer"`, so an outside press only closes the list.
  - Result: the first Escape or press closes the list and keeps the form; the second closes the dialog.
- **CSS variables.** The first UI SDK popup registers `--available-height` and `--available-width` page-wide as
  non-inheriting. The shadcn Select and DropdownMenu read Base UI's values by inheritance, so they would lose
  their max-height. As the UI SDK docs prescribe, `src/lib/ui-sdk-css.ts` registers both first, with
  `inherits: true`. `src/routes/__root.tsx` imports it before anything else.
- **Focus trap.** Base UI's focus guards return focus to a modal one animation frame late. A fast Tab could
  therefore escape to the page behind, which is `aria-hidden` but not `inert`. The Dialog, Sheet and AlertDialog
  popups trap Tab synchronously (`src/components/ui/focus-trap.ts`).
- **Child selectors.** A parent's child selectors, such as the shadcn `Field`'s `*:w-full`, also match the open
  popup. `RecordCombobox` therefore wraps the combobox in its own element.

The end-to-end tests cover each of these.

To add a UI SDK widget, follow [`AGENTS.md`](../../AGENTS.md#working-with-ui-sdk). Read the component's page
in `node_modules/@ui-sdk/react/docs/`, then add a shadcn-style wrapper in `src/components/ui/`.

### Security

- **Content Security Policy.** The app sets no CSP today. UI SDK adds its CSS at runtime, and its server HTML has
  inline `style` attributes, such as on the hidden form control. A future CSP therefore needs a style nonce
  (`<meta property="csp-nonce">`, or Vite's `html.cspNonce`) or `'unsafe-inline'` in `style-src`, plus
  `style-src-attr 'unsafe-inline'`. See "Content Security Policy" in
  `node_modules/@ui-sdk/react/docs/styling-and-animation.md`.

- **Server-only code.** The auth instance, database and environment live in `*.server.ts` files, which
  TanStack Start refuses to bundle for the browser. An e2e test checks that `dist/client` contains no
  server-only names or the secret.
- **Authorization.** Every CRM server function requires a session. Anonymous calls get 401, both through
  server functions and through `/api/auth/crm/*`.
- **Sign-up.** Closed after the first account. This is enforced in a database hook, including for
  concurrent requests (tested).
- **CSRF.** Server function calls must be same-origin: `createCsrfMiddleware` in `src/start.ts`, filtered to
  server functions. Cross-site calls get 403 (tested). Better Auth checks the origin of its own
  endpoints against `BETTER_AUTH_URL`.
- **Validation.** Every server function validates its input with Zod before calling the CRM, which
  validates again.
- **Redirects.** `?redirect=` only accepts a same-origin path. Absolute and protocol-relative URLs,
  backslashes, whitespace and control characters fall back to `/dashboard` (`src/lib/safe-redirect.ts`).
- **Rate limiting.** Per client IP, from a header clients cannot forge (see
  [Rate limiting](#rate-limiting-and-reverse-proxies)).
- **Forms.** They use `method="post"` and stay disabled until hydrated, so credentials never end up in a URL.
  After a failed submit, focus moves to the first invalid field, or to the error message.

## Known limitations

- **Times are in UTC.** Activity date inputs and displayed times are UTC and labelled "UTC", so
  server-rendered and hydrated output always match. Per-user time zones are not implemented.
- **Dashboard counts** walk the CRM list endpoints, because the CRM API has no count endpoint, and stop at 1,000.
  - Larger counts show as `1,000+`.
  - The stage breakdown then covers the 1,000 most recent contacts.
  - The open pipeline value then covers the 1,000 most recent open deals.
- **Pagination** is cursor-based, with "Next" and "First page". The CRM API returns no previous cursor.
- **Size limits:**
  - record pickers show the 20 best matches (the newest records before typing): type to narrow;
  - the deal board shows up to 100 deals per stage;
  - a deal shows up to 50 linked contacts.
- **Search** is case-insensitive for ASCII letters only, because SQLite `LIKE` is.
  - The record pickers search word by word: every word (at most 4) must appear in one of the fields, so
    "Ada Lovelace" finds the contact. The list pages search for the whole term.
  - The CRM rejects `%`, `_` and `\` in search terms.
  - The app therefore searches for the longest part of the term between those characters. For example,
    `first_last` searches for `first`.
- **"Error: aborted" in the server log.** Node logs it when the browser cancels a request: a navigation cancels
  a running route loader (for example, a quick second click), or a newer picker search replaces one. It is
  harmless: nobody uses the cancelled response, and no status changes.
- **A Select inside a dialog:** while a Select's list is open, one click on the dialog's backdrop closes both
  the list and the dialog. This is Base UI's own behavior (the same without UI SDK). The record pickers, which
  use UI SDK, close only their list on the first click.
- **CRM dates** must be between 1970-01-02 and 2038-01-18, a portability limit of the CRM package.
- **Not included:** email verification, password reset, custom attributes, segments and webhooks. The
  CRM package supports the last three; enabling one adds tables (`npm run db:migrate`).
- **shadcn setup.** It was scaffolded with `shadcn init` and the preset `b27Gdxdw`. `components.json`
  has the style `base-rhea`.
- **`src/components/ui/spinner.tsx`** has one change from the generated file: its props are typed as the
  icon's props, because the generated type did not compile.

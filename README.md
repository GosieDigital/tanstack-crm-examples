# TanStack CRM Examples

Production-quality reference applications for building a CRM with TanStack Start, TanStack Redact,
Better Auth and [`@gosiedigital/better-auth-crm`](https://www.npmjs.com/package/@gosiedigital/better-auth-crm).

The apps show how these libraries fit together in real code. All data comes from the database through
the CRM package; there is no mock data.

## Apps

| App      | Path                               | What it shows                                              |
| -------- | ---------------------------------- | ---------------------------------------------------------- |
| Solo CRM | [`apps/solo-crm`](apps/solo-crm)   | One operator, single-tenant CRM on SQLite (`node:sqlite`). |

Each app is a **standalone npm project** with its own `package-lock.json` ([ADR-0001](docs/decisions/0001-repository-structure.md)).
There is no workspace and no root `package.json`. Each app's README covers its features, setup and architecture.

## Stack

- **[TanStack Start](https://tanstack.com/start)**: file-based routing, SSR and typed server functions.
- **[TanStack Redact](https://tanstack.com/redact)**: the React runtime for SSR and hydration.
- **[Better Auth](https://better-auth.com)** with **[`@gosiedigital/better-auth-crm`](https://github.com/GosieDigital/better-auth-crm)**:
  authentication, and contacts, companies, deals, activities, notes, tags and the timeline.
- **[shadcn/ui](https://ui.shadcn.com)** (preset `b27Gdxdw`, style `base-rhea`) on **[Base UI](https://base-ui.com)**,
  and **[UI SDK](https://github.com/vercel-labs/ui)** for interaction-heavy widgets.
- **[Tailwind CSS](https://tailwindcss.com)** v4, strict TypeScript, zod, Vitest and Playwright.

## UI architecture

The UI architecture is described in [ADR-0006](docs/decisions/0006-ui-sdk-alongside-shadcn.md). Each layer has
one owner:

| Layer                                                                          | Owner                                         | Where                                  |
| ------------------------------------------------------------------------------ | --------------------------------------------- | -------------------------------------- |
| Visual design: tokens, classes, look of every component                        | shadcn/ui                                     | `src/styles.css`, `src/components/ui/` |
| Behavior of dialog, alert dialog, dropdown menu, select, sheet, sidebar, tabs, tooltip, avatar | Base UI, through the shadcn components | `src/components/ui/*.tsx`              |
| Behavior of combobox (async record pickers searched on the server)             | UI SDK (`@ui-sdk/react`)                      | `src/components/ui/combobox.tsx`       |
| Layout and one-off styling                                                     | Tailwind                                      | components and routes                  |

- Each widget type uses one behavior library. A widget type is never built with both Base UI and UI SDK.
- New interaction-heavy widgets (combobox, token input, date input, tree, …) start from UI SDK.
- UI SDK components are wrapped in shadcn style in `src/components/ui/`. The wrappers use `data-slot`, `cn()`
  and the shadcn tokens. App code imports the wrapper.

### Using UI SDK in a new app

1. Install exact versions in the app: `npm i -E @ui-sdk/react @ui-sdk/core`.
2. Make `@import "@ui-sdk/core/layer.css";` the first line of the global stylesheet, above
   `@import "tailwindcss";`. Do not import `@ui-sdk/core/web.css`: shadcn provides the look.
3. Before any UI SDK part can mount, register `--available-height` and `--available-width` with
   `inherits: true`. Otherwise Base UI popups lose their max-height. Solo CRM does this in `src/lib/ui-sdk-css.ts`,
   imported first in `src/routes/__root.tsx`.
4. Import components from their entries, such as `@ui-sdk/react/combobox`. Never import from a package root or
   from `@ui-sdk/core/internal/*`.
5. Write a shadcn-style wrapper in `src/components/ui/`. Copy the classes of the closest shadcn component.
   `apps/solo-crm/src/components/ui/combobox.tsx` is an example.
6. Use the installed docs as the API reference: `node_modules/@ui-sdk/react/docs/llms.txt` and the component's
   page. Coding agents also use the `ui-sdk` skill in `.claude/skills/ui-sdk` (see [`AGENTS.md`](AGENTS.md)).
7. UI SDK popups render in place, in the browser's top layer:
   - Inside a Base UI dialog, check focus, Escape, outside press and stacking. Solo CRM's dialog wrappers leave
     an Escape or outside press to an open UI SDK list and trap Tab synchronously.
   - A parent's child selectors (`*:w-full`, `space-y-*`) also match the open popup.

## Development

Requirements: Node.js 22 (see each app's `.nvmrc`) and npm.

```sh
cd apps/solo-crm
npm ci
cp .env.example .env   # then set BETTER_AUTH_SECRET (at least 32 characters)
npm run db:migrate
npm run dev            # http://localhost:3000
```

Run every command inside the app folder. Before handing over a change, run the same checks as CI:

```sh
npm ci && npm run lint && npm run typecheck && npm run check && npm test && npm run build && npm run test:e2e
```

## Continuous integration

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on pull requests to `main` and on pushes to
`main`. There is one job pair per app:

| Check            | Runs                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------- |
| `checks (<app>)` | `npm ci`, lint, typecheck, format check, unit and integration tests, production build |
| `e2e (<app>)`    | Playwright against the production build on a fresh SQLite database (after `checks`)   |

- To add an app, add it to both `matrix.app` lists.
- The workflow has read-only permissions and needs no repository secrets.
- Actions are pinned to full commit SHAs.
- Use the check names above in branch protection.

## Repository layout

```
apps/<name>/          Standalone example apps
docs/decisions/       Architecture decision records (ADRs)
AGENTS.md, CLAUDE.md  Instructions for coding agents
.claude/skills/       Agent skills (ui-sdk), pinned in skills-lock.json
.github/workflows/    CI
```

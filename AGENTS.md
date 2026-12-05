# AGENTS.md

Instructions for coding agents working in this repository. People are welcome to read it too.

## Repository

- Each example app lives in `apps/<name>` and is a **standalone npm project** with its own
  `package-lock.json` (ADR-0001). There is no workspace and no root `package.json`. Run every command
  inside the app folder.
- Pin dependencies **exactly** (`npm i -E`). Add a dependency only when the app needs it.
- Architecture decisions are in `docs/decisions/`. Read the relevant ADR before changing what it covers.
  Changing a decision means updating or adding an ADR first.
- Before you hand over a change, run the same checks as CI, from `apps/<name>`:

  ```sh
  npm ci && npm run lint && npm run typecheck && npm run check && npm test && npm run build && npm run test:e2e
  ```

- CI (`.github/workflows/ci.yml`) runs these as the checks `checks (<app>)` and `e2e (<app>)`. Actions are
  pinned to full commit SHAs. Keep them pinned when you update one.

## App conventions (Solo CRM)

- Server-only code lives in `*.server.ts` files. Secrets are read only through `src/lib/env.server.ts`.
- Data flows through typed server functions (`src/server/*.functions.ts`). Each one has a zod `.validator`
  and `authMiddleware`, and calls `auth.api.crm*` through `crmCall`. The browser never calls CRM endpoints.
- Do not re-implement logic that `@gosiedigital/better-auth-crm` already provides.
- No mock or fake data in the UI.

## UI: which library owns what (ADR-0006)

| Layer | Owner | Where |
| --- | --- | --- |
| Visual design: tokens, Tailwind classes, look of every component | shadcn/ui, preset `b27Gdxdw` (style `base-rhea`) | `src/styles.css`, `src/components/ui/` |
| Behavior of dialog, alert dialog, dropdown menu, select, sheet, sidebar, tabs, tooltip, avatar | Base UI (`@base-ui/react`), through the shadcn components | `src/components/ui/*.tsx` |
| Behavior of combobox (async, server-searched record pickers) | UI SDK (`@ui-sdk/react`) | `src/components/ui/combobox.tsx` |
| Layout and one-off styling | Tailwind | components and routes |

Rules:

- **One behavior library per widget type.** Never build a widget type with both Base UI and UI SDK.
  Replacing a Base UI widget with UI SDK requires an ADR-0006 update and a concrete advantage.
- **New interaction-heavy widgets** (combobox, token input, date input, tree, …) start from UI SDK.
- **Wrap UI SDK components in shadcn style** in `src/components/ui/`: `data-slot`, `cn()`, shadcn tokens.
  App code imports the wrapper and never styles UI SDK parts ad hoc.
- **CSS.** `@import "@ui-sdk/core/layer.css";` stays the first line of `src/styles.css`. Do not import
  `@ui-sdk/core/web.css`: shadcn provides the look.
- **Imports.** Import UI SDK components from their entries, e.g. `@ui-sdk/react/combobox`. Never import
  from a package root or from `@ui-sdk/core/internal/*`.

### Working with UI SDK

1. If the `ui-sdk` skill is available (`.claude/skills/ui-sdk`, installed with `npx skills add`; see
   `skills-lock.json`), follow it first.
2. Read `apps/<app>/node_modules/@ui-sdk/react/docs/llms.txt` (the index).
3. For a component, read its page, e.g. `docs/components/combobox.md`. Don't read the whole `docs/` folder.
4. For a custom component, read `docs/rendering.md` and search `docs/core.md` by heading (it is very large).
5. **The installed docs are the API reference.** They match the installed version; online examples may not.
   Don't read compiled `dist/*.js`.
6. UI SDK popups use the browser's top layer. Inside a Base UI modal dialog, check focus, Escape and
   stacking for each use (the e2e tests do this for the activity dialog).
   - Escape: an open UI SDK list claims the key (`src/components/ui/escape-claim.ts`), and the `Dialog` wrapper
     then leaves the key to it. A new Base UI layer that can hold a UI SDK popup needs the same check.
   - Popups render in place, so a parent's child selectors (`*:w-full`, `space-y-*`) match them. Wrap the widget
     in its own element inside such a parent, as `record-combobox.tsx` does inside `Field`.

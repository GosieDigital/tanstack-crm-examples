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
- **CSS variables.** `src/lib/ui-sdk-css.ts` registers `--available-height` and `--available-width` with
  `inherits: true`, and `src/routes/__root.tsx` imports it first. Never remove it. Without it, the first UI SDK
  popup makes them non-inheriting page-wide, and the shadcn Select and DropdownMenu lose their max-height.
  A new app that uses UI SDK next to Base UI needs the same module.
- **Nesting popups across libraries.** Never put one library's popup inside the other's modal layer without
  dismiss coordination and e2e tests for Escape and outside press. A UI SDK popup inside a Base UI Dialog,
  Sheet or AlertDialog works only through those wrappers (`guardNestedPopups` in
  `src/components/ui/nested-popup.ts`). The first Escape or outside press closes the popup and the second
  closes the layer.

### Working with UI SDK

1. If the `ui-sdk` skill is available (`.claude/skills/ui-sdk`, installed with `npx skills add`; see
   `skills-lock.json`), follow it first.
2. Read `apps/<app>/node_modules/@ui-sdk/react/docs/llms.txt` (the index).
3. For a component, read its page, e.g. `docs/components/combobox.md`. Don't read the whole `docs/` folder.
4. For a custom component, read `docs/rendering.md` and search `docs/core.md` by heading (it is very large).
5. **The installed docs are the API reference.** They match the installed version; online examples may not.
   Don't read compiled `dist/*.js`.
6. UI SDK popups use the browser's top layer. Inside a Base UI modal layer, check focus, Escape, outside press
   and stacking for each use. The e2e tests do this for the activity dialog.
   - Escape and outside press: while a UI SDK popup is open, `src/components/ui/nested-popup.ts` claims the
     event. The Dialog, Sheet and AlertDialog wrappers then leave it to the popup. The record picker also uses
     `modal="pointer"`.
   - Tab: the modal layers' popups trap Tab synchronously (`src/components/ui/focus-trap.ts`). Base UI's own
     focus guards act one frame late. On a new modal layer, spread `{...props}` first and then set
     `onKeyDown={withTabTrap(props.onKeyDown)}`, so a caller's handler never replaces the trap.
   - Popups render in place, so a parent's child selectors (`*:w-full`, `space-y-*`) match them. Wrap the widget
     in its own element inside such a parent, as `record-combobox.tsx` does inside `Field`.

### Updating the `ui-sdk` skill

The skill in `.claude/skills/ui-sdk` must match the installed `@ui-sdk/*` version. Today it is byte-identical to
`node_modules/@ui-sdk/core/skills/ui-sdk` of `0.1.0-beta.24`. After you upgrade `@ui-sdk/*`, reinstall it from
the repository root:

```sh
DISABLE_TELEMETRY=1 npx skills@latest add vercel-labs/ui --skill ui-sdk --agent claude-code --copy -y
```

The CLI fetches the skill from GitHub `main`, not from the installed version. After reinstalling:

1. Diff `.claude/skills/ui-sdk` against `apps/<app>/node_modules/@ui-sdk/core/skills/ui-sdk`.
2. If they differ, keep the copy that matches the installed package.
3. Commit the folder together with `skills-lock.json`.

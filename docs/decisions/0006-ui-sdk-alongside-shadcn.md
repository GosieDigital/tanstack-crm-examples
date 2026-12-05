# 0006 — UI SDK alongside shadcn/ui: one behavior library per widget

Status: Accepted (2026-12-05)

## Context
The shadcn preset `b27Gdxdw` (style `base-rhea`) renders its interactive components on **Base UI**
(`@base-ui/react`): dialog, alert-dialog, dropdown-menu, select, sheet, tabs, tooltip, … The project now adopts
**UI SDK** (`@ui-sdk/react` + `@ui-sdk/core`, 0.1.0-beta), an unstyled, accessible behavior library covering many of
the same widget types. UI SDK popups use the browser top layer (`popover`), no portals, no providers.
Two behavior libraries for the same widget type would produce inconsistent keyboard, focus and dismissal behavior.

## Decision
- **shadcn/ui** owns the visual design system: tokens, Tailwind classes, component look, and the components that
  already exist in `src/components/ui/` (Base UI-backed). They stay.
- **UI SDK** is used where it provides behavior the current system lacks or does poorly. First adoption:
  an **async, server-searched Combobox** for record pickers (company, contact), replacing selects capped at 500
  options. New interaction-heavy widgets (combobox, token input, date input, tree, …) start from UI SDK.
- **One behavior library per widget type.** A widget type is backed by either Base UI (via shadcn) or UI SDK —
  never both. The mapping is documented in the root README and AGENTS.md. Replacing an existing Base UI widget
  with UI SDK requires an ADR update and a concrete advantage.
- UI SDK components are wrapped as shadcn-style files in `src/components/ui/` (`data-slot`, `cn()`, shadcn tokens),
  so app code never styles UI SDK parts ad hoc.
- CSS: `@import "@ui-sdk/core/layer.css";` above `@import "tailwindcss";`. **`@ui-sdk/core/web.css` is not
  imported** — the shadcn styles are the look; no second visual reset.
- Agents use the installed docs (`node_modules/@ui-sdk/react/docs/llms.txt` + the component page) as the API
  reference (AGENTS.md).

## Consequences
- Beta dependency, pinned exactly; upgrades are deliberate.
- Top-layer popups inside Base UI modal dialogs must be verified (focus, dismissal, stacking) for each use.
- UI SDK registers `--available-height` / `--available-width` as non-inheriting custom properties document-wide
  when its first popup mounts, which breaks Base UI popups that read them by inheritance. Every app registers them
  first with `inherits: true` from the root route (`src/lib/ui-sdk-css.ts`). Found in the Phase 2 pre-review.
- Nesting one library's popup inside the other library's modal layer (e.g. a UI SDK Combobox inside a Base UI
  Dialog) creates two dismiss stacks: one Escape would close both. Allowed only through the shared dismiss
  coordination in the dialog wrappers, with e2e coverage of the Escape and outside-click sequences.
- Future example apps inherit the same split.

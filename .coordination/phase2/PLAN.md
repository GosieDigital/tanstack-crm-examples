# Phase 2 — CI + UI SDK (ORCHESTRA plan, binding)

Base: PR #1 head `8658b5f` (branch `claude/eloquent-meitner-gxh50d`). BUILDER works on `claude/peaceful-hawking-a3jl4p`
after merging that head. ORCHESTRA integrates into the PR branch only after PRÜFER approves.

## Verified facts (Phase 1)
- GitHub: default branch is still `claude/eloquent-meitner-gxh50d` (settings writes blocked for agents → manual).
  `main` = 65bca44. No rulesets, no branch protection, no workflows. PR #1 open, clean.
- App: npm, lockfile `apps/solo-crm/package-lock.json`, `.nvmrc` = 22. Scripts: lint, typecheck, check (prettier),
  test (vitest), build, test:e2e (playwright, builds + `npm start`), db:migrate.
- React 19.3.1, @types/react 19.3.3. `@ui-sdk/react` / `@ui-sdk/core` 0.1.0-beta.24: peers react/react-dom >=19,
  @types/react >=19.2.10, @ui-sdk/core ^0.1.0-beta.24 → compatible.
- shadcn components on Base UI: alert-dialog, avatar, badge, breadcrumb, button, dialog, dropdown-menu, input, select,
  separator, sheet, sidebar, tabs, tooltip. Record pickers: companies.functions.ts:52-66, contacts.functions.ts:122-137
  (first 500) used through select-field.tsx / contact-form.tsx / activity-dialog.tsx (activity dialog = Base UI Dialog).
- UI SDK popups use the top layer; docs ship in node_modules (llms.txt, docs/components/*.md, core.md, rendering.md,
  server-rendering.md, styling-and-animation.md, popups.md, forms.md).

## A. CI (`.github/workflows/ci.yml`)
- Triggers: `pull_request` (branches: [main]), `push` (branches: [main]). `permissions: contents: read`.
  `concurrency: ci-${{ github.ref }}`, cancel-in-progress for PRs.
- Job `app` with `strategy.matrix.app: [solo-crm]` (future apps add a line), `defaults.run.working-directory: apps/${{ matrix.app }}`,
  `timeout-minutes: 15`, ubuntu-latest:
  checkout → setup-node (`node-version-file: apps/${{ matrix.app }}/.nvmrc`, `cache: npm`,
  `cache-dependency-path: apps/${{ matrix.app }}/package-lock.json`) → `npm ci` → `npm run lint` → `npm run typecheck`
  → `npm run check` → `npm test` → `npm run build`.
- Job `e2e` (needs: app, timeout 20): same setup, `npx playwright install --with-deps chromium` (version from the lockfile's
  @playwright/test), `npm run test:e2e`; upload the Playwright report as an artifact only on failure.
  Env for tests is generated in the job (random secret); no repository secrets needed.
- All actions pinned to full commit SHAs with a `# vX.Y.Z` comment (actions/checkout, actions/setup-node,
  actions/upload-artifact — resolve SHAs via `gh api repos/actions/<name>/git/ref/tags/<tag>`). No other third-party actions.
- Check names must be stable for branch protection: document them (e.g. `CI / app (solo-crm)`, `CI / e2e (solo-crm)`).
- Risk: pushing `.github/workflows/*` may require a token with `workflow` scope; if the push is refused, report immediately.

## B. UI SDK
1. `npm i -E @ui-sdk/react@0.1.0-beta.24 @ui-sdk/core@0.1.0-beta.24` in apps/solo-crm. No other new deps
   (icons: existing @remixicon/react).
2. Skill: run `npx skills@latest add vercel-labs/ui --skill ui-sdk` from the repo root; commit the installed skill files
   it creates (check location and license); verify the skill is discoverable.
3. Root `AGENTS.md` (+ `CLAUDE.md` containing `@AGENTS.md`): repo rules + UI SDK guidance exactly as required
   (skill first; read node_modules/@ui-sdk/react/docs/llms.txt; the component's page; for custom components
   core.md + rendering.md; installed docs are authoritative; don't read the whole docs dir) + the widget→library
   mapping from ADR-0006.
4. CSS: `@import "@ui-sdk/core/layer.css";` as the FIRST line of src/styles.css (above tailwindcss). Do NOT import web.css.
5. `src/components/ui/combobox.tsx`: shadcn-style wrapper over `@ui-sdk/react/combobox` (data-slot, cn(), shadcn
   tokens matching the existing Select/Input look; focus ring, invalid state via aria-invalid, sizes as Input).
6. Async record picker (`src/components/record-combobox.tsx` or similar) using the documented "Async Search" pattern:
   server functions `searchCompanyOptions` / `searchContactOptions` (zod-validated, POST or GET as appropriate, auth
   middleware, query model via the existing sanitized search, limit ~20) replacing the 500-cap option loaders where
   used: company picker in contact form, company + contacts pickers in deal form/linking, activity dialog record
   pickers (inside a Base UI Dialog — verify). Must work in forms (hidden input / form value), show the current
   selection label on edit pages (SSR), allow clearing, loading/empty/error states.
7. Keep every other widget on its current shadcn/Base UI implementation. No global UI SDK imports.
8. Tests: unit tests for the new server fns' validation; e2e: pick a company by typing in contact form (keyboard only:
   type, ArrowDown, Enter), clear selection, combobox inside the activity dialog (Escape closes popup first, then dialog),
   SSR shows selected label on direct load of an edit page, no console errors. All existing tests stay green.
9. Docs: root README (purpose, apps overview, stack, UI architecture shadcn vs UI SDK vs Tailwind, dev setup, CI overview,
   how future apps use UI SDK); app README updates (picker limitation removed; UI SDK section).

## Acceptance
CI workflow valid (actionlint-clean if available locally), runs green on PR #1 after integration; npm ci/lint/typecheck/
check/test/build/e2e green locally; combobox keyboard + screen-reader semantics per UI SDK docs; works under Redact
(SSR + hydration + client nav); no regression of the 62 tests / 10 e2e; no Critical/High open.

## ORCHESTRA reference (for cross-checking BUILDER, resolved via git ls-remote 2026-12-05)
- actions/checkout v7.0.1 = 3d3c42e5aac5ba805825da76410c181273ba90b1
- actions/setup-node v7.2.0 = 8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
- actions/upload-artifact v7.0.2 = cf430e030ddbb5b0abf93d22962f4752f3646cd9

## Decisions during Phase 2
- P2-D1 (16:26) PRÜFER P2-H1 (High): UI SDK registers `--available-height/width` with `inherits:false` document-wide on first popup mount → shadcn/Base UI Select/DropdownMenu popups lose max-height. Fix binding: `src/lib/ui-sdk-css.ts` registers both with `inherits:true` (guarded, idempotent), side-effect import at top of `src/routes/__root.tsx`; AGENTS.md rule; viewport-bounds e2e. P2-M1 (Medium): async combobox must show label, not id, after pick (object values or label cache) + e2e.
- P2-D2 BUILDER's CI (9ad8d19) inspected by ORCHESTRA: SHAs match ORCHESTRA's reference; actionlint not run by BUILDER → PRÜFER validates.
- P2-D3 (16:35) PRÜFER pre-review 10-phase2-prereview.md (54afd8e). P2-H2 (High): UI SDK Combobox in Base UI modal Dialog — one Esc/backdrop click closes both (two dismiss stacks). Decision: keep UI SDK combobox; build dismiss coordination once into ui/dialog.tsx (nested-popup context, details.cancel()) + Combobox modal="pointer"/controlled open; e2e for Esc and click sequences. Rejected alternative: Base UI combobox inside dialogs (violates one-library-per-widget). P2-M2 (pre-existing Tab leak from modal Dialog): genuine defect → fix in wrapper + e2e. P2-M3 skill: keep CLI install (user-mandated), diff vs node_modules/@ui-sdk/core/skills/ui-sdk, document DISABLE_TELEMETRY update. L1 fix (forbidOnly), L2 accept+doc (CSP inline styles), L3 accept (double build).
- P2-D4 (16:50) BUILDER 9388c78 (Phase 2b) crossed with P2-D1/D3 messages. ORCHESTRA grep: P2-H1 missing, P2-H2 outside-press missing (Escape solved via escape-claim — accepted), P2-M2 missing, L1 missing, AGENTS rules missing → REWORK-P2 issued. Deviations accepted: getCompanyNames (labels/filters, ≤100 ids), escape-claim mechanism, popup wrapper div (Field *:w-full), Link disabled until picked. PRÜFER 3a reviewing stable parts of 9388c78.
- P2-D5 (20:17) PRÜFER 11-phase2-review-9388c78.md (669687d): REJECTED pending REWORK-P2. New: P3-M1 (multi-token contact search) fix; P3-L1 (404 status on rendered pages) fix; P3-L2 (listbox accessible name) fix; P3-L3 (stale results pickable in error state) fix; P3-L4 (PII in access log via GET) fix → POST; P3-L5 ("Error: aborted" from cancelled loaders) accepted + documented.
- P2-D6 (20:35) PRÜFER 12-rework-p2-b270067.md (268352a): P2-H1, P2-H2, P2-M2 FIXED at runtime, L1 done, no listener leaks, no side effects. O1 (Base UI Select in Base UI Dialog closes both on one backdrop click — identical in baseline, Base UI behavior) ACCEPTED + documented; O2 (trapTab overridden by caller onKeyDown) FIX; O3 ACCEPTED. Pending: BUILDER P3 SHA.

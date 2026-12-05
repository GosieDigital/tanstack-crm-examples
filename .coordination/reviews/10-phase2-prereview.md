# 10 — Phase 2 pre-review (CI + UI SDK), Phase 1b de-risking

Reviewer: PRÜFER · Date: 2026-12-05 · Base: `claude/peaceful-hawking-a3jl4p` @ `8f081e9` (the approved app).
Method:
- I made a scratch copy of the app and added `@ui-sdk/react` + `@ui-sdk/core` `0.1.0-beta.24`, pinned exactly.
- I added prototype routes (`/proto`, `/proto2`, `/proto3`) with an async, server-searched Combobox: a `createServerFn` GET over 2,000 companies. One Combobox is on the page, one is inside the shadcn (Base UI) Dialog, next to shadcn Selects and a DropdownMenu.
- Everything ran as a **prod build** (`vite build` + `srvx`), driven in Chromium with Playwright.
- I made no app changes; the prototypes stay in my scratch directory.

## 1. Summary

| ID | Sev | Area | One line |
|---|---|---|---|
| P2-H1 | **High** | UI SDK × shadcn | Mounting any UI SDK popup makes `--available-height/width` non-inheriting for the whole document, so every shadcn Select and DropdownMenu loses its viewport cap |
| P2-H2 | **High** | UI SDK × Base UI Dialog | With the Combobox open inside the Dialog, **one** Escape or **one** backdrop click closes the popup **and** the Dialog, losing the form |
| P2-M1 | Medium | Combobox integration | Async items + `itemToLabel` → after a pick, the input shows the raw **value** (`c-0120`) instead of the label |
| P2-M2 | Medium | a11y (**pre-existing**, in the approved app) | The Base UI modal Dialog does not trap Tab: focus leaves "Log activity" for the `aria-hidden` sidebar |
| P2-M3 | Medium | Skills | `skills add vercel-labs/ui` installs from GitHub `main`, not from the pinned beta.24; it symlinks by default and sends telemetry |
| P2-L1 | Low | CI | `playwright.config.ts` has no `forbidOnly` for CI, and the reporter is `list` only, with no failure artifact |
| P2-L2 | Low | CSP / SSR | UI SDK SSR emits inline `style` attributes (the hidden form textarea): a future CSP needs `style-src-attr 'unsafe-inline'` |
| P2-L3 | Low | CI | The e2e `webServer` runs `npm run build` itself; if the job also builds, it builds twice (only slower, still correct) |

I told ORCHESTRA about H1 immediately, and I'm sending H2 with this report.

## 2. Findings

### P2-H1 (High): UI SDK unregisters CSS-variable inheritance that shadcn/Base UI popups rely on
- **Where:** `@ui-sdk/core/dist/foundation/platform/style.js` `registerUninherited()` calls `CSS.registerProperty({ name, syntax: "*", inherits: false })` for `--available-height` and `--available-width` (`position.js:174`) when a popup part mounts. The registration is document-wide and permanent, so it survives client navigation. The React docs confirm this: Combobox › Styling, "The first popup registers both names for the whole page".
- **Why it breaks the app:** Base UI writes these variables on the **Positioner**, while shadcn's Popup is the child and reads them by inheritance:
  - `src/components/ui/select.tsx:86`: `max-h-(--available-height)`
  - `src/components/ui/dropdown-menu.tsx:42`: the same
- **Repro:** prod build, 600px viewport, `/proto3`: Select (`alignItemWithTrigger={false}`, 80 items) and DropdownMenu (60 items).

  | | Select popup | Menu popup |
  |---|---|---|
  | no Combobox mounted | 487px, `max-height: 487px` | 447px |
  | one Combobox **mounted** (never opened) | **2560px, `max-height: none`**, bottom at y=2670 | **1928px** |

  - Inheritance probe (a variable set on a parent, read on its child): `123px` on `/sign-in` and `/proto2`, and `""` on `/proto` once the Combobox has mounted.
  - The control build without Redact behaves the same, so the cause is CSS, not the runtime.
- **Fix (verified):** this is the remedy the UI SDK docs describe. At module level in `src/routes/__root.tsx`, before any ui-sdk part mounts:
  ```ts
  if (typeof CSS !== "undefined" && "registerProperty" in CSS) {
    for (const name of ["--available-height", "--available-width"]) {
      try { CSS.registerProperty({ name, syntax: "*", inherits: true }) } catch {}
    }
  }
  ```
  After the fix: Select 485px and menu 445px, both capped. UI SDK popups still size correctly, because UI SDK writes the variables on its own popup element.
- **Required test:** an e2e test that, on a page with the Combobox, opens a Select and the account menu and asserts each popup's box is inside the viewport.

### P2-H2 (High): nested dismissal across libraries (UI SDK popup inside a Base UI modal Dialog)
- **Repro** (`/proto`, prod, Chromium): open the Dialog, type into the Combobox so the popup opens, then:

  | Action | Combobox only | Expected (and what a Base UI Select in the same Dialog does) |
  |---|---|---|
  | Escape ×1 | popup **and Dialog** close (`onOpenChange reason=escape-key`) | popup closes, Dialog stays |
  | backdrop click ×1 | popup **and Dialog** close (`outside-press`) | popup closes, Dialog stays |

  - Baseline: a shadcn Select in the same Dialog closes only itself on Escape.
  - The control build **without Redact** shows the same result, so the cause is the two independent dismiss stacks, not Redact.
- **Impact:** the activity dialog is the first planned adoption. A user who presses Escape to close the suggestions loses everything typed in the dialog. This is a keyboard trap in reverse and an APG violation.
- **Workarounds that failed:**
  - `e.stopPropagation()` on the input's Escape: the popup stays open as well, because UI SDK listens at document level.
  - Cancelling the Dialog's close while a ui-sdk popup is open: Escape then does nothing at all.
- **Fix (verified):**
  1. On the Combobox, set `modal="pointer"`. The first outside click closes only the list and focus stays in the input; the second closes the Dialog and focus returns to the trigger.
  2. Make the Combobox `open` controlled. In the Dialog's `onOpenChange(open, details)`, if `details.reason === "escape-key"` and the Combobox is open, call `details.cancel()` and close the Combobox.

  Measured with both in place:
  - Esc 1: list closed, Dialog open, focus on the input.
  - Esc 2: Dialog closed, focus on "Log activity".
  - Click 1 and click 2: the same result.
  - Keyboard pick (type, then ↓, then Enter): it works, and the Dialog stays open.
- **Alternative that avoids the problem by design** (ORCHESTRA's call, ADR-0006): inside Base UI dialogs, use **Base UI's own Combobox**, the shadcn `combobox` component that the preset already uses, so there is one dismiss stack. Or move the activity dialog to UI SDK's Dialog. "One behaviour library per widget type" does not prevent this, because the conflict is between **nested layers** from different libraries. I suggest adding a rule to ADR-0006: *"never nest a popup from one library inside a modal layer from the other"*, unless the e2e tests in §5 cover it.

### P2-M1 (Medium): a selected async item shows its value, not its label
- `itemToLabel` is "the text a value shows, for values whose item isn't rendered, like async results". My first prototype only knew the initial label. After ↓↓Enter on "Company 120" the input read **`c-0120`** (the form value was correct).
- **Fix (verified):** keep a label cache filled from every result page (`labels.set(item.value, item.label)`), seeded with the server-provided initial `{value,label}`, and have `itemToLabel` read it. The input then shows "Company 120". Object values with `itemToValue` are an equivalent option.
- **Test:** assert the input **text** after a pick, after a reload of the edit page, and after client navigation back to it.

### P2-M2 (Medium, pre-existing): the modal Dialog does not trap Tab
- **In the approved app** (`8f081e9`, prod), "Log activity" on `/activities`, the Tab order is: `activity-type → title → description → occurredAt (7 segments) → activity-company → buttons → dialog-close → SPAN (focus guard, outside the dialog) → sidebar items (OUT)`. The sidebar has `aria-hidden="true"` but no `inert`, so focus lands in hidden content (WCAG 2.4.3 / 4.1.2; APG dialog pattern).
- The same happens in the prototype **with and without Redact** and **with and without UI SDK**, so it is not caused by Phase 2. It is in Base UI 1.9.0 as integrated here; the exact root cause is not isolated.
- I missed this in rounds 1–4: I tested focus-to-first-invalid, not wrap-around. It should be fixed or explicitly accepted in Phase 2, and a Tab-wrap e2e test added.

### P2-M3 (Medium): the skills CLI
I read this statically from the `skills@1.10.1` tarball. Running the CLI here was **blocked by this session's safety classifier**, so I did not execute it.
- **Writes:**
  - The canonical copy goes to `./.agents/skills/ui-sdk/`.
  - For Claude Code (`-a claude-code`), `./.claude/skills/ui-sdk`, which is a **symlink** to the canonical copy by default (`--copy` gives real files).
  - A `skills-lock.json` (v2) with `commit` and a content `computedHash`.
  - The project scope is the current directory, so run it from the **repo root**, where Claude Code discovers project skills in `.claude/skills/<name>/SKILL.md`.
- **Content:** `SKILL.md` + 8 reference files, about 82 KB. The same skill **already ships inside `@ui-sdk/core@0.1.0-beta.24`** (`node_modules/@ui-sdk/core/skills/ui-sdk/`).
- **License:** the skill is Apache-2.0 (the `@ui-sdk/core` LICENSE). The CLI is MIT.
- **Risks:**
  - `add vercel-labs/ui` takes the skill from the repo's **default branch**, which can describe APIs newer than the pinned beta.24.
  - Symlinks committed to git break on Windows checkouts without symlink support.
  - The CLI sends **anonymous telemetry**, including repo/skill ids for public repos, and calls a skills.sh security audit.
  - The skill becomes standing agent instructions: tests for every task, a comment policy, and "offer to file a GitHub issue" (only after a user yes).
- **Recommendation:**
  - Pin the source: `npx skills add vercel-labs/ui@<tag matching 0.1.0-beta.24> --skill ui-sdk -a claude-code --copy -y`, with `DISABLE_TELEMETRY=1`. Or vendor the copy from `@ui-sdk/core/skills/ui-sdk`, or use `npx skills sync`, so the skill version always matches the lockfile.
  - Commit `skills-lock.json`.
  - Review the skill text like code on every update.
  - Make sure root `AGENTS.md`/`CLAUDE.md` don't contradict it. Repo rules win; say so explicitly.

### P2-L1 – L3
- **L1:** add `forbidOnly: !!process.env.CI` and, on CI, `reporter: [["list"], ["html", { open: "never" }]]` plus `upload-artifact` of `playwright-report/` and `test-results/` with `if: failure()`.
- **L2:** the SSR markup includes `style="position:absolute;…"` on `textarea[data-slot=combobox-form-input]`. There is no CSP today; note it for later hardening (UI SDK docs: `style-src-attr 'unsafe-inline'`).
- **L3:** the e2e job can skip a separate build step, because the `webServer` already runs `rm db → migrate → build → start`.

## 3. What I verified as OK

**1. Redact 0.3.1 + Start 1.170 + UI SDK**
- Redact implements every React API that `@ui-sdk/react` imports: `useSyncExternalStore`, `useId`, `useInsertionEffect`, `useLayoutEffect`, `createPortal`, `flushSync`, `cloneElement`, `Children`, `isValidElement`. The default `redact()` feature set is unchanged.
- **SSR:** the server HTML contains `<input role="combobox" … value="Company 42" aria-expanded="false">` and a hidden `textarea name="companyA">c-0042</textarea>`, so the selected label is server-rendered and the form value is submitted.
- **Hydration and client navigation:** both work. A `/proto` → `/proto2` → `/proto` round-trip re-renders the label, and the popup works afterwards.
- **Keyboard:** typing works. ↓ moves `aria-activedescendant` ("Company 120"). Enter selects; the list closes and focus stays on the input. Escape closes the list.
- **ARIA:** `aria-expanded`, `aria-controls` → `role=listbox`, `role=option`, and `ComboboxStatus` with `role=status aria-live=polite`.
- **Errors:** 0 `pageerror` and 0 console errors or warnings in every run.
- **Popup:** a native `popover="manual"` in the **top layer**, `position: fixed`. Inside the Base UI Dialog it is not inert, and hit-testing reaches it. A mouse pick inside the Dialog works and the Dialog stays open.
- **Styling:** the popup must use `w-(--anchor-width) max-h-(--available-height) overflow-auto` itself. Without them, my first prototype list flipped above the input and ran off the top of the screen (y=−67).

**2. CSS**
- `layer.css` (563 bytes) declares `@layer ui-sdk` first, plus `:where()` rules for `[data-slot][hidden]` and `[data-mirror]`. It has no conflict with Tailwind preflight or `shadcn/tailwind.css`.
- Neither file styles `[popover]`. Preflight's `margin: 0` on `*` overrides the UA `margin: auto` for popovers, but UI SDK positions with `inset`, and I measured correct positions.
- `web.css` (87 KB of theme and component styles) must stay un-imported, as planned.
- shadcn's `data-open` variant also matches UI SDK's `data-open`, which is consistent.
- The only real conflict is **H1**.

**3. Install:** `npm install --save-exact` of both packages gave no peer warnings and 0 vulnerabilities, with React 19.3.1 and @types/react 19.3.3, inside the peers (`>=19`, `>=19.2.10`). Neither package has runtime dependencies. `tsc --noEmit` passes.

**4. CI on a clean runner.** I simulated it with a fresh clone at `8f081e9`:
- No `data/` directory, no `.env`, `env -i` with only PATH/HOME and `CI=true`.
- Steps: `npm ci`, `lint`, `typecheck`, `check`, `npm test`, `build`, `test:e2e`. **All exit 0; e2e 10/10.**
- `db.server.ts:16` creates `data/`. `E2E_SECRET` is generated, and `BETTER_AUTH_URL`/`PORT` come from `playwright.config.ts`.
- **Required env for CI:** none. Don't set repository secrets for it.
- `tsconfig.json` uses `include`, not `files: []`, so `tsc --noEmit` really checks (the UI SDK skill warns about this).
- `.nvmrc` = 22, `engines.node >= 22.13`.

## 4. CI design: recommendations

I read these from the public GitHub release and tags pages (via the fetch tool) on 2026-12-05, without opening the individual commit pages. BUILDER must re-check each SHA against the tag before committing.

| Action | Latest tag | Commit SHA (tag target) |
|---|---|---|
| actions/checkout | v7.0.1 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| actions/setup-node | v7.2.0 | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| actions/upload-artifact | v7.0.2 | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |

- Pin as `uses: actions/checkout@<sha> # v7.0.1`.
- `permissions: contents: read` at workflow level, and `persist-credentials: false` on checkout.
- `concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }`.
- setup-node: `node-version-file: apps/solo-crm/.nvmrc`, `cache: npm`, `cache-dependency-path: apps/solo-crm/package-lock.json`. Both inputs exist per the README; `cache-dependency-path` works only when `cache` is set. Set `defaults.run.working-directory: apps/solo-crm`, or the matrix path.
- **Playwright:** `npx playwright install --with-deps chromium` must run **in the app directory after `npm ci`**, so it uses `@playwright/test@1.63.0`'s browser revision. Caching `~/.cache/ms-playwright` keyed on that version is optional.
- Triggers: `pull_request` (branches: [main]) and `push` (branches: [main]). Never `pull_request_target`.
- Keep `retries: 0`. Flakiness must stay visible (see N1).

## 5. Phase 3 checklist (actual app testing)

| # | Check |
|---|---|
| 1 | **H1:** with the Combobox on the page, the shadcn Select (stage, currency, type, lifecycle) and the account DropdownMenu stay inside the viewport (e2e: bounding box) |
| 2 | **H2:** in the activity dialog, Escape closes the list first and then the dialog; the same for outside click; focus returns to "Log activity"; nothing typed is lost after Esc #1 (e2e) |
| 3 | **M1:** the input shows the **label** after a pick, after reload (SSR HTML contains the label), and after client navigation; the edit form round-trips the existing company |
| 4 | Keyboard-only: Tab in and out, type, ↑↓, Home/End, Enter, Escape, and clearing the selection (empty → no company, submitted correctly) |
| 5 | ARIA: `role=combobox`, `aria-expanded`, `aria-controls` → listbox, `aria-activedescendant`, an accessible name from the label, a status live region (count/"Searching…"/error), `aria-busy` while loading |
| 6 | Async: debounce; stale responses discarded (type fast, then check the final list); server-side `%`/`_`/`\` sanitization still applies (`toSearchTerm`); the 500-cap is gone (company #600 is findable); a server-fn error shows an error status, not a crash |
| 7 | Security: the search server fn requires a session (401 without one), is CSRF-protected like the other server fns, validates the query (length/type), and returns only `{id,label}`; no CRM internals in the client bundle (rerun the asset scan) |
| 8 | SSR/Redact: direct load and refresh of `/contacts/new`, `/contacts/$id/edit`, `/deals/new`, `/deals/$id/edit` and `/activities`; 0 page errors and 0 hydration warnings; `data-app-ready` |
| 9 | 375px: the Combobox in the forms and the dialog fits; `presentation` stays `popover` (or a deliberate `auto`); no horizontal overflow |
| 10 | CRM regressions: create/edit contact with a company, a deal linked to a contact/company, an activity linked from a contact page (pre-linked) and from `/activities`; all existing e2e and unit tests stay green |
| 11 | **M2:** Tab wraps inside every modal Dialog, or is explicitly accepted |
| 12 | CSS: `layer.css` is the first import in `styles.css`, `web.css` is **not** imported anywhere, and no `@ui-sdk/*` root imports (entry imports only) |
| 13 | CI: the workflow is valid; SHAs match their tags; least-privilege `permissions`; no secrets; the cache path is correct; the matrix covers `apps/*`; e2e uploads its report on failure; one run per job is observed green on the PR |
| 14 | Lockfile: exact pins for `@ui-sdk/react`/`@ui-sdk/core` (`0.1.0-beta.24`); `npm ci` is clean with 0 peer warnings and 0 vulnerabilities; the lockfile diff contains only the expected packages; no `latest`/`^` |
| 15 | Skills: `skills-lock.json` is committed and its `computedHash` matches the files; the source is pinned (M3); no telemetry in CI; symlink vs copy is decided; root `AGENTS.md`/`CLAUDE.md` don't conflict with the repo rules |
| 16 | Re-run my review baseline: typecheck, lint, Prettier, vitest ×5, build, e2e ×2 on a clean clone |

## 6. Remaining risks
- UI SDK is a **beta** (`0.1.0-beta.24`; latest = beta). APIs can change, so pin exactly and re-run Phase 3 on every bump.
- H1 and H2 come from two popup systems coexisting. Each further UI SDK adoption next to Base UI layers needs the same checks.
- M2 is pre-existing and its root cause is not isolated.

## 7. Addendum: `.github/workflows/ci.yml` and the skill at BUILDER `9ad8d19`

**actionlint was not run.** I built `rhysd/actionlint@latest` from the Go module proxy, but this session's safety
classifier blocked executing it. Everything below is a manual review, plus a YAML parse (`yaml.safe_load`: OK,
jobs `checks` and `e2e`).

| Check | Result |
|---|---|
| Expressions | ✅ `ci-${{ github.ref }}`; `cancel-in-progress: ${{ github.event_name == 'pull_request' }}` is a valid boolean expression: PR runs cancel older ones, `main` pushes queue and are never cancelled |
| Matrix in job names | ✅ `checks (${{ matrix.app }})` / `e2e (${{ matrix.app }})` give the stable check names `checks (solo-crm)` and `e2e (solo-crm)` for branch protection. `needs: checks` waits for the whole matrix |
| `defaults.run.working-directory` vs `uses:` | ✅ The default applies only to `run:` steps. Every `uses:` input is workspace-relative and correct: `node-version-file: apps/${{ matrix.app }}/.nvmrc` (the file exists, `22`), `cache-dependency-path: apps/…/package-lock.json`, artifact `path: apps/…/test-results/` |
| setup-node caching | ✅ `cache: npm` + `cache-dependency-path` (the latter works only with `cache`, which is set) |
| Playwright install | ✅ `npx playwright install --with-deps chromium` runs in the app directory after `npm ci`, so it uses the lockfile's `@playwright/test` 1.63.0 browser |
| Failure artifact | ✅ `if: failure()` (also true when `npm ci` fails) + `if-no-files-found: ignore`. Playwright 1.63 writes `test-results/<test>/error-context.md` on failure, so the artifact is not empty |
| Permissions / secrets | ✅ `contents: read`, `persist-credentials: false`, no secrets (the e2e secret is generated in `playwright.config.ts`); triggers are `pull_request`/`push` to `main`, with no `pull_request_target` |
| SHAs | ✅ They match the tags I recorded in §4. They are still unverified against the commit pages; GitHub resolves them on the first run |
| Double build (L3) | ✅ Resolved: the e2e job no longer has a separate build step |
| Clean runner | ✅ The §3 simulation runs the same command sequence: all exit 0, e2e 10/10 |

Low, optional (L1, still open):
- `forbidOnly: !!process.env.CI` is missing in `playwright.config.ts`.
- With `trace: "off"` and no `screenshot: "only-on-failure"`, the artifact holds only `error-context.md`, with no screenshot and no `[WebServer]` log.
- Adding the `html` reporter (output `playwright-report/`) and uploading it as well would make CI failures diagnosable.

**Skill (P2-M3), re-checked:** this item is now **resolved**.
- `.claude/skills/ui-sdk/` holds 10 regular files (mode 100644, `installMode: "copy"`, no symlinks).
- They are byte-identical to `@ui-sdk/core@0.1.0-beta.24/skills/ui-sdk` (`diff -r`: no difference).
- `skills-lock.json` pins `vercel-labs/ui` @ `f7d6fed9…`, and its `computedHash` `1528778f…c87e` equals the hash I recomputed with the README algorithm.
- The Apache-2.0 license is committed next to the skill.
- `CLAUDE.md` = `@AGENTS.md`.

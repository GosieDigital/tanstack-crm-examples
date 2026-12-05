# Handoff: BUILDER, Phase 2 (CI + UI SDK record pickers)

Branch: `claude/peaceful-hawking-a3jl4p`.

- Phase 2a was pushed earlier as `9ad8d19`: CI workflow, ui-sdk skill, `AGENTS.md` and `CLAUDE.md`.
- Phase 2b is the commit that adds this file.

I followed ORCHESTRA's PLAN B and ADR-0006 as given to me. Neither is in the repository yet: I did not
create `docs/decisions/0006-ui-sdk-alongside-shadcn.md` or `.coordination/phase2/PLAN.md`. The READMEs link
to ADR-0006 at that path.

## Rework (Phase 2c): ORCHESTRA's REWORK-P2 and PRÜFER's pre-review

This section comes after 9388c78. The sections below it describe 9388c78, except where this section
supersedes them. In particular, `escape-claim.ts` became `nested-popup.ts`.

### ID → fix → test

| ID | Fix | Test (e2e = `e2e/solo-crm.spec.ts`, unit = `tests/`) |
| --- | --- | --- |
| P2-H1 | `src/lib/ui-sdk-css.ts` registers `--available-height` and `--available-width` with `inherits: true`. It is guarded (`typeof CSS`, `"registerProperty" in CSS`) and idempotent (`try`/`catch`). Its comment cites the installed docs: Combobox › Styling › ComboboxContent, `--available-height`. It is a side-effect import on the first line of `src/routes/__root.tsx`, so it runs before any UI SDK part on any route. The combobox popup still sizes from its own `--available-height`, checked by screenshot and the anchoring assertion. | e2e "Base UI popups keep their size next to UI SDK (CSS variables)". Viewport 1280×300. After a UI SDK popup has mounted, the Lifecycle stage Select and the account DropdownMenu must stay in the viewport, and their computed `max-height` must be a px value ≤ 300. **Negative check:** without the import the test fails (`max-height: "none"`). Unit: `__root.tsx`'s first line is the import, and the module contains `inherits: true`. |
| P2-H2 | Escape (already accepted) and outside press now share one mechanism, `src/components/ui/nested-popup.ts`. While a UI SDK popup is open (`[data-slot][popover][data-open]`), a window capture-phase listener claims each Escape keydown and the whole press sequence (pointerdown, mousedown, pointerup, mouseup, click, touchstart). `guardNestedPopups(onOpenChange)` wraps the Dialog, Sheet and AlertDialog roots. For a claimed `escape-key` or `outside-press` it calls `details.cancel()` and `details.allowPropagation()`, so only the popup closes. The record picker also sets `modal="pointer"` (documented: "an outside press only closes the list"). | e2e "record pickers…", activity dialog. Escape #1 closes only the list: the dialog keeps `data-open` after 400ms, focus stays in the input, and "Keep me" survives. Escape #2 closes the dialog and focus returns to "Log activity". Backdrop click #1 closes only the list (dialog still open after 400ms, "Keep me too" survives); click #2 closes the dialog. **Negative checks:** with `modal={false}` **and** without the outside-press guard, the test fails at click #1. With either one alone it passes, so both are kept as defense in depth. Note: my first backdrop assertion (`toBeVisible`) also passed during the dialog's close animation. The test now waits and checks `data-open`. |
| P2-M1 | Already right in 9388c78. `onValueChange` stores `{ value, label }` (the label comes from the loaded items), and `itemToLabel` reads the selected label first, then the items. | e2e: the input shows the label after a keyboard pick, in the server HTML of the edit page (`value="Analytical Engines Ltd"`), after a direct load and hydration, and (new) after client navigation from the detail page to the edit page. |
| P2-M2 | Root cause: Base UI 1.9.0's focus guards move focus back with `enqueueFocus`, i.e. `requestAnimationFrame` (`FloatingFocusManager.js`, guard `onFocus`). A Tab within that frame starts from the guard, which sits outside the popup, and goes to the sidebar. The sidebar is `aria-hidden` but not `inert`. This is independent of Redact and UI SDK, which matches PRÜFER. Fix: `src/components/ui/focus-trap.ts` `trapTab` runs as `onKeyDown` on the Dialog, Sheet and AlertDialog popups. It wraps Tab and Shift+Tab synchronously at the first and last tabbable element, so keyboard focus never reaches a guard. | e2e: 25×Tab, then 25×Shift+Tab, in "Log activity". Focus is inside the dialog after every press. **Negative check:** before the fix, it failed at Tab #14 (the focus guard `<span data-base-ui-focus-guard>`) and at Shift+Tab #12. |
| P2-M3 | Resolved per PRÜFER, and I checked it myself: `diff -r .claude/skills/ui-sdk node_modules/@ui-sdk/core/skills/ui-sdk` shows no differences. `AGENTS.md` has a new section, "Updating the `ui-sdk` skill": the `DISABLE_TELEMETRY=1 npx skills@latest add vercel-labs/ui --skill ui-sdk --agent claude-code --copy -y` command, the note that it fetches GitHub `main`, and to diff against the installed package and keep the version-matched copy. | (documentation) |
| L1 | `playwright.config.ts`: `forbidOnly: !!process.env.CI` and `use.screenshot: "only-on-failure"`. The reporter stays `list`. The output folder is Playwright's default `test-results/` (the failing runs here wrote it), which matches the CI artifact path `apps/<app>/test-results/`. | Observed: failed runs during development wrote `test-results/<test>/error-context.md`. Screenshots now go there too. |
| L2 | App README › Security: a "Content Security Policy" note. UI SDK adds runtime CSS and inline `style` attributes in the server HTML, so a future CSP needs a style nonce (`csp-nonce` meta / Vite `html.cspNonce`) or `'unsafe-inline'`, plus `style-src-attr 'unsafe-inline'`. The note cites the installed docs section. | (documentation) |
| L3 | `ci.yml`: a comment on the e2e step explains the second build (the webServer builds itself; slower, kept for simplicity). | (documentation) |

### P3 (PRÜFER's review of 9388c78) and O1–O3 (PRÜFER's review of b270067)

| ID | Fix | Test |
| --- | --- | --- |
| P3-M1 | `src/lib/search.ts`: `toSearchTokens` splits on whitespace, sanitizes each word like the list search (`toSearchTerm`), dedupes, and keeps at most 4 (`MAX_SEARCH_TOKENS`). `everyTokenInSomeField` builds `{ and: [{ or: [field contains word, …] }, …] }`: every word in some field. The worst case is contacts with 4 words × 3 fields = 12 conditions, depth 3, within the query model's 20 conditions and depth 4. Contacts search `firstName`/`lastName`/`email` (a single word also matches `jobTitle` and `phone`, as before). Companies search `name`/`domain`/`industry`. | Unit+integration `tests/picker-search.test.ts` (5 tests, real CRM on SQLite): "Ada Lovelace" and "lovelace ADA" find only Ada Lovelace; "Ada" finds both Adas; a 4-word query is accepted; "engines analytical" finds only Analytical Engines Ltd. Also e2e: "engines analytical" in the picker shows the option. |
| P3-L1 | New `crmLookup(call)` in `crm.server.ts` returns `null` for a CRM error (any `mapCrmError` status) **without** setting the response status. It replaces every `crmCall(…).catch(() => null)`: `companyNamesFor`, the company lookup in `getContact`, and the company and contact lookups in `getDeal` and `listContactDeals`. Semantics change: an unknown (non-CRM) error is now rethrown (500) instead of being swallowed. | e2e: `/contacts/new?companyId=unknown`, `/deals/new?companyId=unknown` and `/contacts?companyId=unknown` return HTTP 200. **Negative check:** with `crmCall(…).catch(() => null)` back in `companyNamesFor`, the test fails (`/contacts/new?companyId=unknown`: 404). |
| P3-L2 | New wrapper `ComboboxLabel` (UI SDK `ComboboxLabel`, styled like `FieldLabel`) in `ui/combobox.tsx`. `RecordCombobox` renders it inside the `Combobox`, in place of the `FieldLabel`, so UI SDK names both the input and the listbox. | e2e: `getByRole("combobox", { name: "Company" })` (already used everywhere) and, new, `getByRole("listbox", { name: "Company" })` is visible. |
| P3-L3 | While `options.status === "error"`, `ComboboxList` renders no items. Only the status message shows: "Couldn't load companies. Type to try again." | e2e: after `page.route("**/_serverFn/**", abort)` and one more keystroke, the error text is visible and there are 0 options. After `unroute` and Backspace the option is back. **Negative check:** with the stale items rendered, the test fails (`getByRole("option")`: 1, expected 0). |
| P3-L4 | `searchCompanyOptions`, `getCompanyNames` and `searchContactOptions` are now `method: "POST"`, so typed terms and ids stay out of URLs and access logs. The other GET functions take only record ids, cursors and list filters (unchanged). Nothing logs payloads: `src` has no `console.*` outside generated UI code, and there is no request logger. The server log has only Better Auth's own warnings. | Unit (static): the three functions are declared with `{ method: "POST" }`. e2e: every picker flow passes with POST. |
| P3-L5 | Accepted. App README › Known limitations: a new "Error: aborted" entry (the browser cancelled a request; harmless). | (documentation) |
| O2 | `focus-trap.ts` has a new `withTabTrap(onKeyDown)`: the caller's handler runs first, then `trapTab` unless the caller called `preventDefault()`. The Dialog, Sheet and AlertDialog popups now spread `{...props}` **first**, then set `onKeyDown={withTabTrap(props.onKeyDown)}`, so a caller's handler can no longer replace the trap. | Unit `tests/focus-trap.test.ts` (5): Tab wraps last → first; Shift+Tab wraps first → last; the caller's handler runs before the trap; the trap works without a handler; a handler that prevents the default disables the trap for that key. Static: all three wrappers have `{...props}` followed by `onKeyDown={withTabTrap(props.onKeyDown)}`, and none has `onKeyDown={trapTab}`. e2e: the 25×Tab and 25×Shift+Tab tests still pass. |
| O1 | Accepted. App README › Known limitations: with a Base UI Select open inside a dialog, one backdrop click closes both (Base UI behavior, same without UI SDK). The record pickers close only their list. | (documentation) |
| O3 | Accepted, no change. | — |

Also in README › Known limitations: the pickers search word by word (at most 4 words).

### REWORK-FLAKE (`e2e (solo-crm)`, run 47567741945): test-only

- **Cause (as ORCHESTRA found):** `focusFirstInvalid` moves focus one frame after the error renders. The test
  typed into the next field right after seeing the error text, so on a slow runner the focus move landed in
  the middle of a `fill` ("Lovelace" went into First name).
- **Fix:** after each submit that fails validation, the test waits for the focus move
  (`toBeFocused()` on the first invalid field) before typing. Audit of every such submit:

  | Submit | Focus wait |
  | --- | --- |
  | Create company, invalid domain | Domain (already there) |
  | Create contact, empty | **First name (new; this was the failing case)** |
  | Create contact, invalid email | Email (already there) |
  | Log activity Save, due date out of range | **Due (UTC) (new)** |
  | Create deal, invalid amount | **Amount (new)** |
  | Move deal, refused by the CRM | the alert `[data-form-error]` (already there) |
  | Sign up, short password | none needed: the browser blocks the submit and nothing moves focus |

  The other submits succeed and navigate or close the dialog; no focus move is pending. Timeouts and retries
  are unchanged.
- **Runs (`CI=true`, pinned to one CPU with `taskset -c 0`):** 5/5 full e2e runs passed (12/12 each). The full
  CI sequence passes too (88 unit tests).
- **Not reproduced locally:** the old spec passed 3/3 under `taskset -c 0`. Delaying the focus move by 300ms
  did not reproduce it either: the race needs the move to land between `fill`'s focus and its typing.
- **App note (unchanged, for a decision):** a user who moves focus within that frame also gets it pulled back.
  `focusFirstInvalid` could skip the move when focus has left the submit button by then. I did not change
  app code, per REWORK-FLAKE.

### Also new

- **Static guards** (`tests/server-functions-static.test.ts`, describe "UI SDK integration"):
  - `ui-sdk-css` is the first import of `__root.tsx`;
  - `layer.css` is the first line of `styles.css`, and `web.css` is never imported;
  - there are no `@ui-sdk/react`/`@ui-sdk/core` root imports and no `@ui-sdk/core/internal`.
- **AGENTS.md rules:**
  - (a) CSS variables: never remove `ui-sdk-css`, and new apps need it;
  - (b) nesting popups across libraries: only through the wrappers' dismiss coordination, with e2e for Escape and outside press;
  - (c) updating the skill;
  - item 6 now covers outside press and the Tab trap.
- **Root README:** "Using UI SDK in a new app" has a new step 3, register the variables. Step 7 now covers outside press and the Tab trap.
- **"Error: aborted" (Low): confirmed** to be only Node's log line for client-cancelled requests. `useAsyncOptions` aborts a superseded search's `fetch`, and navigation can cancel a request. No test fails and no response status changes.

### Flake found and fixed

The popup anchoring assertion once measured the list during its `zoom-in-95` open animation: the width was
off by 3.2px, against a tolerance of 2. The tests now wait for the popup's CSS animations
(`settled()` = `el.getAnimations()` finished) before any bounding-box check. I found it while repeating the
e2e suite. The failure artifact contained `test-failed-1.png`, which also confirms L1.

### Commands (Phase 2c, from `apps/solo-crm`, `CI=true`)

| Command             | Result                                                         |
| ------------------- | -------------------------------------------------------------- |
| `npm ci`            | pass: 506 packages, 0 vulnerabilities                          |
| `npm run lint`      | pass                                                           |
| `npm run typecheck` | pass                                                           |
| `npm run check`     | pass                                                           |
| `npm test`          | pass: 8 files, 88 tests (with P3 and O2)                       |
| `npm run build`     | pass                                                           |
| `npm run test:e2e`  | pass: 12/12 (with P3 and O2), three consecutive runs           |

### Proposed ADR-0006 wording (consequences), for ORCHESTRA

> - UI SDK and Base UI popups coexist on the same page. That has three consequences, and each is handled once,
>   in shared code:
>   1. **CSS variables.** UI SDK registers `--available-height`/`--available-width` page-wide as non-inheriting
>      when its first popup mounts, which breaks Base UI popups that read them by inheritance. Every app registers
>      them first with `inherits: true` (`src/lib/ui-sdk-css.ts`, imported first in the root route).
>   2. **Nested dismissal.** Both libraries dismiss on document-level Escape and outside presses. A UI SDK popup may
>      sit inside a Base UI modal layer only through the layer wrappers' coordination (`nested-popup.ts`): the
>      first Escape or outside press closes the inner popup, the second the layer. Each such use is covered by
>      e2e tests for both sequences.
>   3. **Focus.** The modal layer wrappers trap Tab synchronously (`focus-trap.ts`), because Base UI's guards
>      return focus one frame late.
> - The `ui-sdk` agent skill is kept byte-identical to the installed `@ui-sdk/core/skills/ui-sdk` version and
>   reinstalled on every `@ui-sdk/*` upgrade.

## Dependencies

| Package         | Version (exact) | Where              |
| --------------- | --------------- | ------------------ |
| `@ui-sdk/react` | `0.1.0-beta.24` | `apps/solo-crm`    |
| `@ui-sdk/core`  | `0.1.0-beta.24` | `apps/solo-crm`    |

- `npm ci`: 506 packages, 0 vulnerabilities.
- No other dependency was added or changed.

## Skill (Phase 2a, unchanged)

- Installed with `npx skills@latest add vercel-labs/ui --skill ui-sdk --agent claude-code --copy -y`.
- Location: `.claude/skills/ui-sdk/`, containing `SKILL.md` and `references/*.md`. It is Markdown only and I read
  all of it.
- Lock entry in `skills-lock.json`:
  - commit `f7d6fed914f61d10928bbf66fa23ca56e13cb197`;
  - skill path `packages/core/skills/ui-sdk/SKILL.md`.
- The Apache-2.0 notice is in `.claude/skills/ui-sdk.LICENSE.txt`, outside the hashed folder.

## CI (Phase 2a, unchanged)

`.github/workflows/ci.yml` defines the checks `checks (<app>)` and `e2e (<app>)`. The actions are pinned to
these SHAs, resolved with `git ls-remote`:

- `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1` (v7.0.1)
- `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` (v7.2.0)
- `actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9` (v7.0.2)

actionlint was **not** run: downloading its binary was refused in this environment. The YAML parses, and every
`uses:` is a 40-character SHA. CI itself has not run yet: it triggers on pull requests and pushes to `main`.

## What changed (Phase 2b)

### New files

- `src/components/ui/combobox.tsx`: shadcn-style wrapper over `@ui-sdk/react/combobox`.
  - Parts: Combobox, ComboboxControl, ComboboxInput, ComboboxClear, ComboboxTrigger, ComboboxContent,
    ComboboxList, ComboboxItem (with indicator), ComboboxStatus, ComboboxEmpty.
  - Uses `cn()` and shadcn tokens, with the same sizes, focus ring and `aria-invalid` styles as Input and Select.
  - UI SDK sets `data-slot` itself (`combobox-input`, …). The wrapper adds `combobox-control`.
- `src/components/record-combobox.tsx`: `RecordCombobox`, the async record picker (company or contact). It
  follows the documented "Async Search" pattern:
  - `useAsyncOptions` with `immediate`;
  - `filter={false}`, `status`, and `onQueryChange` that searches when `details.composing` is false;
  - `ComboboxStatus` (loading, error) and `ComboboxEmpty` (no matches, no records);
  - `ComboboxClear` with `aria-label`;
  - `itemToLabel` from the `{ value, label }` passed in, which gives the SSR label;
  - optional `name`; `disabledValues` for contacts already linked to a deal.
- `src/components/ui/escape-claim.ts`: Escape coordination between UI SDK popups and Base UI layers (see below).
- `src/server/company-names.server.ts`: `companyNamesFor(ids, headers)`. It is shared by the deals board and
  `getCompanyNames`, which removed a duplicate.
- `tests/server-functions-static.test.ts`: a static guard. Every function in `src/server/*.functions.ts` has
  `.validator(` and `.middleware([authMiddleware])`. The session functions are the documented exception.

### Server functions

Each new function has a zod validator and `authMiddleware`, and calls `auth.api.crm*` through `crmCall`.

- `searchCompanyOptions({ q? })`:
  - with `q`: `crmQueryCompanies` with `contains` on name, domain and industry, sorted by name;
  - without `q`: `crmListCompanies` (newest);
  - returns at most 20 `{ value, label }`.
- `searchContactOptions({ q? })`:
  - with `q`: `crmQueryContacts` on the same fields as the contact search (sorted by `createdAt` desc);
  - without `q`: `crmListContacts`;
  - returns at most 20, labelled with `contactName`.
- `getCompanyNames({ companyIds })`: an id → name map, at most 100 ids.
  - It replaces the 500-cap loader on the contacts list and activities pages, which only used it for row
    labels and the company filter label.
  - It also gives the preselected company's name on `/contacts/new?companyId=` and `/deals/new?companyId=`.
- Search terms go through the existing `toSearchTerm` sanitizer.
- New schemas in `src/lib/schemas.ts`:
  - `recordSearchSchema`: `q` optional, trimmed, at most 100 characters;
  - `companyNamesSchema`: 1–200-character ids, at most 100.
- **Removed:** `listCompanyOptions` and `listContactOptions` (the 500-cap loaders). Nothing references them.

### Pickers replaced

| Where                                   | Before                   | Now                                                         |
| --------------------------------------- | ------------------------ | ----------------------------------------------------------- |
| Contact form, company                   | Base UI Select, 500 cap  | `RecordCombobox kind="company" name="companyId"`            |
| Deal form, company                      | Base UI Select, 500 cap  | `RecordCombobox kind="company" name="companyId"`            |
| Deal page, "Link a contact"             | Base UI Select, 500 cap  | `RecordCombobox kind="contact"`, linked contacts disabled   |
| Activity dialog (activities page), company | Base UI Select, 500 cap | `RecordCombobox kind="company"` inside the Base UI Dialog   |

- Route loaders:
  - The edit pages pass the record's company as `{ value, label }`. `getContact` and `getDeal` already loaded it.
  - The new-record pages resolve `?companyId=` through `getCompanyNames`.
- `ActivityDialog`: the `companies` prop became `pickCompany`.
- Behavior of the "Link" button: it is disabled until a contact is picked. Before, the select preselected the first
  available contact.
- All other widgets are unchanged and still use Base UI.
- Nothing is imported globally from UI SDK. App code imports the wrapper. The only exception is the
  `useAsyncOptions` hook from its `@ui-sdk/react/async-options` entry.

### CSS

`@import "@ui-sdk/core/layer.css";` is the first line of `src/styles.css`. `web.css` is not imported.

### Docs

- Root `README.md`, rewritten as PLAN B9 asks:
  - purpose, apps, stack;
  - UI architecture table and rules;
  - how a new app uses UI SDK;
  - development setup;
  - CI with its check names;
  - repository layout.
- `apps/solo-crm/README.md`:
  - UI SDK added to the stack;
  - new section "UI components (ADR-0006)": ownership table, record pickers, wrapper, top-layer notes;
  - the picker limitation (500) replaced by "20 best matches, type to narrow".
- `AGENTS.md`, item 6 of "Working with UI SDK": the Escape claim and the child-selector pitfall.

## Findings while integrating (fixed; please review)

1. **Escape in a Base UI dialog closed the list and the dialog together.**
   - Cause: Base UI's dismiss listens for `keydown` on the document and does not check `defaultPrevented`.
     UI SDK also closes its list from a document-level listener. Stopping propagation at the input therefore
     also blocked UI SDK (I tried it and the test failed).
   - Fix: the combobox input marks (claims) an Escape while `aria-expanded="true"`. It does this in a target-phase
     listener, which runs before any document listener.
   - The `Dialog` wrapper (`src/components/ui/dialog.tsx`) then handles `onOpenChange(false)` with reason
     `escape-key` for a claimed event:
     - `details.cancel()` keeps the dialog open;
     - `details.allowPropagation()` lets the event reach UI SDK. Without it, Base UI calls `stopPropagation()` even
       when the close is cancelled.
   - Result: the first Escape closes the list and the second closes the dialog. The e2e test covers it.
   - Only `Dialog` has the hook. Sheet and AlertDialog hold no UI SDK widget today. AGENTS.md says to add the
     same check if one ever does.
2. **The popup was full-width and pinned to the left edge.**
   - Cause: it renders in place, as a child of the shadcn `Field`, and `Field` has `*:w-full`. The UI SDK docs
     warn about this case.
   - Fix: `RecordCombobox` wraps the combobox in its own `<div>`.
   - The e2e test now asserts that the list is under the input, at the input's width.
3. **Hidden form control.** UI SDK submits `name` through a hidden `<textarea>`, not an `<input>`. The SSR test
   matches the textarea.

## Tests

### Unit tests: 73 in total (were 62)

- `tests/helpers-unit.test.ts`: two tests for `recordSearchSchema` and `companyNamesSchema`. They cover optional,
  trim, length limits, wrong type, too many ids and empty ids.
- `tests/server-functions-static.test.ts`: 9 tests. Each `.functions.ts` file is checked for validator plus
  `authMiddleware`, and the new search functions must exist.

### End-to-end tests: 11 in total (were 10)

New test: "record pickers search the server, by keyboard, with SSR labels".

- **Contact form, keyboard only:**
  - focus the picker, type `analyt`, ArrowDown, then Enter;
  - checks: `data-highlighted` is set, the input shows the label, and the list closes;
  - the popup is anchored (position and width).
- **Clear:** the clear button empties the input and keeps focus. A search with no match shows
  "No companies match “…”". A search by domain (`engines.example`) finds the company. The contact saves with it.
- **SSR:** the raw server HTML of the edit page has `value="Analytical Engines Ltd"` and the hidden `companyId`
  control. After hydration the input shows the label.
- **Activity dialog:**
  - the first Escape closes the list, the dialog stays open and focus stays in the input;
  - the second Escape closes the dialog;
  - a company picked in the dialog saves with the activity and shows in the list.
- **No console errors** (`trackConsoleErrors` is empty).

Existing workflow test: "Link a contact" now uses the picker (`pick` helper: type `babb`, click the option).

Screenshots were checked visually during development; they are not committed:

- contact form with the list open;
- activity dialog with the list open.

## Commands (from `apps/solo-crm`, final run on the commit's tree)

| Command             | Result                                                                    |
| ------------------- | ------------------------------------------------------------------------- |
| `npm ci`            | pass: added 506 packages, 0 vulnerabilities                               |
| `npm run lint`      | pass, no warnings                                                         |
| `npm run typecheck` | pass                                                                      |
| `npm run check`     | pass: "All matched files use Prettier code style!"                        |
| `npm test`          | pass: 6 files, 73 tests                                                   |
| `npm run build`     | pass                                                                      |
| `npm run test:e2e`  | pass: 11/11 against the production build on a fresh database              |

## Deviations and open points

1. **The contacts list company filter is not a picker.** It is a URL filter (`?companyId=`) set from a company's
   page, with a removable chip. It never had a Select; it only needed names. It now uses `getCompanyNames`, so
   there is no cap.
2. **`getCompanyNames` is a new server function** that PLAN B did not name. It replaces the 500-cap loaders where
   they were used for labels, not as pickers. Without it, those pages would still load every company.
3. **`src/components/ui/dialog.tsx` changed** (the Escape hook). This touches a Base UI wrapper. It does not
   change any widget's behavior library, and it only acts on an Escape that an open UI SDK list claimed.
4. **`Error: aborted` in the e2e server log.** A Node server log line appears when a client cancels a request,
   such as a superseded search (`useAsyncOptions` aborts stale requests) or a navigation. It does not fail
   anything. Low.
5. **Previous results stay visible while a new search loads**, with "Searching…" above them. The docs describe this
   behavior: the previous items stay available.
6. **Pressing Enter before results arrive** does nothing. Once they arrive, `autoHighlight` makes Enter pick
   the first one.
7. **UI SDK is a beta** (`0.1.0-beta.24`), pinned exactly. Re-check the wrapper classes and the Escape
   coordination on upgrade.

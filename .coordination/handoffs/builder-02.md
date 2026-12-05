# Handoff: BUILDER, Phase 2 (CI + UI SDK record pickers)

Branch: `claude/peaceful-hawking-a3jl4p`.

- Phase 2a was pushed earlier as `9ad8d19`: CI workflow, ui-sdk skill, `AGENTS.md` and `CLAUDE.md`.
- Phase 2b is the commit that adds this file.

I followed ORCHESTRA's PLAN B and ADR-0006 as given to me. Neither is in the repository yet: I did not
create `docs/decisions/0006-ui-sdk-alongside-shadcn.md` or `.coordination/phase2/PLAN.md`. The READMEs link
to ADR-0006 at that path.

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

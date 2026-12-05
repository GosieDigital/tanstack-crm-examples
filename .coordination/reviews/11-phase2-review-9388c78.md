# 11 — Phase 2 review, round 1 (`9388c78`)

Reviewer: PRÜFER · Date: 2026-12-05
Reviewed: `claude/peaceful-hawking-a3jl4p` @ `9388c78` (handoff `.coordination/handoffs/builder-02.md`).
Setup:
- A **fresh clean clone** with `npm ci`, using a minimal env (`env -i`, `CI=true`).
- Runtime probes ran against the **prod build** (`npm start`) on a fresh SQLite database, seeded through the CRM
  HTTP API: 65 companies, including `100% Pure`, `first_last Ltd`, `Back\slash Inc`, `Analytical Engines Ltd` and a
  97-character name; 30 contacts; deals.
- Browser checks used Chromium driven by Playwright.

## 1. Verdict: **REJECTED** (for now)

REWORK-P2 is still open (P2-H1 High, and the outside-press half of P2-H2). This round also adds **one Medium**
(P3-M1) and five Lows. Everything else that ORCHESTRA asked about passes; see §4. Final verification will run on
the rework SHA.

## 2. Checks I ran

| Check | Result |
|---|---|
| `npm ci` | ✅ 506 packages, 0 vulnerabilities |
| `lint` / `typecheck` / `check` (Prettier) | ✅ / ✅ / ✅ |
| `npm test` | ✅ 6 files, **73/73** |
| `npm run build` | ✅ |
| `npm run test:e2e` (fresh db, prod) | ✅ **11/11** |
| Lockfile | ✅ The diff `8f081e9..9388c78` **adds only** `node_modules/@ui-sdk/core` and `node_modules/@ui-sdk/react`, both `0.1.0-beta.24`, Apache-2.0, `resolved` from registry.npmjs.org. Their `integrity` equals `npm view … dist.integrity`. Nothing else was removed or changed; `package.json` has exact pins |
| CSS | ✅ `@import "@ui-sdk/core/layer.css"` is line 1 of `styles.css`; `web.css` is not imported |

## 3. REWORK-P2 items, confirmed at runtime (not re-reported; before evidence)

- **P2-H1 reproduces.**
  - On `/contacts/new` (the RecordCombobox is mounted), the inheritance probe shows `--available-height` is
    **not inherited**.
  - The "Lifecycle stage" Select popup has computed **`max-height: none`**. In my pre-review prototype the same
    condition let a long Select run off-screen, to 2560px.
- **The outside-press half of P2-H2 reproduces.** "Log activity" on `/activities`: type a title, open the company
  list, then click the backdrop **once**. The list **and the dialog** close (`dialog: 0`), and the typed title is
  gone.
- **The Escape half (accepted mechanism) works.**

  | Step | Result |
  |---|---|
  | Esc 1, list opened by typing | list closed, dialog open, focus on `#activity-company` |
  | Esc 2 | dialog closed, focus on the "Log activity" trigger |
  | List opened with the **"Show companies" button**, then Esc 1 | list closed, dialog open: the claim also works when the button opened it (focus stays in the input) |
  | Click inside the dialog (its heading) with the list open | only the list closes |
  | Mouse pick inside the dialog | value set, dialog stays open |

## 4. New findings

### P3-M1 (Medium, UX/functional): searching by the label the picker shows finds nothing
- **Where:** `src/server/contacts.functions.ts` `searchContactOptions`. The `or` of `contains` matches each
  `SEARCH_FIELDS` field **separately**, but the option label is `contactName()`, i.e. "First Last".
- **Repro (prod, direct server-fn call and UI):**

  | Query | Result |
  |---|---|
  | `"Ada1 Lovelace"` (exactly what the picker displays) | **0 results**, "No contacts match …" |
  | `"Ada1"` | 11 results |
  | `"Lovelace"` | 20 results (capped) |
  | `"ada1@example.com"` | 1 result |

- **Why it matters:** in "Link a contact" the natural action is to type a person's full name, and the picker then
  says the person doesn't exist. The cap makes it worse: with more than 20 matches on one token, an older contact
  can only be reached through a more specific single field. The pre-existing contact list search has the same
  behaviour; it now reaches a picker.
- **Fix:** split the sanitized query on whitespace (cap it at about 5 tokens) and require **every** token to match
  some field: `and: tokens.map(t => ({ or: SEARCH_FIELDS.map(f => contains(f, t)) }))`, if the CRM filter supports
  `and`. Otherwise query the first token and filter the rest server-side over a bounded page. Add a unit/e2e case
  for "First Last". Consider sorting by name, or exact-match-first.

### P3-L1 (Low): an unknown or deleted `?companyId=` makes the whole page respond **HTTP 404**
- **Where:** `src/server/company-names.server.ts` wraps `crmCall` in `.catch(() => null)`. `crmCall` already
  called `setResponseStatus(404)` (the F7 fix) before throwing, and the catch does not undo that.
- **Repro:**
  - `getCompanyNames({companyIds:["does-not-exist"]})` returns **404** with a valid empty result.
  - The documents `/contacts/new?companyId=x`, `/deals/new?companyId=x` and `/contacts?companyId=x` are served with
    status **404**, although they render normally with no error.
  - The deals board is not affected: deleting a company clears the deal's link, so `/deals` stays 200.
- **Why it matters:** wrong statuses for working pages, for monitoring, link checkers and bookmarks of a deleted
  company's filter.
- **Fix:** call `auth.api.crmGetCompany` directly in `companyNamesFor` without `crmCall`'s status side effect, or
  set the status back to 200 after the batch. Add an e2e test asserting status 200.

### P3-L2 (Low, a11y): the listbox has no accessible name
- The popup's `role=listbox` has neither `aria-labelledby` nor `aria-label`.
- **Cause:** `RecordCombobox` labels the input with shadcn `FieldLabel htmlFor`, not with UI SDK's
  `ComboboxLabel`, so UI SDK can't wire the listbox to the label. The input's own name ("Company", "Link a contact")
  is correct.
- **Fix:** render the label through `ComboboxLabel` (styled like `FieldLabel`, or via `render`), or pass
  `aria-labelledby` to `ComboboxList`.

### P3-L3 (Low, UX): the error state still lists the previous results
- With the search request failing (network abort), the popup shows "Couldn't load companies. Try again." **above
  the stale items** from the previous query, and those items can be picked.
- **Fix:** hide the list while `status === "error"`, or accept with a note.

### P3-L4 (Low, privacy): typed search text ends up in the access log
- The search server functions are `GET`, so the query, which can be a name or email, is in the URL. `srvx`
  logs every request URL (`[time] GET http://…/_serverFn/…?payload=…`).
- This is pre-existing for the list searches, but the pickers add a request per pause in typing.
- **Fix:** turn off or redact request logging in production, or use `POST` for search functions. At minimum,
  document it in the README's operations section.

### P3-L5 (Low, info): "Error: aborted" in the server log
- I could not trigger it with picker searches: debounce, `useAsyncOptions` aborts, or deliberately superseded
  requests all produced **0** server log lines.
- The 3 occurrences in my session came from detail-page loaders (`listNotes`, `listActivities`,
  `listContactDeals`, `listRecordTags`) cancelled by a navigation. They are Node `ECONNRESET` stack traces for
  client-cancelled requests: benign, just log noise. BUILDER's description (deviation #4) is correct.

## 5. Everything else ORCHESTRA asked about: passes

**RecordCombobox: keyboard and ARIA**
- `role=combobox`, `aria-expanded`, `aria-autocomplete=list`, `aria-controls` → `role=listbox`, options with
  `aria-activedescendant` following ↓.
- `role=status aria-live=polite`.
- Linked contacts have `aria-disabled="true"` and a "Linked" hint, and clicking one does nothing.

**Value and label**
- A keyboard pick shows the **label** ("Company 051") in the input; the hidden `textarea[name=companyId]` holds the
  **id**, and the list closes.
- Typed text without a pick reverts on blur (input and value both empty).
- Deleting all the text clears the value.
- "Clear company" empties the input and the value and keeps focus on the input.

**SSR labels**
- Raw server HTML contains `value="Analytical Engines Ltd"` and the id textarea on `/contacts/$id/edit`.
- The same on `/deals/$id/edit` (`value="100% Pure"` + the textarea).
- `/contacts/new?companyId=` and `/deals/new?companyId=` render the preselected label server-side.

**Search behaviour**
- Empty: "No companies match “zzzz”."; no records: "No … yet."
- Loading: "Searching…".
- Error: see L3.
- Sanitizing: `100%` → `100% Pure` only; `first_l` → `first_last Ltd`; `Back\` → `Back\slash Inc`; `%` or `_` alone
  → newest list, no error.
- Domain search (`analyticalengines`) works.
- **Long lists:** the first open shows 20; `Company 060` (beyond the first 20) is reachable by typing. The
  97-character name truncates with an ellipsis inside a 328px popup with no horizontal overflow.
- **Superseded searches:** with the first request delayed 1.5s, the final list is only `first_last Ltd`, so stale
  results are discarded.

**Saving**
- The contact saves with the picked company; clearing it on the edit page then saving sets `companyId: null` in the
  database.

**New server functions** (probed directly with the seroval payload)

| Probe | Result |
|---|---|
| No cookie | **401** for all three |
| `Sec-Fetch-Site: cross-site` | **403** |
| No same-origin signal at all | 403 |
| `q` of 101 characters | rejected (`too_big`) |
| `q` of 100 spaces + `x` | accepted: trim runs before max |
| `q: 5` | rejected (`invalid_type`) |
| Extra key `limit: 500` | stripped; still 20 results |
| `getCompanyNames` | 100 ids OK; 101 rejected; a 201-character id rejected; `[]` gives `{}`; unknown ids left out (status: L1) |
| Responses | only `{value,label}` or an `{id: name}` map; no other CRM fields |

Validation errors are still serialized with HTTP 200: this is the F7 residue that was accepted in round 2.

**Deal "Link a contact"**
- The Link button is disabled until a pick (accepted deviation).
- A pick by keyboard, then Link, links the contact; it appears in the linked list, and the picker resets.
- Re-searching shows the newly linked contact as `aria-disabled` "Linked".

**Styling** (screenshots in my scratch dir, compared side by side)
- The combobox input matches the shadcn Input and Select: height, `rounded-2xl`, `bg-input/50` and the focus ring.
- The popup matches the Base UI Select popup in the same dialog: radius, shadow, ring, item height and highlight.
- The popup sits under the input at the input's width (the wrapper-div fix works).
- 375px: popover presentation, the popup 16–359px inside a 375px viewport, no horizontal overflow.

**Regressions and errors**
- All prior flows are covered by the 11/11 e2e run.
- 0 `pageerror` and 0 console errors or warnings across all my browser runs.

**Accepted deviations re-checked**
- `getCompanyNames`: auth, validation, bounded to 100 ids.
- escape-claim: works, including a list opened from the button.
- The wrapper div.
- Link disabled until picked.

## 6. Required for the rework SHA

1. REWORK-P2 (already sent): the P2-H1 fix + its viewport e2e; outside press (`modal="pointer"`); P2-M2; L1.
2. **P3-M1:** a multi-token contact search (and company search for consistency) + a test for "First Last".
3. P3-L1 to P3-L4: fix them, or ORCHESTRA accepts them explicitly (L5 needs no action).

# Phase 2 report: CI and UI SDK integration

Author: ORCHESTRA · Date: 2026-12-05 · Integration branch: `claude/eloquent-meitner-gxh50d` (PR #1)

## Result
- The work integrated into PR #1 at 156f29d.
- BUILDER's final commit is c99bb93.
- PRÜFER's verdict is **APPROVED** with no Critical, High or Medium findings: `reviews/13-final-phase2-5428955.md`.
- GitHub Actions run 47567247627 (pull_request) passed:
  - `checks (solo-crm)`: success
  - `e2e (solo-crm)`: success

## CI
- `.github/workflows/ci.yml`:
  - Triggers: `pull_request` to `main` and `push` to `main`.
  - `permissions: contents: read`.
  - Concurrency: an in-progress run is cancelled only for pull requests.
- Matrix per app. Two checks:
  - `checks (<app>)`: npm ci, lint, typecheck, prettier check, vitest, build. Timeout 15 min.
  - `e2e (<app>)`: Playwright against `npm start` on a fresh SQLite database. Timeout 20 min. The test results are uploaded only on failure.
- Node comes from `.nvmrc`, with the npm cache keyed on the app's lockfile.
- actions/checkout, setup-node and upload-artifact are pinned to full SHAs, with `persist-credentials: false`.
- No deploy, release or publish workflow. No secrets.

## UI SDK
- Packages: `@ui-sdk/react` and `@ui-sdk/core` 0.1.0-beta.24, exact pins. They require React ≥ 19, and the app uses React 19.3.1.
- Skill: `ui-sdk` installed with `npx skills add vercel-labs/ui --skill ui-sdk` into `.claude/skills/ui-sdk`, pinned in `skills-lock.json` (Apache-2.0).
- Guidance for agents is in `AGENTS.md` (`CLAUDE.md` imports it).
- Integrated: one async, server-searched Combobox (`src/components/ui/combobox.tsx`, `record-combobox.tsx`). It is used for:
  - the company picker in the contact and deal forms;
  - the contact pickers in the deal form and deal linking;
  - the record pickers in the activity dialog.
- These replace the selects that were capped at 500 options. The searches are POST server functions with auth and zod validation, a limit of 20, and AND-of-OR token matching.
- Everything else stays on shadcn (preset `b27Gdxdw`) and Base UI ([ADR-0006](../../docs/decisions/0006-ui-sdk-alongside-shadcn.md)).

## Issues found and resolved in Phase 2

| ID | Severity | Issue | Fix |
|---|---|---|---|
| P2-H1 | High | UI SDK registers `--available-*` as non-inheriting, so Base UI Select and menu popups lose their max-height | Register the variables with `inherits: true` first (`ui-sdk-css.ts`) |
| P2-H2 | High | A combobox inside a Base UI Dialog: one Escape or backdrop click closed both | `guardNestedPopups` in the dialog wrappers; the first press closes the list, the second closes the dialog |
| P2-M2 | Medium | Base UI focus guards act one frame late, so a fast Tab leaves the modal | Synchronous Tab trap (`focus-trap.ts`); O2 composes it with a caller's `onKeyDown` |
| P3-M1 | Medium | A contact search with several words found nothing | Token search across fields |
| P3-L1–L5 | Low | 500 on a bogus `?companyId`; listbox label; error state; GET exposed search text; benign abort log | Fixed, or accepted (L5) |
| O1 | Info | A Base UI Select in a Dialog: one backdrop click closes both | Base UI baseline behavior, documented |
| O3 | Info | Accepted | — |
| FLAKE | Medium | Pre-existing e2e race since 1ff9f71: `focusFirstInvalid` moves focus one frame late and can land inside the next `fill`. Seen once in CI (run 47567741945) | Test-only fix 4d56d0c waits for `toBeFocused()`. PRÜFER's deterministic harness fails 3/3 before the fix and passes 3/3 after (review 14). App hardening (skip the focus if the user already moved it) is an accepted Low |

## Verification
- **ORCHESTRA:** c99bb93 in a clean checkout with `CI=true`. npm ci reports 0 vulnerabilities; lint, typecheck, check and build pass; vitest 88/88; Playwright 12/12.
- **PRÜFER:** e2e 12/12 in several consecutive runs per commit. It also checked at runtime:
  - SSR shows the selected label in the HTML;
  - client navigation and hydration under Redact;
  - keyboard-only picking;
  - Escape and outside-press order;
  - Tab trap in Dialog, AlertDialog and Sheet;
  - no listener leaks;
  - POST-only search, with GET returning 405.

## Manual GitHub settings (blocked for agents)
1. Settings → General → Default branch: switch `claude/eloquent-meitner-gxh50d` to **`main`**.
2. Settings → Rules → Rulesets (or Branch protection) for `main`:
   - require a pull request;
   - require the status checks **`checks (solo-crm)`** and **`e2e (solo-crm)`**;
   - block force pushes and deletion.

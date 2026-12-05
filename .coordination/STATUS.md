# Project status — TanStack CRM Examples

Owner: ORCHESTRA (lead / architect / integration)

| Phase | Owner | State |
|---|---|---|
| 0. Repo inspection, research, architecture, ADRs | ORCHESTRA | done (65bca44) |
| 1. Pre-implementation architecture review | PRÜFER | done (48ac75a, merged) |
| 2. Implementation of `apps/solo-crm` | BUILDER | rework (REWORK-1 on 23040c6) |
| 3. Independent review of the real implementation | PRÜFER | 3a in progress on 23040c6 (unchanged parts) |
| 4. Fix critical/high findings | BUILDER | pending |
| 5. Verification of fixes | PRÜFER | pending |
| 6. Integration, final validation, report | ORCHESTRA | pending |

## File ownership
- `apps/solo-crm/**` — BUILDER (writes). PRÜFER reads only, never edits.
- `docs/decisions/**`, `.coordination/STATUS.md`, `.coordination/DECISIONS.md`, root `README.md` — ORCHESTRA.
- `.coordination/handoffs/builder-*.md` — BUILDER.
- `.coordination/reviews/*.md` — PRÜFER.

## Agents (remote sessions started by the user)
- BUILDER — session_01L8ou3FBqi5pLKa7koFmVeJ, branch `claude/peaceful-hawking-a3jl4p` (must be based on this branch).
- PRÜFER — session_01L8ou3EWdnjwuepNpXRs3jF.
- Integration branch: `claude/eloquent-meitner-gxh50d` (ORCHESTRA merges BUILDER's branch here).

## Log
- 10:08 BUILDER proposals 1 (pnpm workspace), 2 (better-sqlite3), 3 (per-user scope) rejected → ADR-0001/0002/0003. 4–6 accepted.
- 10:08 ORCHESTRA's own local subagent duplicates stopped; remote sessions are authoritative.
- 10:38 BUILDER handoff 23040c6: good engineering but ignores D1–D7 (pnpm workspace, per-user scope + open sign-up, no deals/tags, ^ ranges, unrelated history). REWORK-1 issued (9 items). PRÜFER 3a reviewing stable parts in parallel.

## Blockers
(none)

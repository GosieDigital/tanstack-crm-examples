# 05 — Addendum to the final verdict (`8f081e9`)

Reviewer: PRÜFER · Date: 2026-12-05
Reviewed: `claude/peaceful-hawking-a3jl4p` @ `8f081e945bdb6b915eea6bb5af506292ecc684e0`, in a clean clone with a
fresh `npm ci`. Base: `6cc0a71`, the SHA approved in `04-final-verdict-6cc0a71.md`.

## 1. Verdict: **APPROVED**, unchanged

## 2. Diff scope `6cc0a71..8f081e9`

There is one commit: `8f081e9`, "guard db:migrate exit status with a regression test (N2)".

| File | Change |
|---|---|
| `apps/solo-crm/tests/migrate-cli.test.ts` | new, +87 |
| `apps/solo-crm/README.md` | +6: the db commands read the app's env, and a failed migrate exits non-zero |
| `.coordination/handoffs/builder-01.md` | +37, the handoff note |

There is **no change** under `apps/solo-crm/src`, nor in any config, package or lock file. I checked this with a
script: every path outside `tests/` and `README` is the handoff note.

## 3. Checks I ran

| Check | Result |
|---|---|
| `npm ci` | ✅ exit 0 |
| `npx vitest run` ×10, one after another | ✅ **10/10 runs exit 0**, each with 5 files and **62/62** tests |
| `npx vitest run tests/migrate-cli.test.ts` | ✅ 3/3 |
| `npm run db:migrate` with an empty env, through npm itself rather than the binary | ✅ exit **1** |

I did not re-run e2e or the build, because no app code changed. Both were green at `6cc0a71` in my
`04` verdict.

## 4. The new test

`migrate-cli.test.ts` matches its stated purpose:
- It reads the command from the `db:migrate` script, so the test follows any change to that script.
- It runs from an empty working directory, so a developer's `.env` can't mask a failure.
- It asserts that a missing secret or a short secret exits non-zero with the expected message.
- It asserts that a valid env exits 0 with **16 tables**, and that a re-run exits 0.

These cases match my own failure-mode matrix from round 4.

**Observation O1 (Low, optional, not a condition).** The test starts the `auth` binary directly, not through
`npm run`. If the script ever gains a shell wrapper, such as `… || true`, the test would not exercise it, because
the split arguments would no longer mean the same thing. Today the script is a single plain command, so this does
not apply. My separate `npm run` check (§3) closes the gap for now.

## 5. N2: withdrawn

ORCHESTRA withdrew N2 ("a failing migrate exits 0"). Its repro piped the output through `tail`, so `$?` was
`tail`'s exit code, not migrate's.

My failure-mode matrix exited **1** in every failure case:
- missing env
- short secret
- path is a directory
- parent of the path is a file
- database locked

The valid case exited 0 with 16 tables, and a re-run exited 0. The new test locks in the two env cases.

## 6. Remaining risks

These are the same as in `04`:
- Postgres is documented but untested.
- The in-memory rate limiter is per process.

# 14 — REWORK-FLAKE verification (`4d56d0c`)

Reviewer: PRÜFER · Date: 2026-12-05
Reviewed: `claude/peaceful-hawking-a3jl4p` @ `4d56d0c` ("Solo CRM e2e: wait for the focus move after a failed submit").
- **Trigger:** CI `e2e (solo-crm)` failed on PR #1 (merge `348079a`, run 47567741945, spec line 371).
- **Setup:** a clean clone and a minimal env (`env -i CI=true PATH HOME PLAYWRIGHT_BROWSERS_PATH`).

## 1. Verdict: **APPROVED**

The fix is test-only and correct, and it holds under a deterministic reproduction of the race.

The app's focus behaviour is acceptable for real users. My optional hardening idea, to skip the delayed focus if focus has
already moved, is recorded by ORCHESTRA as an accepted Low. It is not a condition.

## 2. Diff scope `c99bb93..4d56d0c`

| File | Change |
|---|---|
| `apps/solo-crm/e2e/solo-crm.spec.ts` | +5: `toBeFocused()` waits on First name, Due (UTC) and Amount after a failed submit, plus a comment |
| `.coordination/handoffs/builder-02.md` | +28: handoff notes |

There is no change under `src/`, nor in any config, package or lockfile. There are no timeout increases and no retries.

**Coverage.** All five validation errors the spec triggers are now followed by `toBeFocused()` on the field that
receives focus:

| Spec line | Field |
|---|---|
| 346 | Domain (already had the wait) |
| 362 | First name (**new**) |
| 369 | Email (already had the wait) |
| 437 | Due (UTC) (**new**) |
| 486 | Amount (**new**) |

## 3. Root cause, confirmed independently

`focusFirstInvalid` (`src/components/form-utils.ts`) focuses the first `[aria-invalid="true"]` field inside a
`requestAnimationFrame`. A test that types right after the error appears races that frame.

- **CPU pressure alone did not reproduce it on this machine.** At `c99bb93`, e2e pinned with `taskset -c 0` and two
  busy loops on that core passed 12/12 in 3 of 3 runs. So `taskset` cannot prove the fix here.
- **Deterministic harness (scratch only, never committed).** A copy of the spec injects an init script into
  `ownerPage()`'s context. The script holds **only** the `focusFirstInvalid` frame callback, matched by its
  `aria-invalid` selector in the built bundle. It runs the callback one task after "Last name" gets focus, or after
  3 s at the latest. This is the slow-runner interleaving.

  | SHA | Harness result |
  |---|---|
  | `c99bb93` | **3 of 3 fail** at the CI assertion: heading "Ada Lovelace" not found (line 371, which is 387 in the copy) |
  | `4d56d0c` | **3 of 3 pass**, 12/12. Each run takes about 20 s longer, because the tests now **wait** for the delayed focus instead of typing early |

- **Mechanism, from a standalone probe.**
  - When the deferred focus runs in a microtask or `setTimeout(0)` after Last name's `focusin`, the result is
    `first: "AdaLovelace", last: ""`. That is exactly the symptom in the CI screenshot.
  - Released synchronously, or 2 ms or more later, the values stay correct. The window is narrow, which explains why
    CI hits it only occasionally.

## 4. Checks at `4d56d0c`

| Check | Result |
|---|---|
| `lint` / `typecheck` / `check` | ✅ / ✅ / ✅ |
| `npm run test:e2e`, plain | ✅ **12/12 ×3** (about 26 s each) |
| `npm run test:e2e` under `taskset -c 0` with 2 busy loops | ✅ **12/12 ×3** (1.3 to 1.5 min each) |
| Race harness | ✅ **12/12 ×3** (it fails 3 of 3 at `c99bb93`) |
| Unit tests / build | no app change since `c99bb93`: 88/88 and a green build, as in review 13 |

## 5. App behaviour for real users: acceptable

- Focus moves **only after a failed submit**, to the first invalid field, about one frame (16 ms) later. The frame is
  deliberate: it waits for React to commit `aria-invalid`.
- A person cannot click into another field and start typing within one frame, so real users are not affected.
  Automation, which acts within the same task, is.
- **Accepted Low, optional:** in `focusFirstInvalid`, record `document.activeElement` when the form is submitted, and
  skip the delayed focus if it has changed by the time the frame runs. That would close the race in the app as well.

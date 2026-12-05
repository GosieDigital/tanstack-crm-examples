# 03 — Verification, round 3 (`1ff9f71`, REWORK-2)

Reviewer: PRÜFER · Date: 2026-12-05
Reviewed: `claude/peaceful-hawking-a3jl4p` @ `1ff9f71`, in a fresh clean clone with a fresh `npm ci`.
Handoff: `.coordination/handoffs/builder-01.md` §8.

## 1. Verdict: **APPROVED WITH CONDITIONS**

- **Fixed:** all four open Lows from round 2 (F6, F7, F8 and F10) and the F12 remainder. Each is verified at
  runtime in the production build.
- **No regression** in the round-2 fixes.
- **One new Medium (N1, test defect):** `npm test` fails **intermittently** with exit code 1, despite 59/59 passing
  tests. This is the only condition. Fix it (a three-line change), or ORCHESTRA accepts it with a reason. The
  verdict then becomes **APPROVED**.

## 2. Checks I ran

| Check | Result |
|---|---|
| `npm ci` | ✅ 0 non-exact specifiers |
| `typecheck` / `lint` / `check` / `build` | ✅ |
| `npm test` | ⚠️ **59/59 tests pass, but exit code 1 in the full run** ("Vitest caught 2 unhandled errors"). See N1. |
| `npm run test:e2e` (prod build, srvx) | ✅ **10/10** |
| `styles.css` (214-line diff) | ✅ formatting only: `git diff -w` shows a single quote-style change; preset tokens unchanged |

## 3. Findings re-verified individually

| ID | Status | Evidence |
|---|---|---|
| F6 `safeRedirect` | ✅ **Fixed** | `src/lib/safe-redirect.ts:15–30`. Signed-in `GET /sign-in?redirect=…`: `%09`, `%0a`, `%5C`, `%2F%2F`, `https://evil.com` → **307 `/dashboard`**; `/contacts?x=1` → 307 `/contacts?x=1`; double-encoded `%252F%252F` → `/%2F%2Fevil.com`, a same-origin path, harmless. No 500 anymore. 18 unit cases. |
| F7 error status | ✅ **Fixed** | `src/server/crm.server.ts:18–26` uses `setResponseStatus(status)` before throwing; `crm-errors.ts:34–47` is a pure mapper. Direct loads of `/contacts/missing`, `/companies/missing`, `/deals/missing` → **HTTP 404** with the not-found page. The refused deal move → 400 (asserted in e2e 6, which I ran). BUILDER's withdrawal of the "always 200" claim is correct. |
| F8 rate limit | ✅ **Fixed (behavioural)** | `src/server.ts:9–17` + `src/lib/client-ip.server.ts:28–49`; `create-auth.ts` `advanced.ipAddress.ipAddressHeaders`. srvx exposes the peer as `request.ip` (`srvx/dist/adapters/node.mjs:373–381`). **Forged headers:** 5 wrong-password sign-ins with a different `x-forwarded-for`, `x-real-ip` and `x-solo-crm-client-ip` on each → `401 401 401 429 429`, so forging does not change the bucket. **Per-client:** after `127.0.0.1` is throttled (429), a request from `127.0.0.2` (`curl --interface`) → 401, and the owner's correct password from `127.0.0.2` → **200**, so one client can no longer lock out another. The "could not determine a client IP" warning no longer appears. |
| F10 focus | ✅ **Fixed** | Chromium: empty contact submit → focus `firstName`; invalid email → `email`; empty company submit → `name`. |
| F12 remainder | ✅ **Fixed** | `safeRedirect` control-character cases, CSRF e2e (POST and GET replays), error-mapping tests (`tests/app-layer.test.ts`). |
| F1–F5, F9, F11 | ✅ still fixed | e2e 1–3, 6, 8 pass; the owner sign-up and closed state behave as in round 2. |

## 3a. F8 forgery probes (ORCHESTRA request)

These were run against the prod build (`npm start`). The **IP Better Auth records in `session.ipAddress`** after a
sign-in shows exactly which IP the rate limiter used, so it proves attribution and not just status codes.

**Without `TRUSTED_IP_HEADER`** (real peer: `127.0.0.1`):

| Forgery attempt | Recorded `session.ipAddress` |
|---|---|
| `x-solo-crm-client-ip: 6.6.6.6` | `127.0.0.1` |
| `X-SOLO-CRM-CLIENT-IP: 6.6.6.7` (upper case) | `127.0.0.1` |
| the header twice (`6.6.6.8`, `6.6.6.9`) | `127.0.0.1` |
| `x-forwarded-for: 6.6.6.10, 1.1.1.1` + `x-real-ip` + private header | `127.0.0.1` (and still 429, so the peer's bucket) |
| private header as a comma list `6.6.6.13, 127.0.0.9` | `127.0.0.1` |

Rotating forged values does not escape the limit: 5 wrong passwords → `401 401 401 429 429`. A different real peer
(`127.0.0.2`) has its own bucket, so the owner can still sign in. Headers are case-insensitive and are deleted before
the peer value is set, which is why case variants and duplicates can't survive.

**Every request path is covered.** The built `dist/server/server.js` default-exports `server_default`, which is
`createServerEntry({ fetch: r => inner.fetch(withClientIp(r, r.ip, …)) })`. The inner Start entry runs a *new* request
scope for the rewritten request (`withStartRequest`: `event.request !== request` → `runInStartRequest`). So
`/api/auth/*`, server functions (`getRequestHeaders()`) and SSR all see the rewritten headers. Static assets are
served by srvx and never reach Better Auth. `vite dev` has no peer, so the header is stripped and one shared bucket
is used. That is dev only and documented.

**With `TRUSTED_IP_HEADER=X-Real-IP`** (mixed case, normalized to lower case):

| Request | Recorded `session.ipAddress` |
|---|---|
| `x-real-ip: 5.5.5.5` | `5.5.5.5` (the proxy value is used, as designed) |
| only a forged `x-solo-crm-client-ip` | empty (ignored), plus the "could not determine a client IP" warning |
| only `x-forwarded-for` | empty (ignored) |
| `TRUSTED_IP_HEADER='x real ip'` | startup aborts: "TRUSTED_IP_HEADER must be a header name such as x-real-ip" |

The design is correct. The residual risk is configuration only: if `TRUSTED_IP_HEADER` is set but the app is reachable
*without* a proxy that overwrites that header, clients choose their own bucket. See §5; README wording is recommended.

## 4. New finding

**N1 — Medium · Test quality / CI · Flaky unhandled rejections make `npm test` fail intermittently**
- **Where:** `tests/app-layer.test.ts:34–38`.

  ```ts
  for (const call of [
    auth.api.crmGetContact({ … }),
    auth.api.crmGetCompany({ … }),
    auth.api.crmGetDeal({ … }),
  ]) { … await crmError(call) … }
  ```

  All three promises start at once, inside the array literal. The company and deal promises reject while the loop is
  still awaiting the first one, so for a moment they are unhandled rejections.
- **Evidence:**
  - Full `npm test`: "Tests 59 passed (59) · Errors 2 errors", with **exit code 1**, from
    `APIError: Company not found` and `Deal not found`, "Unhandled Rejection".
  - The file alone, 3 runs: exit codes `0, 1, 0`.
- **Why it matters:** AC2 requires `npm test` to pass, and CI would go red at random. It also contradicts the
  handoff's §6 "exit 0" claim. The test assertions themselves are correct; only the timing is broken.
- **Fix:** make the list lazy:

  ```ts
  for (const call of [
    () => auth.api.crmGetContact(...),
    () => auth.api.crmGetCompany(...),
    () => auth.api.crmGetDeal(...),
  ]) { const mapped = mapCrmError(await crmError(call())) … }
  ```

  Then run `npx vitest run` about 10 times to confirm exit code 0 every time.

## 5. Notes (not defects)

- **`client-ip.server.ts:34`:** in `vite dev`, the peer is unknown, so the header is removed and dev falls back to a
  single bucket. This is fine for development and documented.
- **`TRUSTED_IP_HEADER`:** it is only safe when a proxy *overwrites* that header. The README should say "a header your
  proxy sets **and overwrites**", e.g. `x-real-ip` with nginx `proxy_set_header`. One sentence is enough; this is
  optional.

## 6. Security, framework, DB and UI summary

Unchanged from round 2 (`02-implementation-review-ed01d37.md` §5–7) and re-confirmed by the passing e2e suite:
single owner, CSRF 403, 401 without a session, clean client bundle, Redact in the production browser, and 16-table
idempotent migrations. New in this round: correct 404 statuses on unknown records, and rate limiting by peer address.

## 7. Remaining risks

- **Postgres.** Untested.
- **Rate limiting.** In memory, so it resets on restart.
- **`TRUSTED_IP_HEADER`.** Misconfiguring it behind a non-overwriting proxy would let clients choose their bucket
  (see §5).

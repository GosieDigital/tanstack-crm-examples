# 0003 — Solo auth model and CRM authorization

Status: Accepted (2026-12-05)

## Context
"Solo" means one operator owns the whole CRM. The CRM plugin denies every HTTP CRM action unless an
`authorize` policy is configured; without `scope` it is single-tenant.

## Decision
- Better Auth email + password.
- Sign-up is permitted only while no user exists (first-run owner bootstrap). Enforced server-side in Better
  Auth (hook/databaseHooks), so a direct POST to `/api/auth/sign-up/email` is rejected afterwards.
- `crm()` without `scope`. `authorize` allows any action for an authenticated session (there is only the owner).
- No organization plugin, no roles, no multi-tenancy.

## Consequences
- Simple and secure for one person. Not a template for teams — that is a later example (RBAC / multi-tenant).

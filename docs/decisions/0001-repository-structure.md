# 0001 — Repository structure: independent apps, no monorepo tooling

Status: Accepted (2026-12-05)

## Context
The repository will hold several TanStack example apps (solo, multi-tenant, SaaS, RBAC …). Each must stay
understandable on its own. Today there is exactly one app.

## Decision
- Each example lives in `apps/<name>/` with its own `package.json` and `package-lock.json` (npm).
- No pnpm/npm workspaces, Turborepo or Nx. No `packages/` directory.
- Repo-level decisions live in `docs/decisions/`; app-specific docs live in the app's README.

## Consequences
- A reader can copy one folder out and it still installs and runs.
- Some duplication between future apps (UI components, auth setup) is accepted.
- Revisit when a second app needs genuinely shared, versioned code (then introduce `packages/` + workspaces).

# 0005 — TanStack Redact with default (full) feature preset

Status: Accepted (2026-12-05)

## Context
Redact replaces react-dom at build time. Start relies on hydration, context, Suspense, lazy, memo, forwardRef
and class error boundaries; Base UI (shadcn preset `b27Gdxdw`, style `base-rhea`) relies on portals.

## Decision
Follow tanstack.com/redact/latest/docs/start exactly: plugins `[tanstackStart(), react(), redact()]`,
`ssr: { noExternal: true }`, keep `react`/`react-dom` installed and normal imports, `redact()` without
feature overrides. Any feature trimming is a later, measured optimisation.

## Consequences
Maximum compatibility. Verified by e2e tests on the production build (direct loads, navigation, forms,
dialogs/menus/portals).

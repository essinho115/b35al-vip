---
name: External .cjs patch scripts don't fit this monorepo layout
description: Why pasted node .cjs scripts targeting client/src fail here, and the project's shifted stance on prediction content
---

The user periodically pastes/generates external `.cjs` patch scripts (e.g. `fix-*.cjs`, `update-home-*.cjs`) that assume a flat Vite layout with `client/src/pages/home.tsx`.

**Reality:** this is a pnpm monorepo. The dashboard lives at `artifacts/b35al-vip/src/pages/home.tsx`; API routes at `artifacts/api-server/src/routes/`. Those scripts fail (wrong path) or overwrite files with content built for the other layout.

**How to apply:** don't run these scripts blindly against the wrong paths. If the user wants a change, implement it directly against the real monorepo paths. To recover a file after a bad script, restore from a clean checkpoint via `git show <clean-commit>:<path> > <path>` (read-only; no destructive git needed).

**Direction change (July 2026):** the project was originally "statistics-only, no prediction/signal/betting." The user later reversed this and explicitly asked to keep the green-signal "cérebro" prediction engine (`brainInfluence`, market modes, `greenAudit`, `activeGreenSignal`, `/brain` route) as a first-class feature. Prediction/green-signal content is now WANTED, not forbidden. See replit.md "User preferences" for the current stance.

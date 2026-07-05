---
name: External .cjs patch scripts don't fit this monorepo
description: Why pasted node .cjs scripts targeting client/src break this project and reintroduce forbidden content
---

The user periodically pastes/generates external `.cjs` patch scripts (e.g. `fix-*.cjs`, `update-home-*.cjs`) that assume a flat Vite layout with `client/src/pages/home.tsx`.

**Reality:** this is a pnpm monorepo. The dashboard lives at `artifacts/b35al-vip/src/pages/home.tsx`; API routes at `artifacts/api-server/src/`. Those scripts fail (wrong path) or, worse, overwrite `home.tsx` with the **old B35 White / Blaze "Cérebro do Branco" UI**.

**Why this matters:** that pasted content reintroduces betting/prediction/entry/signal language ("puxadores + sinal visual", "A entrada continua sendo feita", "Blaze Manual", "whiteBrain") and a `../lib/vip-white-brain` import that doesn't exist (breaks the API build). This directly violates the replit.md rule: statistics/history ONLY, no Blaze/White work.

**How to apply:** do NOT run these scripts blindly. If the user wants a change, implement it directly against the real monorepo paths and keep it statistics-only. To recover after such a script runs, restore affected files from the last clean checkpoint via `git show <clean-commit>:<path> > <path>` (read-only; no destructive git needed).

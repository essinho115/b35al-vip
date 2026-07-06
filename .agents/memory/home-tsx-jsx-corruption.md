---
name: home.tsx JSX corruption from external scripts
description: Why script-generated home.tsx breaks can be unrepairable by close-placement, and how to diagnose
---

The b35al-vip dashboard is a single ~5000-line `artifacts/b35al-vip/src/pages/home.tsx`
rewritten wholesale by the user's external .cjs scripts. When a run produces broken JSX,
the damage can be **scrambled nesting** (a mix of div and non-div tags closed in the wrong
order, net imbalance small e.g. +2), NOT a simple "N missing `</div>` at the tail."

**Why close-placement repair fails:** hand-rolled character scanners that only count
`<div>`/`</div>` will report a clean net (+2) and say "add 2 at the tail," but the real
compiler (vite `@babel/parser` with plugins `["typescript","jsx"]`, and esbuild) rejects
every tail placement because a non-div element is left open mid-file. Babel error
locations (UnwrappedAdjacentJSXElements / UnterminatedJsxContent) **bubble up** and shift
with where you truncate — so they are NOT the fixed bug line.

**Reliable diagnosis:** `ts.createSourceFile(...,true,ts.ScriptKind.TSX).parseDiagnostics`
and `@babel/parser` are the oracles; trust them over custom scanners. To locate the true
break, bisect prefixes of the return body closing the ACTUAL open-tag stack (divs AND
components), not `</div>`-only. Beware: this component has TWO+ `return (` lines (nested
helpers); detect the component's real return as the line before `<div className="relative
min-h-screen ...">`, not the first `return (`.

**When unrepairable:** the previous good checkpoint's file is the fastest recovery.
Ask the user before rolling back — a rollback discards the script's new content, which is
a far-reaching decision they must own. Prefer having them re-run a corrected script.

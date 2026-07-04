---
name: DoubleFamble SSE ingestion
description: Shape of the DoubleFamble "Double" wheel SSE stream and the ingestion/dedup rules used by the B35AL VIP ANALYTICS panel.
---

The B35AL VIP ANALYTICS panel ingests `https://doublefamble.sortehub.online/api/stream`.

Stream shape (verified live):
- HTTP 200, `content-type: text/event-stream`.
- First frame is `event: snapshot` with `data: {total, recent:[...]}` (recent is ~large; total was ~117k).
- Subsequent frames are incremental events with the same record shape.
- Record fields: `signalId`, `gameId`, `number`, `color`, `parity`, `range`, `date`, `createdAt`, `source` ("Banana Double VIP V1"), `_received_at`.

Rules that are decisions, not code-derivable:
- **Color is always derived from `number`, never trusted from the payload's `color`.** Mapping: 0=white, 1-7=red, 8-14=black.
- **Why:** the panel is a neutral statistics/history tool; deriving color guarantees the white (zero) count is authoritative regardless of upstream labeling.
- Dedup precedence: `gameId` → `signalId` → (`number` + `createdAt`). The first two are enforced by unique DB indexes + `onConflictDoNothing` (race-safe); the last is a read-check fallback for records missing both ids.
- Parse SSE by splitting the buffer on `\n\n`, then per-frame read `event:` / `data:` line prefixes. The snapshot's records live under `recent`; also accept `records`/`data` arrays or a single bare record object.

Product constraint (durable): this panel is statistics/history ONLY — never introduce betting, prediction, entry, gale, or green/red *signal* language. It is separate from the older unrelated `/b35-white` routes.

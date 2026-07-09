---
name: Spins API limit cap
description: How the /b35al-vip/spins limit validation and applied cap interact
---
The `/b35al-vip/spins` `limit` param is Zod-validated from the OpenAPI spec (max 50000) and the route passes a deep-history max to `normalizeLimit`, so large limits now work end-to-end (frontend deep brain fetches the full DB, ~36k rows, every 60s). Default (no limit) stays 60.
**Why:** user scripts hand-edit the generated Zod file to raise limits; codegen reverts that. The spec (`lib/api-spec/openapi.yaml`) is the source of truth — align it and re-run codegen instead.
**How to apply:** on 400s from `/spins`, compare requested limit vs the spec max; on "returns fewer rows than asked", check the `normalizeLimit` maxLimit argument in the route. Hand edits to `lib/api-zod/src/generated/*` must be mirrored in the spec. Watch payload weight if deep-limit fetches get more frequent.

---
name: Spins API limit cap
description: Frontend history fetch limits must respect the spins API max
---
The `/b35al-vip/spins` query param `limit` is Zod-validated with max 10000 (OpenAPI spec), and the server caps applied limit at 3000 anyway.
**Why:** a user script set a frontend deep-history limit of 50000, causing silent 400s on every refetch.
**How to apply:** when verifying script runs, watch for 400s on `/spins` in API logs; any frontend `*_LIMIT` constant used in `useListVipSpins` must be ≤ 3000.

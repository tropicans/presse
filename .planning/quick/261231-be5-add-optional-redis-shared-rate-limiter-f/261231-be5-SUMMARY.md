---
quick_id: 261231-be5
slug: add-optional-redis-shared-rate-limiter-f
status: complete
date: 2026-12-31
commit: 5bfae1e
---

# Quick Summary 261231-be5: Optional Redis Shared Rate Limiter for Multi-Instance

## Changes Made
- [package.json](../../../package.json) / [package-lock.json](../../../package-lock.json) / [next.config.ts](../../../next.config.ts) (commit `5bfae1e`): Installed `ioredis` (`^6.2.0`) and added `"ioredis"` to `serverExternalPackages`.
- [src/lib/rate-limit.ts](../../../src/lib/rate-limit.ts):
  - Kept synchronous `rateLimit()` intact (bounded `MAX_STORE_SIZE = 10_000`, expired pruning, FIFO eviction, `getClientIp()`).
  - Added `rateLimitAsync(key, config)` using `ioredis` and an atomic Lua fixed-window script (`INCR` + `PEXPIRE` + `PTTL` self-healing) under prefix `isian:rl:` when `REDIS_URL` (`redis://` or `rediss://`) is set.
  - Bypasses `RATE_LIMIT_SINGLE_INSTANCE_OK` when `REDIS_URL` is configured; validates `REDIS_URL` scheme explicitly.
  - Uses `lazyConnect: true`, `enableOfflineQueue: false`, `maxRetriesPerRequest: 1`, `connectTimeout: 2000`, `commandTimeout: 1500`, `15s` failure backoff, throttled warning logs (`30s`), and automatic fallback to the bounded in-memory limiter during transient Redis outages.
- [src/lib/rate-limit.test.ts](../../../src/lib/rate-limit.test.ts): Added 4 unit tests for `rateLimitAsync` (shared Redis allow/reject + bypassing single-instance guard in prod, fallback with backoff on Redis error, malformed `REDIS_URL` rejection, and prod guard enforcement when `REDIS_URL` is absent).
- Migrated all 11 `rateLimit(...)` calls across 10 API routes to `await rateLimitAsync(...)`.
- [docker-compose.yml](../../../docker-compose.yml) / [.env.production.example](../../../.env.production.example): Added `REDIS_URL: ${REDIS_URL:-}` to `&app-env` (shared by `app` and `app-bench-1..4`), added optional `redis` service under `profiles: ["redis", "bench"]` pinned to `redis@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe` (`redis:7.4.12-alpine`, ephemeral `--maxmemory 128mb --maxmemory-policy allkeys-lru`, internal network only), and documented `REDIS_URL` in `.env.production.example`.

## Verification
- `npm test` — `35/35` files passed, `338 passed | 2 skipped (340)`.
- `npm run lint` & `npx tsc --noEmit --pretty false` — exit `0`.
- `npm audit --omit=dev` — unchanged (`0 critical`, `6 high`, `4 moderate`, `10 total`).
- `docker compose --env-file .env.production config --images` — unchanged default stack (no forced Redis).
- `docker compose --env-file .env.production --profile redis config --images` — includes `redis@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe`.
- Docker rebuild (`app` + `worker`) — built cleanly (`isian-app` healthy, `isian-worker` running; `postgres`/`minio` untouched).
- Live HTTP checks (`http://127.0.0.1:3456`): `health={"status":"ok"}`, `GET /api/public/forms/attendance-template` → `200`, `GET /api/public/forms/INVALID!!` → `404`, `POST /api/public/forms/INVALID!!/submit` → `404`, `GET /api/public/invite/verify` → `400`, CSP nonce present on `/admin/login`.
- Real Redis Lua smoke test against ephemeral `redis@sha256:7f7d30b7...` container using the exact `FIXED_WINDOW_LUA` from `src/lib/rate-limit.ts`: `{"r1":[1,60000],"r2":[2,59999],"r3":[3,59999],"rHeal":[6,60000]}`.

## Notes
- Single-instance production continues working unchanged without `REDIS_URL` as long as `RATE_LIMIT_SINGLE_INSTANCE_OK="true"`.
- To enable shared Redis in production or multi-instance setups: set `REDIS_URL="redis://redis:6379"` in `.env.production` and run `docker compose --env-file .env.production --profile redis up -d redis && docker compose --env-file .env.production up -d --no-deps app`.
- For multi-instance scaling, also separate `prisma migrate deploy` out of `start.sh` into a dedicated init step before running multiple `app` replicas concurrently.

---
quick_id: 261231-b1j
slug: pin-pgsty-silo-digest-and-clean-docker-c
status: complete
date: 2026-12-31
commit: 9cabcc9
---

# Quick Summary 261231-b1j: Pin `pgsty/silo` Digest & Clean `docker-compose.yml` Security TODOs

## Changes Made
- [docker-compose.yml](../../../docker-compose.yml) (commit `9cabcc9`):
  - Pinned `minio` image from `pgsty/silo:latest` to immutable multi-arch OCI index digest `pgsty/silo@sha256:4689ceceda2aa0fd266c3c25036442a5c3af47abff78598a29c6df567c0942b8` (`linux/amd64` `sha256:bd57c9c1...` + `linux/arm64` `sha256:f14911ef...`, inspected 2026-12-31).
  - Removed `# TODO(security): Pin pgsty/silo image by immutable digest in production.` and replaced it with a provenance comment.
  - Replaced `# TODO(security): Rotate to separate MINIO_ROOT_USER / MINIO_ROOT_PASSWORD ...` with a concise operational note referencing `.env.production.example` while preserving backward-compatible fallback env behavior.

## Verification
- `docker compose --env-file .env.production config --images` → confirmed `pgsty/silo@sha256:4689ceceda2aa0fd266c3c25036442a5c3af47abff78598a29c6df567c0942b8`.
- `git grep -n "TODO(security)" -- docker-compose.yml` → `0` matches (exit `1`).
- `Invoke-RestMethod -Uri http://127.0.0.1:3456/api/health` → `{"status":"ok"}`.
- Local `isian-minio` (`minio/minio@sha256:14cea493...`), `isian-app`, `isian-worker`, and `isian-postgres` were intentionally left running without rebuild/recreate because no `app`/`worker` source or build files changed.

## Remaining Manual Production Ops
- Actual rotation of production `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` vs a bucket-scoped `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` service account remains a manual server-side step (documented in `.env.production.example`).
- On `root@isian:/opt/jott`, compare the currently running `isian-minio` image digest before pulling and recreating `minio` with `--no-deps`.

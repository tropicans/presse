# Project Roadmap

## Current Milestone: v2.6 — Comprehensive Security Hardening

**Goal:** Menutup seluruh temuan audit keamanan defensif (`SECURITY-AUDIT.md`: dependensi kritis, pencabutan sesi JWT, undangan admin, token worker, header HTTP, rate limiting, upload/EXIF/ZIP, prompt injection & PII LLM, formula injection Excel, serta hardening container/Nginx) secara bertahap dimulai dari test reproduksi gagal (RED).

### Phases
- [x] **Phase 64:** Reproducing Security Tests First — RED Phase (`SEC-01`)
- [x] **Phase 65:** Safe Dependency Upgrades (`npm audit fix`) (`SEC-02`)
- [x] **Phase 66:** Auth Revocation, Invitation Crypto/Atomicity, Worker Token & Security Headers (`SEC-03..07`)
- [x] **Phase 67:** Rate Limiting, Upload/EXIF Hardening, Cache Bounds, Atomic File Link & Streaming ZIP (`SEC-08..12`)
- [x] **Phase 68:** LLM PII/Prompt-Injection Guard, Excel Formula Hardening & API Bounds (`SEC-13..16`)
- [x] **Phase 69:** Worker Least-Privilege Env, Dockerfile/Compose/Nginx Hardening (`SEC-17`)
- [x] **Phase 70:** Full Validation, Smart Container Rebuild & Live Security Verification (`SEC-18`)

## Completed Milestones

- [Milestone v2.5: UX Audit Remediation & Interaction Polish (Shipped: 2026-12-30, `d0cc229`)](REQUIREMENTS.md) — Phases 59-63
- [Milestone v2.4: Editorial Monochrome Unification & antislop-ui Remediation (Shipped: 2026-12-30, `7a2b809`)](REQUIREMENTS.md) — Phases 54-58
- [Milestone v2.3: File Upload & MinIO Object Storage (Shipped: 2026-11-16)](milestones/v2.3-ROADMAP.md) — Phases 46-53
- [Milestone v2.2: Agreement & Terms Checkbox Field Support (Shipped: 2026-10-01)](milestones/v2.2-ROADMAP.md) — Phases 41-45
- [Milestone v2.1: Admin Invitation System & Google OAuth Access Delegation (Shipped: 2026-09-28)](milestones/v2.1-ROADMAP.md) — Phases 37-40
- [Milestone v2.0: UI/UX Density & Information Hierarchy Refactor (Shipped: 2026-09-27)](milestones/v2.0-ROADMAP.md) — Phases 31-36
- [Milestone v1.9: Interactive Analytics & Submission Data Visualization (Shipped: 2026-09-27)](milestones/v1.9-ROADMAP.md) — Phases 28-30
- [Milestone v1.8: Editorial Minimalist Monochrome Transformation (Shipped: 2026-09-27)](milestones/v1.8-ROADMAP.md) — Phases 24-27
- [Milestone v1.7: Performance, Infrastructure Hardening & Real User Observability (Shipped: 2026-09-26)](milestones/v1.7-ROADMAP.md) — Phases 19-23
- [Milestone v1.6: Interactive Form Live Preview with Real-Time Draft Synchronization (Shipped: 2026-09-26)](milestones/v1.6-ROADMAP.md) — Phases 14-18
- [Milestone v1.5: Dynamic Multi-Page Forms, Likert Scales, Quiz Engine & Conditional Branching (Shipped: 2026-09-26)](milestones/v1.5-ROADMAP.md) — Phases 9-13
- [Milestone v1.4: Universal Attendance Form Migration & Dynamic Builder (Shipped: 2026-09-25)](milestones/v1.4-ROADMAP.md) — Phases 6-8
- [Milestone v1.3: Dynamic Form Builder MVP (Shipped: 2026-09-25)](milestones/v1.3-ROADMAP.md) — Phases 1-5

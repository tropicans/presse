---
quick_id: 261231-b2z
slug: add-nonce-based-content-security-policy-
status: complete
date: 2026-12-31
commit: 4d970da
---

# Quick Summary 261231-b2z: Nonce-Based `Content-Security-Policy` via Next.js 16 Proxy

## Changes Made
- [src/lib/csp.ts](../../../src/lib/csp.ts) (commit `4d970da`): Added `generateCspNonce()` (128-bit `crypto.getRandomValues` base64), `isHttpsRequest(headers, protocol)`, and `buildContentSecurityPolicy(nonce, options)`.
- [src/lib/csp.test.ts](../../../src/lib/csp.test.ts): Added 4 unit tests verifying nonce entropy/uniqueness, strict production `script-src` without `'unsafe-inline'`/`'unsafe-eval'`, dev/HTTPS directive toggles, and `x-forwarded-proto` detection.
- [src/proxy.ts](../../../src/proxy.ts): Implemented Next.js 16 `proxy()` setting fresh `x-nonce` and `Content-Security-Policy` on both request and response headers (overwriting any spoofed client `x-nonce`), excluding `api`, `_next/static`, `_next/image`, static file extensions, and prefetch requests.
- [src/app/layout.tsx](../../../src/app/layout.tsx): Converted `RootLayout` to `async`, read `x-nonce` via `await headers()`, and attached `nonce={nonce}` + `suppressHydrationWarning` to the inline `themeScript` `<script>` tag.

## Policy Summary
- `default-src 'self'`
- `script-src 'self' 'nonce-<nonce>' 'strict-dynamic'` (`'unsafe-eval'` only in `development`)
- `style-src 'self' 'unsafe-inline'` (retained because React inline `style={{ ... }}` attributes are used across form and admin UI)
- `img-src 'self' blob: data:`
- `font-src 'self' data:`
- `connect-src 'self'`
- `object-src 'none'`
- `base-uri 'self'`
- `form-action 'self' https://accounts.google.com`
- `frame-ancestors 'none'`
- `upgrade-insecure-requests` (only when `x-forwarded-proto` / request protocol is HTTPS)

## Verification
- `npm test` — `35/35` files passed, `334 passed | 2 skipped (336)`.
- `npm run lint` — exit `0`.
- `npx tsc --noEmit --pretty false` — exit `0`.
- Docker rebuild (`app` + `worker`) — Next.js `16.5.3` built cleanly with `ƒ Proxy (Middleware)` and all HTML routes dynamic (`ƒ`). `isian-app` healthy, `isian-worker` running. `postgres`/`minio` untouched.
- Live HTTP checks (`http://127.0.0.1:3456`):
  - `GET /api/health` → `{"status":"ok"}`
  - Unique nonce on consecutive `GET /f/attendance-template` requests (`sameNonce=False`)
  - Spoofed `x-nonce: SPOOFED123` ignored (`hasSpoof=False`)
  - `X-Forwarded-Proto: https` enables `upgrade-insecure-requests`; plain HTTP omits it
  - `GET /api/files/bad!!id` → `401 Unauthorized` without proxy CSP override
  - `GET /admin/login` HTML → `13` nonced scripts, `0` unnonced inline scripts
- Playwright headless Chromium check (`verify-csp.mjs`) across `/admin/login`, `/f/attendance-template`, `/success?slug=attendance-template`:
  - `status: 200`, `hasCspNonce: true`, `themeBefore: "light"`, `themeAfter: "dark"`, `cspViolations: []`, `consoleErrors: []`, `pageErrors: []`.

## Caveats
- Admin pages behind Google OAuth were not exercised in headless Chromium; confirm zero CSP violations after signing into `/admin/forms` and `/admin/forms/[id]` in production (especially `style-src` and OAuth redirects).
- `src/app/f/[slug]/page.tsx` retains `export const revalidate = 30`, which is superseded at render time by `headers()` in `RootLayout`, while `getPublicFormRows()` continues serving from its in-memory TTL + singleflight cache.

# DESIGN.md — Form (Editorial Minimalist Monochrome)

Canonical design system specification for **Form** (Milestone v2.4).
This document supersedes the conflicting prototypes in `new_design/dashboard/DESIGN.md` and `new_design/form edit/DESIGN.md`.

**Dial:** `ENERGY 1 / RHYTHM 2 / MOTION 1`

## 1. Design Read & Identity

Reading this as: **dynamic public form portal and multi-view admin suite** for **government/institutional staff and respondents**, in an **Editorial Minimalist Monochrome** style (printed ledger & architectural clarity), dial **ENERGY 1 / RHYTHM 2 / MOTION 1**.

- **Brand Asset (confirmed existing asset):** `Form` squircle icon (`public/icon.png` / `src/app/icon.png`) and official institutional emblem (`public/garuda.png`) rendered on public form headers (`PublicFormShell`).
- **Why this palette?** Pure monochrome black/white/neutral ink eliminates decorative hue noise so user-authored form content, responses, and validation errors carry absolute focus (R-01, R-29, R-31).
- **One deliberate accent:** Solid ink inversion (black surface with white text in light mode; white/zinc-100 surface with dark text in dark mode) for the single primary action per view, plus semantic green/red strictly for validation, pass/fail status, and destructive actions.
- **Identity motif:** Architectural hairline & heavy structural rules (`1px` hairline, `2px` interactive border, `4px` masthead/section anchor), ruled-paper background texture (`32px` horizontal hairlines in both light and dark modes), and monospace bracketed/tabular metadata (`01 / 04`, slugs, IDs).

## 2. Palette & WCAG AA Contrast Tokens

Active palette: **neutral monochrome core + ink-inversion accent** (0 decorative chromatic hues; no blue-purple AI gradients, no cyan/teal).

### Light Mode (Printed Sheet)
- Canvas: `#ffffff` with subtle `32px` horizontal hairline texture (`rgba(0, 0, 0, 0.035)`)
- App Surface: `#f8fafc` (`--bg-app`) / Card Surface: `#ffffff` (`--bg-surface`)
- Primary Ink: `#0f172a` (`--text-primary`) / Structural Black: `#000000` (`--primary-900`)
- Secondary Ink: `#475569` (`--text-secondary`)
- Muted Ink: `#52525b` (`--text-muted`, >= 7:1 on `#ffffff`, >= 6.5:1 on `#f1f5f9`)
- Borders: `#d4d4d8` (`--border-default`), `#e4e4e7` (`--border-subtle`), `#0f172a` (`--border-focus`)
- Semantic Success: bg `#f0fdf4` / text `#166534` (>= 6.5:1)
- Semantic Error: bg `#fef2f2` / text `#991b1b` (>= 6.8:1)
- Semantic Warning: bg `#fefce8` / text `#854d0e` (>= 6.2:1)

### Dark Mode (Photographic Darkroom)
- Canvas: `#0b0d0e` with subtle `32px` horizontal hairline texture (`rgba(255, 255, 255, 0.025)`)
- Surface: `#13161a` (`--bg-surface`), Elevated: `#1c2026` (`--bg-surface-elevated`)
- Primary Ink: `#f4f4f6` (`--text-primary`, `--ledger-ink`)
- Secondary Ink: `#d4d4d8` (`--text-secondary`)
- Muted Ink: `#a1a1aa` (`--text-muted`, >= 6.0:1 on `#13161a`, >= 5.2:1 on `#1c2026`)
- Borders: `#272c35` (`--border-default`), `#1c2026` (`--border-subtle`), `#f4f4f6` (`--border-focus`)
- Semantic Success: bg `rgba(34, 197, 94, 0.14)` / text `#86efac`
- Semantic Error: bg `rgba(239, 68, 68, 0.14)` / text `#fca5a5`
- Semantic Warning: bg `rgba(250, 204, 21, 0.12)` / text `#fde047`

## 3. Typography (via `next/font/google`)

Loaded via `next/font/google` in `src/app/layout.tsx` (zero render-blocking CSS `@import`).

| Role | CSS Variable | Typeface | One-line Reason (R-06, R-31) |
|---|---|---|---|
| UI & Controls | `--font-family` (`--font-inter`) | `Inter` (400, 500, 600, 700) | High legibility at compact table/form-builder sizes (13-15px) for dense Indonesian administrative workflows. |
| Display / Masthead | `--font-family-display` (`--font-playfair-display`) | `Playfair Display` (400, 600, 700, 900) | Editorial serif authority for page titles and public form mastheads, anchoring the printed-ledger character. |
| Long-form Reading | `--font-family-serif` (`--font-source-serif-4`) | `Source Serif 4` (400, 600, 700) | Comfortable editorial reading measure for descriptions and prose blocks. |
| Metadata & Code | `--font-family-mono` (`--font-jetbrains-mono`) | `JetBrains Mono` (400, 500, 600, 700) | Tabular precision for step counters (`01 / 04`), slugs, IDs, scores, and timestamps (never used for large decorative headings). |

Uppercase labels use restrained letter-spacing (`0.04em` to `0.06em`) for legibility.

## 4. Geometry, Elevation & Line Hierarchy

- **Radii:** Architectural restraint — sharp `0px` on primary editorial form cards and structural containers; disciplined `--radius-sm: 4px`, `--radius-md: 6px`, `--radius-lg: 8px` on dense admin controls/inputs; `--radius-pill: 9999px` reserved strictly for the floating theme toggle pill and compact status chips where distinction aids scanning (R-11).
- **Elevation (No Floating Blobs):** Ambient drop shadows are abolished on static cards and containers (`box-shadow: none`). Shadows are reserved strictly for true overlay/floating layers: dropdown popovers and modal dialogs (R-12).
- **Glassmorphism Cap:** `backdrop-filter: blur(...)` is limited to modal backdrops (1 element type, well under the 1-2 dose cap) (R-10).
- **Glow Cap:** Zero decorative glow (`--shadow-glow: none`) (R-13).
- **Line Hierarchy:**
  - `1px` hairline: grid dividers, table cell rules, secondary outlines.
  - `2px` structural: form card outlines, active borders, focus indicators.
  - `4px` anchor: section headers, masthead dividers.

## 5. Layout, Navigation & Interactive Controls

- **Rhythm (RHYTHM 2):** Consistent spacing scale (`4/8/12/16/20/24/32/40/48px`), varied by screen job: editorial single-column focus for `/f/[slug]`, `/success`, `/admin/login`, `/admin/invite`; dense command workspace for `/admin/forms`, `/admin`, `/admin/users`, `/admin/forms/[id]`, `/admin/forms/[id]/submissions`, and `/admin/forms/[id]/analytics`.
- **Navigation Integrity (R-24):** Every link points to an existing route; `/admin/users` is shown only to `SUPERADMIN`; no circular `/admin/login` or `/` dead-end links; mobile (`<= 960px`) provides `.forms-mobile-nav` on `/admin`, `/admin/forms`, and `/admin/users`.
- **Theme Toggle Placement:** Bottom-right floating pill; lifted above `.forms-mobile-nav` on `<= 960px` (`bottom: 84px; z-index: 1050`) so it is never obscured.
- **Touch Targets & Affordances (R-03, R-39):** Base CSS sets `cursor: pointer` on enabled interactive elements and `cursor: not-allowed` on disabled controls. Interactive buttons/links/inputs on mobile (`<= 640px`) maintain `min-height: 44px`.
- **Keyboard & Focus (R-32):** Visible `2px solid var(--border-focus)` `:focus-visible` indicator across all interactive elements. Modals use `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and close on `Escape`.
- **Motion (MOTION 1):** Hover/active color inversions (`<= 150ms`) and brief one-shot feedback transitions only. **No endless pulse/bounce loops** on status dots or chrome; non-essential motion halts under `prefers-reduced-motion: reduce`.
- **Icons & Copy (R-02, R-04, R-08, R-09):** No em dashes in UI copy, no decorative emoji (`⚡`), no sparkle/AI buzzword badges, no fake macOS traffic-light dots, no ornamental arrows on every button. Inline SVGs carry `aria-hidden="true"` when decorative.
- **UI States (R-27):** Every data view separates `loading` (skeleton/status), `error` (message + retry/back action, never stacked with empty state), `empty` (why empty + next action), and `filtered-empty` (reset filter action).

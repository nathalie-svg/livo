# Design Tokens — Livo

Single source of truth for the visual/tech stack. If you change a color, font, or
icon library, update it **here first**, then propagate to the source files listed
under each token. AI agents and contributors should treat this file as authoritative
and consult it before introducing new visual values.

## Stack

| Concern       | Choice                                   | Defined in |
|---------------|-------------------------------------------|-----------|
| Framework     | React 18 + TypeScript, Vite               | `package.json`, `vite.config.ts` |
| Styling       | Tailwind CSS                              | `tailwind.config.js`, `src/index.css` |
| Icons         | `lucide-react`                            | `package.json` — the only icon library; do not add another |
| Backend       | Supabase (Postgres, `@supabase/supabase-js`) | `src/lib/supabase.ts` |
| Charts        | Hand-built (Tailwind divs), no charting library | `src/components/ui/Charts.tsx` |

To change the icon library: swap the `lucide-react` import across
`src/components/**` and `src/pages/**`, update `package.json`, and update this table.

## Typography

Defined in `tailwind.config.js` (`theme.extend.fontFamily`) and loaded via Google
Fonts `@import` in `src/index.css:1`.

| Token          | Font                          | Usage                        |
|----------------|-------------------------------|-------------------------------|
| `font-sans` / `font-display` | Plus Jakarta Sans (400–800) | Default UI text (set as `html` default) |
| `font-mono`    | JetBrains Mono (400–600)      | Tabular/numeric data (use with `.tabular` utility) |

To change a typeface: update the Google Fonts `@import` URL in `src/index.css:1`
and the matching entry in `tailwind.config.js` `fontFamily`.

## Color Palette

Defined in `tailwind.config.js` (`theme.extend.colors`) as full 50–950 scales.
**Always reference the semantic name** (e.g. `bg-brand-600`, `text-danger-700`) —
never hardcode a hex value in a component.

| Token     | Role                                   | Base (500) | Notes |
|-----------|------------------------------------------|-----------|-------|
| `brand`   | Primary brand color (green)              | `#18b883` | Logo, primary buttons, active nav state |
| `accent`  | Secondary accent (cyan/blue)              | `#0bb6ef` | Highlights, secondary status (e.g. "partial") |
| `ink`     | Neutral grays for text/borders/surfaces   | `#677591` | Body text, borders, disabled states |
| `success` | Positive semantic state                   | `#10b981` | Paid invoices, active integrations |
| `warning` | Caution semantic state                    | `#f59e0b` | Pending invoices, medium priority |
| `danger`  | Negative/error semantic state             | `#ef4444` | Overdue invoices, destructive actions |

Full scales (copy exact hex values from `tailwind.config.js` when regenerating a
palette — do not eyeball intermediate steps):

```
brand:  50 #eefdf6  100 #d6f9e9  200 #b0f2d6  300 #7ce6bd  400 #42d29c
        500 #18b883  600 #0a9569  700 #087857  800 #0a5f47  900 #0a4d3c  950 #042b22
accent: 50 #eefbff  100 #d6f8ff  200 #b0f0ff  300 #76e4ff  400 #36d0ff
        500 #0bb6ef  600 #0092cd  700 #0074a6  800 #085e88  900 #0d4d71  950 #073150
ink:    50 #f6f7f9  100 #eceef2  200 #d5dae3  300 #b0b9ca  400 #8593ac
        500 #677591  600 #525d76  700 #434b60  800 #3a4053  900 #343948  950 #222531
success: 50 #ecfdf5 100 #d1fae5 200 #a7f3d0 300 #6ee7b7 400 #34d399
          500 #10b981 600 #059669 700 #047857 800 #065f46 900 #064e3b
warning: 50 #fffbeb 100 #fef3c7 200 #fde68a 300 #fcd34d 400 #fbbf24
          500 #f59e0b 600 #d97706 700 #b45309 800 #92400e 900 #78350f
danger:  50 #fef2f2 100 #fee2e2 200 #fecaca 300 #fca5a5 400 #f87171
          500 #ef4444 600 #dc2626 700 #b91c1c 800 #991b1b 900 #7f1d1d
```

To rebrand: regenerate all 11 steps of a scale (a tool like Tailwind's shade
generator or a design tool's ramp generator keeps contrast consistent), replace the
block in `tailwind.config.js`, then update the hex values in this table.

## Elevation & Shape

Defined in `tailwind.config.js` (`theme.extend.boxShadow`, `borderRadius`).

| Token           | Value | Usage |
|-----------------|-------|-------|
| `shadow-soft`   | `0 1px 3px 0 rgba(16,24,40,0.04), 0 1px 2px 0 rgba(16,24,40,0.03)` | Buttons, subtle surfaces |
| `shadow-card`   | `0 2px 8px -2px rgba(16,24,40,0.06), 0 4px 16px -4px rgba(16,24,40,0.05)` | Default card elevation |
| `shadow-pop`    | `0 8px 32px -8px rgba(16,24,40,0.12), 0 2px 8px -2px rgba(16,24,40,0.06)` | Hover/active elevated state |
| `rounded-xl2`   | `1.25rem` | Extra-large corner radius (beyond Tailwind's default `xl`) |

## Motion

Defined in `tailwind.config.js` (`theme.extend.keyframes` / `animation`).

| Token             | Duration | Usage |
|-------------------|----------|-------|
| `animate-fade-in`   | 0.2s | Page/content mount |
| `animate-slide-up`  | 0.25s | Modals, dropdowns entering from below |
| `animate-slide-down`| 0.2s | Dropdowns entering from above |
| `animate-scale-in`  | 0.15s | Popovers, small overlays |
| `animate-pulse-soft`| 2s loop | Live-status dots (e.g. "Wompi conectado") |
| `animate-shimmer`   | 1.5s loop | Loading skeletons (`.skeleton` utility) |

## Reusable Component Classes

Defined in `src/index.css` under `@layer components`. Prefer these over rebuilding
the same styles inline.

| Class | Purpose |
|-------|---------|
| `.card` | White rounded surface with `shadow-card` and `ink-100` border |
| `.card-hover` | Adds hover transition to `shadow-pop` + darker border |
| `.input` | Standard form input (border, focus ring in `brand-500`) |
| `.label` | Small uppercase field label |
| `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-danger` | Button variants — also exposed as the `<Button variant="...">` component in `src/components/ui/Button.tsx` |
| `.badge` | Pill-shaped status badge base — paired with color classes in `src/components/ui/Badge.tsx` |
| `.skeleton` | Shimmering loading placeholder |
| `.scrollbar-thin` | Thin custom scrollbar (`ink-300`/`ink-400`) |

## Icon Usage Convention

All icons come from `lucide-react`. Import only the icons used:

```tsx
import { Building2, Wallet } from 'lucide-react';
```

Standard sizing follows Tailwind width/height utilities inline (`w-4 h-4`,
`w-5 h-5`, `w-4.5 h-4.5`) rather than a wrapper component — match the size used by
sibling icons in the same context (e.g. nav icons are `w-4.5 h-4.5` in
`src/components/Layout.tsx`).

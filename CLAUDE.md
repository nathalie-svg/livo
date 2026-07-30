# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Livo — a property management platform (panel administrativo) for Colombian
residential complexes (conjuntos residenciales / propiedad horizontal). Single-tenant
admin panel; all data scoped to one hardcoded `COMPLEX_ID`
(`src/lib/supabase.ts`).

There is now a lightweight demo login (`src/components/Login.tsx`) with two
hardcoded accounts defined in `src/lib/auth.ts` that switches `COMPLEX_ID` on
sign-in. One account uses real Supabase data as before. The other
(`admin1@livo.com`) is fully local — it never touches Supabase and reads/writes
via `src/lib/localData.ts` (browser localStorage) instead. Pages that support
both must branch on `isLocalComplex(COMPLEX_ID)` before hitting Supabase.
Either account's display name and login password can be overridden per-browser
via "Mi perfil" (`src/pages/Profile.tsx`); overrides are stored in
`localStorage` under `livo_profile_overrides` and read/written in
`src/lib/auth.ts` — so a login attempt with the documented demo password can
fail in a browser where someone changed it, and clearing that `localStorage`
key resets both accounts back to their hardcoded defaults.

**Current phase: UI-first with hardcoded/dummy data.** The product is meant to be
fully navigable using dummy data before any real backend wiring happens. Note that
`src/lib/supabase.ts` and some calls (e.g. `src/App.tsx` querying `tickets` /
`reservations` for badge counts) already assume a live Supabase connection — treat
this as a known gap to reconcile, not something to silently "fix" by building out
more real backend integration unless asked.

## Commands

```bash
npm run dev        # start Vite dev server
npm run build      # production build
npm run preview    # preview the production build
npm run lint       # eslint .
npm run typecheck  # tsc --noEmit -p tsconfig.app.json
```

No test framework is configured — there are no test files and no test script.

## Architecture

- **Routing**: no router library. `src/App.tsx` holds a `page` string in state
  (`type Page` defined in `src/components/Layout.tsx`) and conditionally renders one
  of `src/pages/*.tsx`. Navigate by calling the `onNavigate` prop, not by changing URLs.
- **Path alias**: `@/` maps to `src/` (e.g. `@/lib/types`) — configured in
  `tsconfig.app.json` / `vite.config.ts`. Always import via the alias, not deep
  relative paths.
- **Data layer**: `src/lib/supabase.ts` exports a single `supabase` client and the
  hardcoded `COMPLEX_ID`. Pages query Supabase directly (no service/repository
  layer, no React Query/SWR) — see the pattern in `src/App.tsx`.
- **Types**: `src/lib/types.ts` mirrors the database schema 1:1 (one interface per
  table, plus expanded variants like `UnitWithDetails`). When the schema changes,
  update this file to match.
- **Database schema**: Supabase/Postgres, defined via SQL migrations in
  `supabase/migrations/`. Never edit an existing migration — add a new timestamped
  file for any schema change. RLS is enabled on every table with permissive
  `anon, authenticated` policies (`USING (true)`), intentional for this
  single-tenant admin panel — don't "fix" this into per-user policies without being asked.
- **Business logic helpers**: `src/lib/format.ts` centralizes currency/date
  formatting (`es-CO` locale, COP currency) and domain calculations — mora
  (late-payment) interest, pronto pago (early-payment) discounts, and
  status/label metadata (`invoiceStatusMeta`, `ticketStatusMeta`,
  `priorityMeta`, etc.) used to drive badge colors and labels across pages.
  Add new status/label mappings here rather than inlining them in components.
- **UI primitives**: `src/components/ui/` (`Button`, `Badge`, `Modal`, `Feedback`,
  `Charts`). Charts are hand-built with Tailwind-styled divs — there is no
  charting library dependency; follow the existing pattern in `Charts.tsx`
  rather than introducing one.
- **Global search**: `src/components/Spotlight.tsx` is a ⌘K command palette that
  searches units/residents and hands a result back to `App.tsx` to navigate to
  `directory` with a pre-selected unit.

## Design System / Tech Stack

Full reference: **[docs/DESIGN_TOKENS.md](docs/DESIGN_TOKENS.md)**. Always check
that file before introducing new colors, fonts, spacing, or icons, and keep it in
sync when tokens change (`tailwind.config.js`, `src/index.css`).

Summary:
- **Framework**: React 18 + TypeScript, built with Vite.
- **Styling**: Tailwind CSS. Prefer existing utility classes in `src/index.css`
  (`.card`, `.btn-primary/secondary/ghost/danger`, `.input`, `.badge`, `.skeleton`)
  over ad hoc styles.
- **Icons**: `lucide-react` exclusively — do not add another icon library.
- **Fonts**: Plus Jakarta Sans (UI text), JetBrains Mono (tabular/numeric data).
- **Color roles**: `brand` (primary/green), `accent` (blue), `ink` (neutrals),
  plus semantic `success` / `warning` / `danger`. Always use the semantic Tailwind
  token (e.g. `bg-danger-600`), never a raw hex value in a component.
- **Backend**: Supabase (Postgres + `@supabase/supabase-js`).

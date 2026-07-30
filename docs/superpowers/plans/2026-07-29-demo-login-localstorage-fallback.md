# Empty Demo Account — localStorage Fallback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the empty demo account (`admin1@livo.com`) create and persist towers, units, providers, and settings entirely in the browser's `localStorage`, without requiring the `20260729180000_livo_demo_empty_complex.sql` migration to ever be applied to the real Supabase project.

**Architecture:** This supersedes part of `docs/superpowers/specs/2026-07-29-demo-login-two-accounts-design.md` for the empty account only, per an explicit decision made after that spec's Tasks 1-10 were already implemented and reviewed (see Context below). The seeded account (`admin@livo.com`) is completely unaffected — it keeps working exactly as it does today, against real Supabase, with zero changes. Only three files (`Structure.tsx`, `Providers.tsx`, `Settings.tsx`) branch on which account is active; every other page in the app is untouched because their Supabase reads already return an empty result set for a `complex_id` that doesn't exist in the database — which is the exact empty-state UI already built into those pages.

**Tech Stack:** Same as the rest of the app — React 18 + TypeScript, no test framework (verification is typecheck + lint + manual browser check).

## Context

The original plan (`docs/superpowers/plans/2026-07-29-demo-login-two-accounts.md`, Tasks 1-10, all complete and reviewed) assumed the empty account's `complex_id` would exist as a real row in Supabase's `complexes` table via a migration. After that work was finished, it was decided that Supabase should not be touched for now — the empty account instead simulates persistence entirely client-side. Task 1 of the original plan (the migration file) stays committed but unused; it is not applied and is not needed for this plan.

**Why only 3 files need to change:** every page's initial data load is a Supabase `SELECT` filtered by `.eq('complex_id', COMPLEX_ID)`. When `COMPLEX_ID` is the empty account's UUID (which has no matching row anywhere), Supabase's RLS-permissive `SELECT` simply returns zero rows — no error — which is exactly the "empty state" UI the app already renders (confirmed: `EmptyState` is already wired into Dashboard, Directory, Finance, Reservations, Tickets, Communications, WhatsAppBot, Structure, Providers). The only operations that fail today are **writes** (insert/upsert) to `towers`, `units`, `providers`, and `settings` — those hit a foreign-key violation because their `complex_id` column references a `complexes.id` row that doesn't exist. Those are the only 4 tables and 3 page files this plan touches.

## Global Constraints

- No test framework exists in this repo. Verification per task is `npm run typecheck` and `npx eslint <file>` (NOT `npm run lint -- <file>`, which doesn't scope — this repo's `lint` script is hardcoded to `eslint .`).
- The seeded account (`admin@livo.com`, complexId `c1000000-0000-0000-0000-000000000001`) must have **zero behavioral changes**. Every new branch added to `Structure.tsx`/`Providers.tsx`/`Settings.tsx` must be gated behind `isLocalComplex(COMPLEX_ID)` being true, with the existing Supabase code path left completely intact in the `else` branch (or as the unconditional fall-through when the check is false).
- Reuse the existing `SettingsType`/`Tower`/`Unit`/`Provider` interfaces from `@/lib/types` verbatim — no new fields, no schema drift from what Supabase would return for the same tables.
- `crypto.randomUUID()` is available in this app's target browsers (standard Web Crypto API, Vite dev server runs on `localhost` which is a secure context) — use it for generating local IDs, matching the shape of a real Postgres `uuid` column closely enough for the UI (nothing in these 3 pages validates UUID format).
- Follow the existing `COMPLEX_ID`-mutable-export pattern already established in this codebase (`src/lib/supabase.ts`) — this plan's `isLocalComplex()` check is the same kind of minimal-footprint branch, not a rearchitecture.

---

### Task 1: `src/lib/localData.ts` — the local data store, plus `EMPTY_DEMO_COMPLEX_ID` export from `auth.ts`

**Files:**
- Create: `src/lib/localData.ts`
- Modify: `src/lib/auth.ts` (currently 15 lines — extract the empty account's UUID into a named export instead of a repeated string literal)

**Interfaces:**
- Consumes: `Tower`, `Unit`, `Provider`, `Settings as SettingsType` from `@/lib/types`.
- Produces: `isLocalComplex(complexId: string): boolean`, `localGetTowers(): Tower[]`, `localCreateTower(name: string, floors: number): Tower`, `localUpdateTower(id: string, name: string, floors: number): void`, `localDeleteTower(id: string): void`, `localGetUnits(towerId: string): Unit[]`, `localUnitCount(towerId: string): number`, `localCreateUnit(towerId: string, internalId: string, floor: number, area: number): Unit`, `localGetProviders(): Provider[]`, `localCreateProvider(p: Omit<Provider, 'id' | 'complex_id' | 'created_at'>): Provider`, `localUpdateProvider(id: string, patch: Partial<Provider>): void`, `localDeleteProvider(id: string): void`, `localGetSettings(): SettingsType`, `localSaveSettings(patch: Partial<SettingsType>): SettingsType`. Also `EMPTY_DEMO_COMPLEX_ID: string` exported from `@/lib/auth`. Tasks 2, 3, 4 import from this file.

- [ ] **Step 1: Extract the UUID constant in `auth.ts`**

Change `src/lib/auth.ts` from:
```ts
export interface DemoAccount {
  email: string;
  password: string;
  complexId: string;
  label: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { email: 'admin@livo.com', password: 'livo1234', complexId: 'c1000000-0000-0000-0000-000000000001', label: 'Los Altos del Bosque' },
  { email: 'admin1@livo.com', password: '1234livo', complexId: 'c2000000-0000-0000-0000-000000000002', label: 'Conjunto nuevo' },
];

export function findAccount(email: string, password: string): DemoAccount | null {
  return DEMO_ACCOUNTS.find((a) => a.email === email && a.password === password) ?? null;
}
```
to:
```ts
export interface DemoAccount {
  email: string;
  password: string;
  complexId: string;
  label: string;
}

export const EMPTY_DEMO_COMPLEX_ID = 'c2000000-0000-0000-0000-000000000002';

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { email: 'admin@livo.com', password: 'livo1234', complexId: 'c1000000-0000-0000-0000-000000000001', label: 'Los Altos del Bosque' },
  { email: 'admin1@livo.com', password: '1234livo', complexId: EMPTY_DEMO_COMPLEX_ID, label: 'Conjunto nuevo' },
];

export function findAccount(email: string, password: string): DemoAccount | null {
  return DEMO_ACCOUNTS.find((a) => a.email === email && a.password === password) ?? null;
}
```

This is a pure refactor — `DEMO_ACCOUNTS`'s runtime values are identical before and after.

- [ ] **Step 2: Write `src/lib/localData.ts`**

```ts
import { EMPTY_DEMO_COMPLEX_ID } from '@/lib/auth';
import type { Tower, Unit, Provider, Settings as SettingsType } from '@/lib/types';

const STORAGE_KEY = 'livo_local_data';

interface LocalStore {
  towers: Tower[];
  units: Unit[];
  providers: Provider[];
  settings: SettingsType | null;
}

const DEFAULT_SETTINGS_FIELDS: Omit<SettingsType, 'id' | 'complex_id'> = {
  mora_rate_annual: 22,
  ordinary_fee: 0,
  due_day: 10,
  pronto_pago_enabled: true,
  pronto_pago_discount: 5,
  pronto_pago_days: 5,
  payment_gateway: 'Wompi',
  nomenclature_pattern: '{tower} {unit}',
};

function emptyStore(): LocalStore {
  return { towers: [], units: [], providers: [], settings: null };
}

function readStore(): LocalStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...emptyStore(), ...JSON.parse(raw) } : emptyStore();
  } catch {
    return emptyStore();
  }
}

function writeStore(store: LocalStore) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function isLocalComplex(complexId: string): boolean {
  return complexId === EMPTY_DEMO_COMPLEX_ID;
}

function newId(): string {
  return crypto.randomUUID();
}

export function localGetTowers(): Tower[] {
  return readStore().towers;
}

export function localCreateTower(name: string, floors: number): Tower {
  const store = readStore();
  const tower: Tower = { id: newId(), complex_id: EMPTY_DEMO_COMPLEX_ID, name, floors };
  store.towers.push(tower);
  writeStore(store);
  return tower;
}

export function localUpdateTower(id: string, name: string, floors: number): void {
  const store = readStore();
  store.towers = store.towers.map((t) => (t.id === id ? { ...t, name, floors } : t));
  writeStore(store);
}

export function localDeleteTower(id: string): void {
  const store = readStore();
  store.towers = store.towers.filter((t) => t.id !== id);
  store.units = store.units.filter((u) => u.tower_id !== id);
  writeStore(store);
}

export function localGetUnits(towerId: string): Unit[] {
  return readStore().units.filter((u) => u.tower_id === towerId);
}

export function localUnitCount(towerId: string): number {
  return localGetUnits(towerId).length;
}

export function localCreateUnit(towerId: string, internalId: string, floor: number, area: number): Unit {
  const store = readStore();
  const unit: Unit = {
    id: newId(),
    tower_id: towerId,
    complex_id: EMPTY_DEMO_COMPLEX_ID,
    internal_id: internalId,
    floor,
    area,
    coefficient: 0.0035,
  };
  store.units.push(unit);
  writeStore(store);
  return unit;
}

export function localGetProviders(): Provider[] {
  return readStore().providers;
}

export function localCreateProvider(p: Omit<Provider, 'id' | 'complex_id' | 'created_at'>): Provider {
  const store = readStore();
  const provider: Provider = {
    ...p,
    id: newId(),
    complex_id: EMPTY_DEMO_COMPLEX_ID,
    created_at: new Date().toISOString(),
  };
  store.providers.push(provider);
  writeStore(store);
  return provider;
}

export function localUpdateProvider(id: string, patch: Partial<Provider>): void {
  const store = readStore();
  store.providers = store.providers.map((p) => (p.id === id ? { ...p, ...patch } : p));
  writeStore(store);
}

export function localDeleteProvider(id: string): void {
  const store = readStore();
  store.providers = store.providers.filter((p) => p.id !== id);
  writeStore(store);
}

export function localGetSettings(): SettingsType {
  const store = readStore();
  if (store.settings) return store.settings;
  const created: SettingsType = {
    id: newId(),
    complex_id: EMPTY_DEMO_COMPLEX_ID,
    ...DEFAULT_SETTINGS_FIELDS,
  };
  store.settings = created;
  writeStore(store);
  return created;
}

export function localSaveSettings(patch: Partial<SettingsType>): SettingsType {
  const current = localGetSettings();
  const updated: SettingsType = { ...current, ...patch };
  const store = readStore();
  store.settings = updated;
  writeStore(store);
  return updated;
}
```

Note `localGetSettings()` always returns a fully-populated `SettingsType` — it lazily creates and persists the default row on first call, so callers never have to handle a `null` settings case for the local account (this mirrors, but centralizes in one place, the same default-values approach `Settings.tsx`'s Supabase branch already uses for a brand-new row).

- [ ] **Step 3: Verify**

Run: `npm run typecheck && npx eslint src/lib/localData.ts src/lib/auth.ts`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/localData.ts src/lib/auth.ts
git commit -m "Add localStorage-backed data store for the empty demo account"
```

---

### Task 2: `src/pages/Structure.tsx` — branch on `isLocalComplex`

**Files:**
- Modify: `src/pages/Structure.tsx:1-12` (imports), `:26-46` (`load`), `:50-59` (`loadUnits`), `:61-69` (`saveTower`), `:71-83` (`saveUnit`), `:85-90` (`deleteTower`), `:92-99` (`savePattern`)

**Interfaces:**
- Consumes: `isLocalComplex`, `localGetTowers`, `localUnitCount`, `localGetSettings`, `localGetUnits`, `localCreateTower`, `localUpdateTower`, `localDeleteTower`, `localCreateUnit`, `localSaveSettings` from `@/lib/localData` (Task 1).
- Produces: nothing new consumed elsewhere — self-contained page change.

- [ ] **Step 1: Add the import**

```tsx
import { isLocalComplex, localGetTowers, localUnitCount, localGetSettings, localGetUnits, localCreateTower, localUpdateTower, localDeleteTower, localCreateUnit, localSaveSettings } from '@/lib/localData';
```

- [ ] **Step 2: Branch `load`**

Change:
```tsx
  const load = useCallback(async () => {
    setLoading(true);
    const [tRes, sRes] = await Promise.all([
      supabase.from('towers').select('*').eq('complex_id', COMPLEX_ID).order('name'),
      supabase.from('settings').select('*').eq('complex_id', COMPLEX_ID).maybeSingle(),
    ]);
    const towerList = tRes.data || [];
    // Get unit counts per tower
    const counts = await Promise.all(
      towerList.map(async (t) => {
        const { count } = await supabase
          .from('units')
          .select('id', { count: 'exact', head: true })
          .eq('tower_id', t.id);
        return { ...t, unit_count: count || 0 };
      })
    );
    setTowers(counts);
    setSettings(sRes.data as unknown as SettingsType | null);
    setLoading(false);
  }, []);
```
to:
```tsx
  const load = useCallback(async () => {
    setLoading(true);
    if (isLocalComplex(COMPLEX_ID)) {
      const towerList = localGetTowers();
      setTowers(towerList.map((t) => ({ ...t, unit_count: localUnitCount(t.id) })));
      setSettings(localGetSettings());
      setLoading(false);
      return;
    }
    const [tRes, sRes] = await Promise.all([
      supabase.from('towers').select('*').eq('complex_id', COMPLEX_ID).order('name'),
      supabase.from('settings').select('*').eq('complex_id', COMPLEX_ID).maybeSingle(),
    ]);
    const towerList = tRes.data || [];
    // Get unit counts per tower
    const counts = await Promise.all(
      towerList.map(async (t) => {
        const { count } = await supabase
          .from('units')
          .select('id', { count: 'exact', head: true })
          .eq('tower_id', t.id);
        return { ...t, unit_count: count || 0 };
      })
    );
    setTowers(counts);
    setSettings(sRes.data as unknown as SettingsType | null);
    setLoading(false);
  }, []);
```

- [ ] **Step 3: Branch `loadUnits`**

Change:
```tsx
  async function loadUnits(towerId: string) {
    setUnitsLoading(true);
    const { data } = await supabase
      .from('units')
      .select('*')
      .eq('tower_id', towerId)
      .order('internal_id');
    setTowerUnits(data || []);
    setUnitsLoading(false);
  }
```
to:
```tsx
  async function loadUnits(towerId: string) {
    setUnitsLoading(true);
    if (isLocalComplex(COMPLEX_ID)) {
      setTowerUnits(localGetUnits(towerId));
      setUnitsLoading(false);
      return;
    }
    const { data } = await supabase
      .from('units')
      .select('*')
      .eq('tower_id', towerId)
      .order('internal_id');
    setTowerUnits(data || []);
    setUnitsLoading(false);
  }
```

- [ ] **Step 4: Branch `saveTower`**

Change:
```tsx
  async function saveTower(name: string, floors: number, editingId?: string) {
    if (editingId) {
      await supabase.from('towers').update({ name, floors }).eq('id', editingId);
    } else {
      await supabase.from('towers').insert({ complex_id: COMPLEX_ID, name, floors });
    }
    setTowerModal({ open: false });
    load();
  }
```
to:
```tsx
  async function saveTower(name: string, floors: number, editingId?: string) {
    if (isLocalComplex(COMPLEX_ID)) {
      if (editingId) localUpdateTower(editingId, name, floors);
      else localCreateTower(name, floors);
      setTowerModal({ open: false });
      load();
      return;
    }
    if (editingId) {
      await supabase.from('towers').update({ name, floors }).eq('id', editingId);
    } else {
      await supabase.from('towers').insert({ complex_id: COMPLEX_ID, name, floors });
    }
    setTowerModal({ open: false });
    load();
  }
```

- [ ] **Step 5: Branch `saveUnit`**

Change:
```tsx
  async function saveUnit(towerId: string, internalId: string, floor: number, area: number) {
    await supabase.from('units').insert({
      tower_id: towerId,
      complex_id: COMPLEX_ID,
      internal_id: internalId,
      floor,
      area,
      coefficient: 0.0035,
    });
    setUnitModal({ open: false });
    loadUnits(towerId);
    load();
  }
```
to:
```tsx
  async function saveUnit(towerId: string, internalId: string, floor: number, area: number) {
    if (isLocalComplex(COMPLEX_ID)) {
      localCreateUnit(towerId, internalId, floor, area);
      setUnitModal({ open: false });
      loadUnits(towerId);
      load();
      return;
    }
    await supabase.from('units').insert({
      tower_id: towerId,
      complex_id: COMPLEX_ID,
      internal_id: internalId,
      floor,
      area,
      coefficient: 0.0035,
    });
    setUnitModal({ open: false });
    loadUnits(towerId);
    load();
  }
```

- [ ] **Step 6: Branch `deleteTower`**

Change:
```tsx
  async function deleteTower(towerId: string) {
    await supabase.from('towers').delete().eq('id', towerId);
    setDeleteConfirm(null);
    setExpandedTower(null);
    load();
  }
```
to:
```tsx
  async function deleteTower(towerId: string) {
    if (isLocalComplex(COMPLEX_ID)) {
      localDeleteTower(towerId);
      setDeleteConfirm(null);
      setExpandedTower(null);
      load();
      return;
    }
    await supabase.from('towers').delete().eq('id', towerId);
    setDeleteConfirm(null);
    setExpandedTower(null);
    load();
  }
```

- [ ] **Step 7: Branch `savePattern`**

Change:
```tsx
  async function savePattern(pattern: string) {
    const { data } = await supabase.from('settings').upsert(
      { complex_id: COMPLEX_ID, nomenclature_pattern: pattern },
      { onConflict: 'complex_id' }
    ).select().maybeSingle();
    if (data) setSettings(data as unknown as SettingsType);
    setPatternModal(false);
  }
```
to:
```tsx
  async function savePattern(pattern: string) {
    if (isLocalComplex(COMPLEX_ID)) {
      setSettings(localSaveSettings({ nomenclature_pattern: pattern }));
      setPatternModal(false);
      return;
    }
    const { data } = await supabase.from('settings').upsert(
      { complex_id: COMPLEX_ID, nomenclature_pattern: pattern },
      { onConflict: 'complex_id' }
    ).select().maybeSingle();
    if (data) setSettings(data as unknown as SettingsType);
    setPatternModal(false);
  }
```

- [ ] **Step 8: Verify**

Run: `npm run typecheck && npx eslint src/pages/Structure.tsx`
Expected: no errors.

- [ ] **Step 9: Commit**

```bash
git add src/pages/Structure.tsx
git commit -m "Route Structure page through localStorage for the empty demo account"
```

---

### Task 3: `src/pages/Providers.tsx` — branch on `isLocalComplex`

**Files:**
- Modify: `src/pages/Providers.tsx:1-12` (imports), `:44-54` (`load`), `:58-68` (`saveProvider`), `:70-74` (`deleteProvider`)

**Interfaces:**
- Consumes: `isLocalComplex`, `localGetProviders`, `localCreateProvider`, `localUpdateProvider`, `localDeleteProvider` from `@/lib/localData` (Task 1).
- Produces: nothing new consumed elsewhere.

- [ ] **Step 1: Add the import**

```tsx
import { isLocalComplex, localGetProviders, localCreateProvider, localUpdateProvider, localDeleteProvider } from '@/lib/localData';
```

- [ ] **Step 2: Branch `load`**

Change:
```tsx
  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('providers')
      .select('*')
      .eq('complex_id', COMPLEX_ID)
      .order('category')
      .order('name');
    setProviders(data || []);
    setLoading(false);
  }, []);
```
to:
```tsx
  const load = useCallback(async () => {
    setLoading(true);
    if (isLocalComplex(COMPLEX_ID)) {
      setProviders(localGetProviders());
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from('providers')
      .select('*')
      .eq('complex_id', COMPLEX_ID)
      .order('category')
      .order('name');
    setProviders(data || []);
    setLoading(false);
  }, []);
```

- [ ] **Step 3: Branch `saveProvider`**

Change:
```tsx
  async function saveProvider(p: Omit<Provider, 'id' | 'complex_id' | 'created_at'>, editingId?: string) {
    if (editingId) {
      await supabase.from('providers').update({
        name: p.name, category: p.category, phone: p.phone, notes: p.notes, active: p.active,
      }).eq('id', editingId);
    } else {
      await supabase.from('providers').insert({ ...p, complex_id: COMPLEX_ID });
    }
    setEditModal({ open: false });
    load();
  }
```
to:
```tsx
  async function saveProvider(p: Omit<Provider, 'id' | 'complex_id' | 'created_at'>, editingId?: string) {
    if (isLocalComplex(COMPLEX_ID)) {
      if (editingId) localUpdateProvider(editingId, p);
      else localCreateProvider(p);
      setEditModal({ open: false });
      load();
      return;
    }
    if (editingId) {
      await supabase.from('providers').update({
        name: p.name, category: p.category, phone: p.phone, notes: p.notes, active: p.active,
      }).eq('id', editingId);
    } else {
      await supabase.from('providers').insert({ ...p, complex_id: COMPLEX_ID });
    }
    setEditModal({ open: false });
    load();
  }
```

- [ ] **Step 4: Branch `deleteProvider`**

Change:
```tsx
  async function deleteProvider(id: string) {
    await supabase.from('providers').delete().eq('id', id);
    setDeleteConfirm(null);
    load();
  }
```
to:
```tsx
  async function deleteProvider(id: string) {
    if (isLocalComplex(COMPLEX_ID)) {
      localDeleteProvider(id);
      setDeleteConfirm(null);
      load();
      return;
    }
    await supabase.from('providers').delete().eq('id', id);
    setDeleteConfirm(null);
    load();
  }
```

- [ ] **Step 5: Verify**

Run: `npm run typecheck && npx eslint src/pages/Providers.tsx`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/pages/Providers.tsx
git commit -m "Route Providers page through localStorage for the empty demo account"
```

---

### Task 4: `src/pages/Settings.tsx` — branch on `isLocalComplex`

**Files:**
- Modify: `src/pages/Settings.tsx:1-7` (imports), `:16-36` (`load`), `:40-57` (`save`)

**Interfaces:**
- Consumes: `isLocalComplex`, `localGetSettings`, `localSaveSettings` from `@/lib/localData` (Task 1).
- Produces: nothing new consumed elsewhere.

- [ ] **Step 1: Add the import**

```tsx
import { isLocalComplex, localGetSettings, localSaveSettings } from '@/lib/localData';
```

- [ ] **Step 2: Branch `load`**

Change:
```tsx
  const load = useCallback(async () => {
    setLoading(true);
    const [sRes, cRes] = await Promise.all([
      supabase.from('settings').select('*').eq('complex_id', COMPLEX_ID).maybeSingle(),
      supabase.from('complexes').select('*').eq('id', COMPLEX_ID).maybeSingle(),
    ]);
    setSettings((sRes.data as unknown as SettingsType | null) ?? {
      id: '',
      complex_id: COMPLEX_ID,
      mora_rate_annual: 22,
      ordinary_fee: 0,
      due_day: 10,
      pronto_pago_enabled: true,
      pronto_pago_discount: 5,
      pronto_pago_days: 5,
      payment_gateway: 'Wompi',
      nomenclature_pattern: '{tower} {unit}',
    });
    setComplex(cRes.data as unknown as Complex | null);
    setLoading(false);
  }, []);
```
to:
```tsx
  const load = useCallback(async () => {
    setLoading(true);
    if (isLocalComplex(COMPLEX_ID)) {
      setSettings(localGetSettings());
      setComplex(null);
      setLoading(false);
      return;
    }
    const [sRes, cRes] = await Promise.all([
      supabase.from('settings').select('*').eq('complex_id', COMPLEX_ID).maybeSingle(),
      supabase.from('complexes').select('*').eq('id', COMPLEX_ID).maybeSingle(),
    ]);
    setSettings((sRes.data as unknown as SettingsType | null) ?? {
      id: '',
      complex_id: COMPLEX_ID,
      mora_rate_annual: 22,
      ordinary_fee: 0,
      due_day: 10,
      pronto_pago_enabled: true,
      pronto_pago_discount: 5,
      pronto_pago_days: 5,
      payment_gateway: 'Wompi',
      nomenclature_pattern: '{tower} {unit}',
    });
    setComplex(cRes.data as unknown as Complex | null);
    setLoading(false);
  }, []);
```

`setComplex(null)` for the local account means the "Datos del conjunto" card simply doesn't render (it's already guarded by `{complex && (...)}` at line 69) — there is no local complex profile to show, which is correct: this demo account has no `complexes` row anywhere.

- [ ] **Step 3: Branch `save`**

Change:
```tsx
  async function save() {
    if (!settings) return;
    setSaving(true);
    const { data } = await supabase.from('settings').upsert({
      complex_id: COMPLEX_ID,
      mora_rate_annual: settings.mora_rate_annual,
      ordinary_fee: settings.ordinary_fee,
      due_day: settings.due_day,
      pronto_pago_enabled: settings.pronto_pago_enabled,
      pronto_pago_discount: settings.pronto_pago_discount,
      pronto_pago_days: settings.pronto_pago_days,
      payment_gateway: settings.payment_gateway,
    }, { onConflict: 'complex_id' }).select().maybeSingle();
    if (data) setSettings(data as unknown as SettingsType);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }
```
to:
```tsx
  async function save() {
    if (!settings) return;
    setSaving(true);
    if (isLocalComplex(COMPLEX_ID)) {
      setSettings(localSaveSettings({
        mora_rate_annual: settings.mora_rate_annual,
        ordinary_fee: settings.ordinary_fee,
        due_day: settings.due_day,
        pronto_pago_enabled: settings.pronto_pago_enabled,
        pronto_pago_discount: settings.pronto_pago_discount,
        pronto_pago_days: settings.pronto_pago_days,
        payment_gateway: settings.payment_gateway,
      }));
      setSaving(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      return;
    }
    const { data } = await supabase.from('settings').upsert({
      complex_id: COMPLEX_ID,
      mora_rate_annual: settings.mora_rate_annual,
      ordinary_fee: settings.ordinary_fee,
      due_day: settings.due_day,
      pronto_pago_enabled: settings.pronto_pago_enabled,
      pronto_pago_discount: settings.pronto_pago_discount,
      pronto_pago_days: settings.pronto_pago_days,
      payment_gateway: settings.payment_gateway,
    }, { onConflict: 'complex_id' }).select().maybeSingle();
    if (data) setSettings(data as unknown as SettingsType);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }
```

- [ ] **Step 4: Verify**

Run: `npm run typecheck && npx eslint src/pages/Settings.tsx`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/pages/Settings.tsx
git commit -m "Route Settings page through localStorage for the empty demo account"
```

---

### Task 5: End-to-end manual verification

**Files:** none (verification only).

**Interfaces:** none.

- [ ] **Step 1: Start the dev server**

Run: `npm run dev`
Expected: starts cleanly, no errors.

- [ ] **Step 2: Verify the seeded account is unaffected**

Log in as `admin@livo.com` / `livo1234`. Confirm Structure, Providers, and Settings all show the same real data they showed before this plan (nothing regressed for this account — this is the most important check, since it's the account that must never change).

- [ ] **Step 3: Verify the empty account's local persistence**

Log out, log in as `admin1@livo.com` / `1234livo`.
- In Structure: create a tower and a unit inside it. Refresh the page — confirm both are still there (no Supabase migration applied, so this proves the localStorage path works).
- In Providers: add a provider. Refresh — confirm it persisted.
- In Settings: change the monthly fee and save. Refresh — confirm it persisted. Click "Nomenclatura" in Structure, pick a preset, click Aplicar — refresh — confirm it persisted.
- Open browser devtools → Application → Local Storage → confirm a `livo_local_data` key exists with the created towers/units/providers/settings inside it.

- [ ] **Step 4: Verify no cross-account bleed**

While still on `admin1@livo.com`, confirm none of `admin@livo.com`'s real towers/units/providers appear anywhere. Log back into `admin@livo.com` and confirm none of the locally-created demo data appears there either (they're stored in entirely separate places — real Supabase vs. `localStorage`).

- [ ] **Step 5: Final check**

Run: `npm run typecheck && npm run lint`
Expected: typecheck clean; lint shows only the same pre-existing unrelated errors documented in the original plan's history, nothing new.

No commit for this task — it's a verification pass, not a code change.

---

### Task 6: Fix additional cross-complex leaks found during Task 5's manual verification

**Discovery context:** while manually verifying the empty account in a real browser (Task 5, Step 2), the Dashboard showed "123 Residentes" and the seeded account's actual birthday-party reservations — data that should not exist for a brand-new complex. This is the same class of bug fixed for `Reservations.tsx`/`WhatsAppBot.tsx` in the original plan's Tasks 9-10, but in three call sites that plan never audited: `Dashboard.tsx` has its own separate, unfiltered `reservations` and `residents` queries; `App.tsx`'s pending-reservations badge count has the same gap; and `Spotlight.tsx` (the ⌘K global search) queries `units` and `residents` with no complex filter at all — the most serious of the three, since it's a discoverable, actively-advertised feature that would let the empty account browse into the seeded account's real unit/resident data by typing a search term, not just see a wrong number on a stat tile.

`residents` has no `complex_id` column (confirmed in `supabase/migrations/20260727205607_livo_schema_v1.sql:112-122` — only `unit_id NOT NULL REFERENCES units(id)`), so it must be scoped via a join through `units`, same technique Task 10 used for `whatsapp_logs`. `units` has a direct `complex_id` column. `reservations` is scoped via its `common_area_id` FK to `common_areas`, which does have `complex_id` — same technique Task 9 used, but here applied via an inline `!inner` join filter (simpler than Task 9's two-step fetch, appropriate here since neither call site needs the list of common areas for anything else).

**Files:**
- Modify: `src/pages/Dashboard.tsx:25-42` (the data-loading `useEffect`)
- Modify: `src/App.tsx:36-39` (the badge-count `Promise.all`)
- Modify: `src/components/Spotlight.tsx:3` (import), and the search `Promise.all` block (find it by searching the file for `.from('units')` and `.from('residents')` inside the debounced search `useEffect` — it's the only such block in the file)

**Interfaces:** none new — this task only tightens existing query filters, no new exports.

- [ ] **Step 1: Fix `src/pages/Dashboard.tsx`**

Change:
```tsx
      const [invRes, ticketRes, resRes, unitRes, residentRes] = await Promise.all([
        supabase.from('invoices').select('*').eq('complex_id', COMPLEX_ID),
        supabase.from('tickets').select('*').eq('complex_id', COMPLEX_ID).order('created_at', { ascending: false }).limit(5),
        supabase.from('reservations').select('*, common_area:common_areas(*), unit:units(*)').order('start_time', { ascending: true }).limit(5),
        supabase.from('units').select('id', { count: 'exact', head: true }).eq('complex_id', COMPLEX_ID),
        supabase.from('residents').select('id', { count: 'exact', head: true }),
      ]);
```
to:
```tsx
      const [invRes, ticketRes, resRes, unitRes, residentRes] = await Promise.all([
        supabase.from('invoices').select('*').eq('complex_id', COMPLEX_ID),
        supabase.from('tickets').select('*').eq('complex_id', COMPLEX_ID).order('created_at', { ascending: false }).limit(5),
        supabase.from('reservations').select('*, common_area:common_areas!inner(*), unit:units(*)').eq('common_area.complex_id', COMPLEX_ID).order('start_time', { ascending: true }).limit(5),
        supabase.from('units').select('id', { count: 'exact', head: true }).eq('complex_id', COMPLEX_ID),
        supabase.from('residents').select('id, unit:units!inner(complex_id)', { count: 'exact', head: true }).eq('unit.complex_id', COMPLEX_ID),
      ]);
```

Nothing else in this file changes — `setInvoices`/`setTickets`/`setReservations`/`setUnitCount`/`setResidentCount` and everything below stay exactly as they are.

- [ ] **Step 2: Fix `src/App.tsx`**

Change:
```tsx
      const [newTickets, pendingRes] = await Promise.all([
        supabase.from('tickets').select('id', { count: 'exact', head: true }).eq('complex_id', session.complexId).eq('status', 'new'),
        supabase.from('reservations').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      ]);
```
to:
```tsx
      const [newTickets, pendingRes] = await Promise.all([
        supabase.from('tickets').select('id', { count: 'exact', head: true }).eq('complex_id', session.complexId).eq('status', 'new'),
        supabase.from('reservations').select('id, common_area:common_areas!inner(complex_id)', { count: 'exact', head: true }).eq('status', 'pending').eq('common_area.complex_id', session.complexId),
      ]);
```

Note this file already has `if (!session) return;` guarding this effect (from the original plan's Task 5) — leave that untouched, this change is only inside the `Promise.all`.

- [ ] **Step 3: Fix `src/components/Spotlight.tsx`**

Change the import:
```tsx
import { supabase } from '@/lib/supabase';
```
to:
```tsx
import { supabase, COMPLEX_ID } from '@/lib/supabase';
```

Change the search query block:
```tsx
      const [units, residents] = await Promise.all([
        supabase
          .from('units')
          .select('id, internal_id, floor, tower:towers(name)')
          .ilike('internal_id', `%${q}%`)
          .limit(10),
        supabase
          .from('residents')
          .select('id, full_name, document_id, phone, role, unit:units(id, internal_id, tower:towers(name))')
          .or(`full_name.ilike.%${q}%,document_id.ilike.%${q}%`)
          .limit(10),
      ]);
```
to:
```tsx
      const [units, residents] = await Promise.all([
        supabase
          .from('units')
          .select('id, internal_id, floor, tower:towers(name)')
          .eq('complex_id', COMPLEX_ID)
          .ilike('internal_id', `%${q}%`)
          .limit(10),
        supabase
          .from('residents')
          .select('id, full_name, document_id, phone, role, unit:units!inner(id, internal_id, tower:towers(name), complex_id)')
          .eq('unit.complex_id', COMPLEX_ID)
          .or(`full_name.ilike.%${q}%,document_id.ilike.%${q}%`)
          .limit(10),
      ]);
```

The rest of the function (the `.map()` calls building `unitResults`/`residentResults`) stays unchanged — adding `complex_id` to the `unit:units!inner(...)` embed doesn't break the existing `r.unit?.id`/`r.unit?.internal_id` accesses, it just adds one more field to an object that code doesn't read.

- [ ] **Step 4: Verify**

Run: `npm run typecheck && npx eslint src/pages/Dashboard.tsx src/App.tsx src/components/Spotlight.tsx`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/pages/Dashboard.tsx src/App.tsx src/components/Spotlight.tsx
git commit -m "Fix cross-complex data leaks in Dashboard, badge counts, and global search"
```

- [ ] **Step 6: Re-verify manually**

Repeat Task 5, Step 2 in the browser (log in as `admin1@livo.com`): confirm the Dashboard now shows 0 residents and no reservations, and that pressing ⌘K and searching for anything returns no results. Then log back into `admin@livo.com` and confirm the Dashboard/⌘K search still show its real data unchanged.

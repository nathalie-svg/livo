# Login Demo con Dos Cuentas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gate the app behind a lightweight demo login with two hardcoded accounts — one showing the existing seeded complex, one showing a brand-new empty complex — so both experiences can be viewed and configured (with real Supabase persistence) without building real authentication.

**Architecture:** `COMPLEX_ID` becomes a mutable, reassignable export from `src/lib/supabase.ts` instead of a constant. A new `Login` component gates `App.tsx` until a session exists in `sessionStorage`; on successful login it reassigns `COMPLEX_ID` once, and every existing page keeps working unmodified because they all read it as a live ES-module binding at call time. Two pages (`Reservations`, `WhatsAppBot`) get a real bug fix along the way — they don't filter by complex at all today.

**Tech Stack:** React 18 + TypeScript, Supabase JS client, Tailwind (existing `.card`/`.input`/`.label`/`.btn-*` utility classes), lucide-react icons.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-29-demo-login-two-accounts-design.md` (read before starting — this plan implements it verbatim, including the 5-point pre-implementation verification already done there).
- **No test framework exists in this repo** (confirmed in `CLAUDE.md`: "no test files and no test script"). Do not add one — that would be scope creep beyond this feature. Verification for every task is: `npm run typecheck`, `npm run lint -- <changed files>`, and a manual check (dev server + browser) described in each task.
- Import everything via the `@/` path alias (e.g. `@/lib/supabase`), never deep relative paths — existing project convention.
- Reuse existing UI primitives (`Button`, `.card`, `.input`, `.label` from `src/index.css`) — do not introduce new styling patterns or another icon library. Icons: `lucide-react` only.
- Do not touch RLS policies (`USING (true)` is intentional per `CLAUDE.md`) and do not build real Supabase Auth — this is explicitly a demo mechanism, not the product's real auth.
- The new migration must be pasted manually into the Supabase SQL Editor by the user — there is no linked Supabase CLI in this environment (confirmed earlier in the project). Task 1 ends with a hard stop for this.
- Demo credentials (`admin@livo.com`/`livo1234`, `admin1@livo.com`/`1234livo`) are intentionally plaintext in the frontend bundle — this is acceptable and documented in the spec's "Riesgos" section, not a bug to fix.

---

### Task 1: Migration — `settings` unique constraint + empty demo complex

**Files:**
- Create: `supabase/migrations/20260729180000_livo_demo_empty_complex.sql`

**Interfaces:**
- Produces: a `complexes` row with `id = 'c2000000-0000-0000-0000-000000000002'` that Task 3's `DEMO_ACCOUNTS` and Task 8/9's data-isolation fixes rely on existing. A `UNIQUE (complex_id)` constraint on `settings` that Task 7/8's `.upsert(..., { onConflict: 'complex_id' })` calls require to work at all (Postgres rejects `ON CONFLICT` targets without a matching unique constraint/index).

- [ ] **Step 1: Write the migration file**

```sql
-- # Livo - Demo login support: settings uniqueness + empty demo complex
--
-- ## Overview
-- 1. Adds a UNIQUE constraint on settings.complex_id — the table was always
--    meant to be 1:1 with a complex (see comment in the base migration) but
--    never had this enforced. Required so `.upsert(..., { onConflict:
--    'complex_id' })` can be used safely (a double-click on "Guardar" must
--    not create two settings rows for the same complex).
-- 2. Seeds a second, deliberately empty `complexes` row used by the demo
--    login's "empty account" — no towers/units/residents/settings/etc. are
--    inserted for it; that emptiness is the point.
--
-- ## Security
-- No RLS changes. Existing permissive policies already cover the new row.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'settings_complex_id_key'
  ) THEN
    ALTER TABLE settings ADD CONSTRAINT settings_complex_id_key UNIQUE (complex_id);
  END IF;
END $$;

INSERT INTO complexes (id, name, city)
VALUES ('c2000000-0000-0000-0000-000000000002', 'Conjunto nuevo (demo)', 'Bogotá')
ON CONFLICT (id) DO NOTHING;
```

- [ ] **Step 2: Manual step — hand off to the user (cannot be automated)**

Tell the user: "Pega el contenido de `supabase/migrations/20260729180000_livo_demo_empty_complex.sql` en el SQL Editor de tu proyecto de Supabase (supabase.com/dashboard → tu proyecto → SQL Editor → New query) y dale Run." Do not proceed to Task 9 (end-to-end verification) until they confirm it ran without errors.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260729180000_livo_demo_empty_complex.sql
git commit -m "Add settings unique constraint and seed empty demo complex"
```

---

### Task 2: `src/lib/supabase.ts` — dynamic `COMPLEX_ID`

**Files:**
- Modify: `src/lib/supabase.ts` (full file, currently 14 lines)

**Interfaces:**
- Produces: `export let COMPLEX_ID: string` (unchanged default value, now reassignable) and `export function setComplexId(id: string): void`. Every existing page already imports `COMPLEX_ID` as a named import and reads it inline inside functions (verified in the spec's pre-implementation check) — no other file needs to change for this to take effect.

- [ ] **Step 1: Replace the file**

```ts
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase env vars. Check .env file.');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false },
});

export let COMPLEX_ID = 'c1000000-0000-0000-0000-000000000001';

export function setComplexId(id: string) {
  COMPLEX_ID = id;
}
```

- [ ] **Step 2: Verify**

Run: `npm run typecheck`
Expected: no errors (this file has no consumers of a new type yet — `setComplexId` isn't imported anywhere until Task 4).

- [ ] **Step 3: Commit**

```bash
git add src/lib/supabase.ts
git commit -m "Make COMPLEX_ID a reassignable export for demo login"
```

---

### Task 3: `src/lib/auth.ts` — demo accounts

**Files:**
- Create: `src/lib/auth.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `export interface DemoAccount { email: string; password: string; complexId: string; label: string }`, `export const DEMO_ACCOUNTS: DemoAccount[]`, `export function findAccount(email: string, password: string): DemoAccount | null`. Task 4 (`Login.tsx`) and Task 5 (`App.tsx`) both import from here.

- [ ] **Step 1: Write the file**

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

- [ ] **Step 2: Verify**

Run: `npm run typecheck && npm run lint -- src/lib/auth.ts`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/lib/auth.ts
git commit -m "Add hardcoded demo accounts for login"
```

---

### Task 4: `src/components/Login.tsx` — login screen

**Files:**
- Create: `src/components/Login.tsx`

**Interfaces:**
- Consumes: `findAccount` and `type DemoAccount` from `@/lib/auth` (Task 3). `Button` from `@/components/ui/Button`.
- Produces: `export function Login({ onLogin }: { onLogin: (account: DemoAccount) => void }): JSX.Element`. Task 5 (`App.tsx`) renders this when there's no session.

- [ ] **Step 1: Write the file**

```tsx
import { useState, type FormEvent } from 'react';
import { Building2, LogIn, AlertCircle } from 'lucide-react';
import { findAccount, type DemoAccount } from '@/lib/auth';
import { Button } from '@/components/ui/Button';

interface LoginProps {
  onLogin: (account: DemoAccount) => void;
}

export function Login({ onLogin }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const account = findAccount(email.trim(), password);
    if (!account) {
      setError('Correo o contraseña incorrectos.');
      return;
    }
    setError('');
    onLogin(account);
  }

  return (
    <div className="min-h-screen bg-ink-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-soft mb-3">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-xl font-extrabold text-ink-900 tracking-tight">Livo</h1>
          <p className="text-xs text-ink-400 font-medium">Panel administrativo</p>
        </div>

        <form onSubmit={handleSubmit} className="card p-6 space-y-4">
          <div>
            <label className="label">Correo</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@livo.com"
              className="input"
              autoFocus
            />
          </div>
          <div>
            <label className="label">Contraseña</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-danger-50 border border-danger-200">
              <AlertCircle className="w-4 h-4 text-danger-600 shrink-0" />
              <p className="text-xs text-danger-700">{error}</p>
            </div>
          )}

          <Button type="submit" className="w-full">
            <LogIn className="w-4 h-4" /> Iniciar sesión
          </Button>
        </form>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify**

Run: `npm run typecheck && npm run lint -- src/components/Login.tsx`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/Login.tsx
git commit -m "Add Login screen for demo accounts"
```

---

### Task 5: `src/App.tsx` — session gate + logout

**Files:**
- Modify: `src/App.tsx` (full file, currently 68 lines)

**Interfaces:**
- Consumes: `setComplexId` from `@/lib/supabase` (Task 2); `DEMO_ACCOUNTS`, `type DemoAccount` from `@/lib/auth` (Task 3); `Login` from `@/components/Login` (Task 4); `onLogout: () => void` prop that Task 6 adds to `Layout`.
- Produces: nothing new consumed elsewhere — this is the top-level wiring.

- [ ] **Step 1: Replace the file**

```tsx
import { useState, useEffect } from 'react';
import { Layout, type Page } from '@/components/Layout';
import { type SpotlightResult } from '@/components/Spotlight';
import { Login } from '@/components/Login';
import { Dashboard } from '@/pages/Dashboard';
import { Directory } from '@/pages/Directory';
import { Finance } from '@/pages/Finance';
import { Reservations } from '@/pages/Reservations';
import { Tickets } from '@/pages/Tickets';
import { Communications } from '@/pages/Communications';
import { WhatsAppBot } from '@/pages/WhatsAppBot';
import { Settings } from '@/pages/Settings';
import { Structure } from '@/pages/Structure';
import { Providers } from '@/pages/Providers';
import { supabase, setComplexId } from '@/lib/supabase';
import { DEMO_ACCOUNTS, type DemoAccount } from '@/lib/auth';

const SESSION_KEY = 'livo_session';

function restoreSession(): DemoAccount | null {
  const email = sessionStorage.getItem(SESSION_KEY);
  const account = email ? DEMO_ACCOUNTS.find((a) => a.email === email) : undefined;
  if (account) setComplexId(account.complexId);
  return account ?? null;
}

function App() {
  const [session, setSession] = useState<DemoAccount | null>(restoreSession);
  const [page, setPage] = useState<Page>('dashboard');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [badgeCounts, setBadgeCounts] = useState<Partial<Record<Page, number>>>({});

  useEffect(() => {
    if (!session) return;
    (async () => {
      const [newTickets, pendingRes] = await Promise.all([
        supabase.from('tickets').select('id', { count: 'exact', head: true }).eq('complex_id', session.complexId).eq('status', 'new'),
        supabase.from('reservations').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      ]);
      setBadgeCounts({
        tickets: newTickets.count || 0,
        reservations: pendingRes.count || 0,
      });
    })();
  }, [page, session]);

  function handleLogin(account: DemoAccount) {
    setComplexId(account.complexId);
    sessionStorage.setItem(SESSION_KEY, account.email);
    setSession(account);
  }

  function handleLogout() {
    sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
    setPage('dashboard');
    setSelectedUnitId(null);
  }

  function handleSpotlightSelect(result: SpotlightResult) {
    if (result.type === 'unit' || result.type === 'resident') {
      setSelectedUnitId(result.id);
      setPage('directory');
    }
  }

  function handleNavigate(p: string) {
    setPage(p as Page);
    if (p !== 'directory') setSelectedUnitId(null);
  }

  if (!session) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <Layout
      current={page}
      onNavigate={handleNavigate}
      badgeCounts={badgeCounts}
      onSpotlightSelect={handleSpotlightSelect}
      onLogout={handleLogout}
    >
      {page === 'dashboard' && <Dashboard onNavigate={handleNavigate} />}
      {page === 'directory' && <Directory selectedUnitId={selectedUnitId} onClearSelection={() => setSelectedUnitId(null)} />}
      {page === 'finance' && <Finance />}
      {page === 'reservations' && <Reservations />}
      {page === 'tickets' && <Tickets />}
      {page === 'communications' && <Communications />}
      {page === 'whatsapp' && <WhatsAppBot />}
      {page === 'providers' && <Providers />}
      {page === 'structure' && <Structure />}
      {page === 'settings' && <Settings />}
    </Layout>
  );
}

export default App;
```

Note: `handleNavigate`'s `p: string` parameter (cast to `Page`) is unchanged from the original file — not introduced by this task, left as-is to minimize diff.

- [ ] **Step 2: Verify**

Run: `npm run typecheck`
Expected: **will fail** at this point with `Property 'onLogout' is missing` on the `<Layout>` element, because Task 6 hasn't added the prop yet. This is expected — do not treat it as a regression. Proceed to Task 6 before re-running.

- [ ] **Step 3: Commit** (after Task 6 makes typecheck pass — see Task 6 Step 3)

```bash
git add src/App.tsx
git commit -m "Gate App behind demo login with sessionStorage-backed session"
```

---

### Task 6: `src/components/Layout.tsx` — logout button

**Files:**
- Modify: `src/components/Layout.tsx:1-6` (imports), `:34-40` (`LayoutProps`), `:42` (function signature), `:105-117` (user card block)

**Interfaces:**
- Consumes: nothing new.
- Produces: `LayoutProps.onLogout: () => void` (required prop) — satisfies the `<Layout onLogout={handleLogout}>` usage from Task 5.

- [ ] **Step 1: Add the `LogOut` icon import**

In the `lucide-react` import block (lines 2-6), add `LogOut`:

```tsx
import {
  LayoutDashboard, Building2, Wallet, CalendarDays, MessageSquare,
  Megaphone, Smartphone, Settings, Search, Menu, X, ChevronRight,
  Layers, Briefcase, LogOut,
} from 'lucide-react';
```

- [ ] **Step 2: Add `onLogout` to `LayoutProps`**

Change:
```tsx
interface LayoutProps {
  current: Page;
  onNavigate: (page: Page) => void;
  children: ReactNode;
  badgeCounts?: Partial<Record<Page, number>>;
  onSpotlightSelect: (result: SpotlightResult) => void;
}
```
to:
```tsx
interface LayoutProps {
  current: Page;
  onNavigate: (page: Page) => void;
  children: ReactNode;
  badgeCounts?: Partial<Record<Page, number>>;
  onSpotlightSelect: (result: SpotlightResult) => void;
  onLogout: () => void;
}
```

- [ ] **Step 3: Destructure the new prop**

Change:
```tsx
export function Layout({ current, onNavigate, children, badgeCounts, onSpotlightSelect }: LayoutProps) {
```
to:
```tsx
export function Layout({ current, onNavigate, children, badgeCounts, onSpotlightSelect, onLogout }: LayoutProps) {
```

- [ ] **Step 4: Add the logout button under the user card**

Change:
```tsx
        {/* User card */}
        <div className="p-3 border-t border-ink-100 shrink-0">
          <div className="flex items-center gap-3 px-2 py-2 rounded-xl bg-ink-50">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-accent-400 to-accent-600 flex items-center justify-center text-white text-sm font-bold">
              MR
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink-800 truncate">María C. Rodríguez</p>
              <p className="text-xs text-ink-400 truncate">Administradora</p>
            </div>
          </div>
        </div>
```
to:
```tsx
        {/* User card */}
        <div className="p-3 border-t border-ink-100 shrink-0 space-y-2">
          <div className="flex items-center gap-3 px-2 py-2 rounded-xl bg-ink-50">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-accent-400 to-accent-600 flex items-center justify-center text-white text-sm font-bold">
              MR
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink-800 truncate">María C. Rodríguez</p>
              <p className="text-xs text-ink-400 truncate">Administradora</p>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-ink-500 hover:bg-ink-50 hover:text-danger-600 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Cerrar sesión
          </button>
        </div>
```

- [ ] **Step 5: Verify**

Run: `npm run typecheck && npm run lint -- src/components/Layout.tsx src/App.tsx`
Expected: no errors now (this is what makes Task 5's deferred typecheck pass).

- [ ] **Step 6: Commit both Task 5 and Task 6 together**

```bash
git add src/App.tsx src/components/Layout.tsx
git commit -m "Add logout button to sidebar and wire it through App"
```

---

### Task 7: `src/pages/Settings.tsx` — configurable from an empty state

**Files:**
- Modify: `src/pages/Settings.tsx:16-25` (`load`), `:29-44` (`save`), `:71` (the `{settings && (` guard) and its matching closing `)}` at line 165

**Interfaces:**
- Consumes: nothing new.
- Produces: nothing consumed elsewhere — self-contained page fix.

- [ ] **Step 1: Initialize a draft when no settings row exists**

Change `load` (lines 16-25):
```tsx
  const load = useCallback(async () => {
    setLoading(true);
    const [sRes, cRes] = await Promise.all([
      supabase.from('settings').select('*').eq('complex_id', COMPLEX_ID).maybeSingle(),
      supabase.from('complexes').select('*').eq('id', COMPLEX_ID).maybeSingle(),
    ]);
    setSettings(sRes.data as unknown as SettingsType | null);
    setComplex(cRes.data as unknown as Complex | null);
    setLoading(false);
  }, []);
```
to:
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
      created_at: '',
    });
    setComplex(cRes.data as unknown as Complex | null);
    setLoading(false);
  }, []);
```

This mirrors the DB column defaults from `supabase/migrations/20260727205607_livo_schema_v1.sql` exactly, so a brand-new complex's form starts where a fresh DB row would.

- [ ] **Step 2: Make `save` create-or-update via upsert**

Change `save` (lines 29-44):
```tsx
  async function save() {
    if (!settings) return;
    setSaving(true);
    await supabase.from('settings').update({
      mora_rate_annual: settings.mora_rate_annual,
      ordinary_fee: settings.ordinary_fee,
      due_day: settings.due_day,
      pronto_pago_enabled: settings.pronto_pago_enabled,
      pronto_pago_discount: settings.pronto_pago_discount,
      pronto_pago_days: settings.pronto_pago_days,
      payment_gateway: settings.payment_gateway,
    }).eq('id', settings.id);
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

This works whether a row already existed (updates it in place) or not (creates it) — it no longer depends on `settings.id`, which is why Step 1's draft can use an empty-string placeholder id safely. Requires Task 1's `UNIQUE (complex_id)` constraint to be applied, or Postgres will reject the `onConflict` target.

- [ ] **Step 3: Remove the `{settings && (...)}` guard**

Delete line 71 entirely:
```tsx
      {settings && (
```

And delete its matching closing line 165 entirely:
```tsx
      )}
```

`settings` is now never `null` after loading completes — it's either the real row or the draft from Step 1 — so the conditional wrapper is dead code. Deleting both lines outright (rather than collapsing them into an always-true expression) keeps the JSX readable; the surrounding indentation of the now-unwrapped block staying one level deep is a harmless cosmetic leftover, not a compile or lint issue (this project's ESLint config has no JSX-indentation rule — confirmed by the absence of any such rule firing in this branch's lint output so far).

- [ ] **Step 4: Verify**

Run: `npm run typecheck && npm run lint -- src/pages/Settings.tsx`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/pages/Settings.tsx
git commit -m "Let Settings page create its first row instead of showing nothing"
```

---

### Task 8: `src/pages/Structure.tsx` — nomenclature pattern survives no-settings-row

**Files:**
- Modify: `src/pages/Structure.tsx:92-97` (`savePattern`)

**Interfaces:**
- Consumes: nothing new.
- Produces: nothing consumed elsewhere.

- [ ] **Step 1: Replace `savePattern`**

Change:
```tsx
  async function savePattern(pattern: string) {
    if (!settings) return;
    await supabase.from('settings').update({ nomenclature_pattern: pattern }).eq('id', settings.id);
    setSettings({ ...settings, nomenclature_pattern: pattern });
    setPatternModal(false);
  }
```
to:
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

Supabase's default upsert resolution (`merge-duplicates`) only touches the columns provided on conflict, so this cannot reset `ordinary_fee`/`mora_rate_annual`/etc. back to defaults if a settings row already exists with values set via Task 7's Settings page. On a genuinely new row (empty complex, no settings yet), the omitted NOT NULL columns fall back to their schema `DEFAULT` values (verified against `supabase/migrations/20260727205607_livo_schema_v1.sql`).

- [ ] **Step 2: Verify**

Run: `npm run typecheck && npm run lint -- src/pages/Structure.tsx`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/pages/Structure.tsx
git commit -m "Fix nomenclature pattern save when no settings row exists yet"
```

---

### Task 9: `src/pages/Reservations.tsx` — fix cross-complex data leak

**Files:**
- Modify: `src/pages/Reservations.tsx:30-42` (`load`)

**Interfaces:**
- Consumes: nothing new.
- Produces: nothing consumed elsewhere.

**Background:** confirmed in the spec's pre-implementation verification — the `reservations` table has no `complex_id` column (only `unit_id`), and today's query fetches every reservation in the database with no filter at all. Any two demo accounts would see identical reservations regardless of complex.

- [ ] **Step 1: Filter reservations by the active complex's common areas**

Change `load` (lines 30-42):
```tsx
  const load = useCallback(async () => {
    setLoading(true);
    const [resRes, areaRes] = await Promise.all([
      supabase
        .from('reservations')
        .select('*, common_area:common_areas(*), unit:units(*)')
        .order('start_time', { ascending: true }),
      supabase.from('common_areas').select('*').eq('complex_id', COMPLEX_ID).eq('active', true),
    ]);
    setReservations(resRes.data as unknown as (Reservation & { common_area: CommonArea; unit: Unit })[] || []);
    setAreas(areaRes.data || []);
    setLoading(false);
  }, []);
```
to:
```tsx
  const load = useCallback(async () => {
    setLoading(true);
    const { data: areaData } = await supabase
      .from('common_areas')
      .select('*')
      .eq('complex_id', COMPLEX_ID)
      .eq('active', true);
    const areaIds = (areaData || []).map((a) => a.id);
    const { data: resData } = areaIds.length
      ? await supabase
          .from('reservations')
          .select('*, common_area:common_areas(*), unit:units(*)')
          .in('common_area_id', areaIds)
          .order('start_time', { ascending: true })
      : { data: [] as (Reservation & { common_area: CommonArea; unit: Unit })[] };
    setAreas(areaData || []);
    setReservations(resData as unknown as (Reservation & { common_area: CommonArea; unit: Unit })[] || []);
    setLoading(false);
  }, []);
```

This trades the original parallel `Promise.all` for a sequential fetch (reservations depend on knowing the complex's area IDs first) — a deliberate, small performance trade-off for correctness. When a complex has zero common areas (true for the new empty demo complex until someone adds one — out of scope for this feature, common areas aren't part of Structure/Providers), it skips the reservations query entirely and returns an empty list.

- [ ] **Step 2: Verify**

Run: `npm run typecheck && npm run lint -- src/pages/Reservations.tsx`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/pages/Reservations.tsx
git commit -m "Fix Reservations page showing all complexes' reservations"
```

---

### Task 10: `src/pages/WhatsAppBot.tsx` — fix cross-complex data leak

**Files:**
- Modify: `src/pages/WhatsAppBot.tsx:37-46` (`load`)

**Interfaces:**
- Consumes: nothing new.
- Produces: nothing consumed elsewhere.

**Background:** same class of bug as Task 9 — `whatsapp_logs` has no `complex_id` column (only a nullable `unit_id`), and today's query has no filter at all, so it always shows every complex's WhatsApp logs. The spec's pre-implementation verification confirmed 0 of 30 existing rows have `unit_id IS NULL`, so filtering via a join on `units` won't hide any log that's currently visible.

- [ ] **Step 1: Filter logs by the active complex via a join on `units`**

Change `load` (lines 37-46):
```tsx
  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('whatsapp_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    setLogs(data || []);
    setLoading(false);
  }, []);
```
to:
```tsx
  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('whatsapp_logs')
      .select('*, unit:units!inner(complex_id)')
      .eq('unit.complex_id', COMPLEX_ID)
      .order('created_at', { ascending: false })
      .limit(50);
    setLogs(data || []);
    setLoading(false);
  }, []);
```

- [ ] **Step 2: Add the missing `COMPLEX_ID` import**

Change:
```tsx
import { supabase, COMPLEX_ID } from '@/lib/supabase';
```
Check first — `WhatsAppBot.tsx` line 6 already imports `COMPLEX_ID` today (confirmed: it's currently unused, which is one of the pre-existing lint errors noted when this branch was reviewed). No import change needed; this step just confirms it's already there. If for any reason it isn't, add `COMPLEX_ID` to the existing `import { supabase } from '@/lib/supabase';` line.

- [ ] **Step 3: Verify**

Run: `npm run typecheck && npm run lint -- src/pages/WhatsAppBot.tsx`
Expected: no errors. This also resolves the pre-existing `'COMPLEX_ID' is defined but never used` lint error on this file (it becomes used).

- [ ] **Step 4: Commit**

```bash
git add src/pages/WhatsAppBot.tsx
git commit -m "Fix WhatsAppBot page showing all complexes' message logs"
```

---

### Task 11: End-to-end manual verification

**Files:** none (verification only).

**Interfaces:** none.

This task has no automated test to run — it walks through every acceptance criterion from the spec by hand, since this repo has no test framework. **Do not skip this task or mark the feature done without it.**

- [ ] **Step 1: Confirm Task 1's migration was applied**

Ask the user to confirm they ran `20260729180000_livo_demo_empty_complex.sql` in the Supabase SQL Editor (Task 1, Step 2). Do not proceed until confirmed — every step below depends on the empty complex existing.

- [ ] **Step 2: Start the dev server**

Run: `npm run dev`
Expected: starts cleanly on `http://localhost:5173` (or the next free port), no errors in the terminal.

- [ ] **Step 3: Verify the login gate**

Open `http://localhost:5173` in a browser with no prior session (use a private/incognito window, or run `sessionStorage.clear()` in devtools console first).
Expected: the Login screen renders — not the dashboard. No console errors.

- [ ] **Step 4: Verify the seeded account**

Log in with `admin@livo.com` / `livo1234`.
Expected: lands on Dashboard with the existing conjunto's data (towers, units, residents, invoices as before this feature). Check Reservations and WhatsApp Bot pages specifically — they should show the same data they showed before Task 9/10 (the fix must not have hidden legitimate data for this account, since the verification queries in the spec confirmed 0 orphaned WhatsApp logs and this account's `common_areas` already existed).

- [ ] **Step 5: Verify the empty account**

Click "Cerrar sesión", then log in with `admin1@livo.com` / `1234livo`.
Expected: every page (Dashboard, Directory, Finance, Structure, Providers, Settings, Communications, Tickets, Reservations, WhatsApp Bot) shows an empty state — no data from the seeded account leaks through. Open the browser devtools console and confirm no errors while navigating through all ten pages.

- [ ] **Step 6: Verify configuring from scratch**

Still logged in as the empty account:
- In Structure, create a tower and a unit inside it. Refresh the page — confirm they persisted.
- In Providers, add one provider. Refresh — confirm it persisted.
- In Settings, fill in the fields and click "Guardar cambios". Refresh — confirm the values persisted (this is the case that exercises Task 7's upsert-on-create path).
- In Structure, open "Nomenclatura", pick a preset pattern, click "Aplicar". Refresh — confirm it persisted (exercises Task 8's upsert path). Click "Aplicar" a second time with the same pattern — confirm no duplicate `settings` row is created (this can be double-checked via the read-only script pattern used earlier in the spec verification: query `settings` grouped by `complex_id` having count > 1 — should still return nothing).

- [ ] **Step 7: Verify two tabs, two accounts**

Open a second browser tab (same browser) to `http://localhost:5173`. Log into the *other* account in this second tab.
Expected: switching between the two tabs shows two different, independent sessions — logging into one does not change or log out the other. (This is what `sessionStorage` buys over `localStorage`.)

- [ ] **Step 8: Verify session survives refresh**

While logged in (either account, either tab), refresh the page.
Expected: stays logged in, does not bounce back to the Login screen.

- [ ] **Step 9: Final check**

Run: `npm run typecheck && npm run lint`
Expected: typecheck clean. Lint should show only the pre-existing errors unrelated to this feature (documented earlier in this branch's history: `Communications.tsx`, `Dashboard.tsx`, `Directory.tsx`, `Finance.tsx`, `Tickets.tsx` — `WhatsAppBot.tsx`'s previously-listed unused-`COMPLEX_ID` error should now be gone per Task 10). No new errors introduced by this feature's files.

No commit for this task — it's a verification pass, not a code change. If any step fails, fix the responsible task's code, re-run that task's own verification, then restart this task from Step 3.

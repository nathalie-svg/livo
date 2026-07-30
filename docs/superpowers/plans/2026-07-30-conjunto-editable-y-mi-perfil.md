# Conjunto Editable y Mi Perfil Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the "Datos del conjunto" card in Settings editable for both demo accounts, and add a "Mi perfil" page (reached by clicking the sidebar user card) where the logged-in admin can change their display name and password.

**Architecture:** Two independent-but-related additions to the existing React + TypeScript app: (1) `Settings.tsx` gains a second, self-contained save action for complex-level fields, backed by a new `localData.ts` pair of functions for the local demo account; (2) a `localStorage`-backed override layer in `auth.ts` (keyed by email, independent of which account is local vs. Supabase-backed) drives a new `Profile.tsx` page, wired in through `App.tsx` and a clickable sidebar card in `Layout.tsx`.

**Tech Stack:** React 18 + TypeScript (Vite), Tailwind CSS, `lucide-react` icons, existing `@/components/ui/*` primitives (`Button`), `@supabase/supabase-js`, browser `localStorage`.

## Global Constraints

- No Supabase migrations — `complexes` already has every column this plan touches (`name`, `nit`, `address`, `city`, `admin_name`, `whatsapp_number`). Do not add `admin_email`/`admin_phone` to any form — they stay unedited, exactly as today.
- The "Administradora" subtitle under the sidebar name is out of scope — never made editable.
- No "current password" confirmation field on the password form — these are demo accounts visible in source; only "nueva" and "confirmar" are required.
- `'profile'` is reachable only by clicking the sidebar user card — it must NOT be added to `Layout.tsx`'s `navItems` array.
- Password/display-name overrides live in `localStorage` under a single key (`livo_profile_overrides`), keyed by email, and apply identically to both demo accounts (`admin@livo.com`, `admin1@livo.com`) regardless of `isLocalComplex` — this is a property of the login mechanism, not of complex-scoped data.
- Every new/changed file must still pass `npm run typecheck` and `npx eslint <file>` (project has no test runner — see `CLAUDE.md`).

---

### Task 1: Editable "Datos del conjunto" (Settings + local data)

**Files:**
- Modify: `src/lib/localData.ts`
- Modify: `src/pages/Settings.tsx`

**Interfaces:**
- Produces: `localGetComplex(): Complex` and `localSaveComplex(patch: Partial<Complex>): Complex`, exported from `src/lib/localData.ts` — no other task depends on these, but they must exist with these exact names/signatures for Task 3's verification to check the empty-account path.

- [ ] **Step 1: Add complex storage to `localData.ts`**

Add `Complex` to the type-only import at the top of the file:

```ts
import type { Tower, Unit, Provider, Complex, Settings as SettingsType } from '@/lib/types';
```

Add `complex: Complex | null;` to the `LocalStore` interface:

```ts
interface LocalStore {
  towers: Tower[];
  units: Unit[];
  providers: Provider[];
  settings: SettingsType | null;
  complex: Complex | null;
}
```

Add `complex: null` to `emptyStore()`:

```ts
function emptyStore(): LocalStore {
  return { towers: [], units: [], providers: [], settings: null, complex: null };
}
```

Append this to the end of the file (after `localSaveSettings`):

```ts
const DEFAULT_COMPLEX_FIELDS: Omit<Complex, 'id'> = {
  name: '',
  nit: '',
  address: '',
  city: '',
  admin_name: '',
  admin_email: '',
  admin_phone: '',
  whatsapp_number: '',
};

export function localGetComplex(): Complex {
  const store = readStore();
  if (store.complex) return store.complex;
  const created: Complex = { id: EMPTY_DEMO_COMPLEX_ID, ...DEFAULT_COMPLEX_FIELDS };
  store.complex = created;
  writeStore(store);
  return created;
}

export function localSaveComplex(patch: Partial<Complex>): Complex {
  const current = localGetComplex();
  const updated: Complex = { ...current, ...patch };
  const store = readStore();
  store.complex = updated;
  writeStore(store);
  return updated;
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: exit 0.

- [ ] **Step 3: Commit**

```bash
git add src/lib/localData.ts
git commit -m "$(cat <<'EOF'
Add localStorage-backed complex info for the empty demo account

Mirrors the existing localGetSettings/localSaveSettings pattern so
Settings.tsx can show and edit "Datos del conjunto" for the empty demo
account the same way it already does for financial rules.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

- [ ] **Step 4: Make "Datos del conjunto" editable in `Settings.tsx`**

Change the local-data import line:

```tsx
import { isLocalComplex, localGetSettings, localSaveSettings, localGetComplex, localSaveComplex } from '@/lib/localData';
```

Add two new state variables right after `const [saved, setSaved] = useState(false);`:

```tsx
  const [complexSaving, setComplexSaving] = useState(false);
  const [complexSaved, setComplexSaved] = useState(false);
```

In `load()`, replace `setComplex(null);` (inside the `isLocalComplex` branch) with:

```tsx
      setComplex(localGetComplex());
```

Add this new function right after `save()`:

```tsx
  async function saveComplex() {
    if (!complex) return;
    setComplexSaving(true);
    const payload = {
      name: complex.name,
      nit: complex.nit,
      address: complex.address,
      city: complex.city,
      admin_name: complex.admin_name,
      whatsapp_number: complex.whatsapp_number,
    };
    if (isLocalComplex(COMPLEX_ID)) {
      setComplex(localSaveComplex(payload));
    } else {
      await supabase.from('complexes').update(payload).eq('id', COMPLEX_ID);
    }
    setComplexSaving(false);
    setComplexSaved(true);
    setTimeout(() => setComplexSaved(false), 2000);
  }
```

Replace the entire "Complex info" block:

```tsx
      {/* Complex info */}
      {complex && (
        <div className="card p-5">
          <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2"><SettingsIcon className="w-4 h-4 text-ink-400" /> Datos del conjunto</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <InfoRow label="Nombre" value={complex.name} />
            <InfoRow label="NIT" value={complex.nit} />
            <InfoRow label="Dirección" value={complex.address} />
            <InfoRow label="Ciudad" value={complex.city} />
            <InfoRow label="Administrador" value={complex.admin_name} />
            <InfoRow label="WhatsApp" value={complex.whatsapp_number} />
          </div>
        </div>
      )}
```

with:

```tsx
      {/* Complex info */}
      {complex && (
        <div className="card p-5 space-y-4">
          <h3 className="font-semibold text-ink-900 flex items-center gap-2"><SettingsIcon className="w-4 h-4 text-ink-400" /> Datos del conjunto</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Nombre</label>
              <input value={complex.name} onChange={(e) => setComplex({ ...complex, name: e.target.value })} className="input" />
            </div>
            <div>
              <label className="label">NIT</label>
              <input value={complex.nit} onChange={(e) => setComplex({ ...complex, nit: e.target.value })} className="input" />
            </div>
            <div>
              <label className="label">Dirección</label>
              <input value={complex.address} onChange={(e) => setComplex({ ...complex, address: e.target.value })} className="input" />
            </div>
            <div>
              <label className="label">Ciudad</label>
              <input value={complex.city} onChange={(e) => setComplex({ ...complex, city: e.target.value })} className="input" />
            </div>
            <div>
              <label className="label">Administrador</label>
              <input value={complex.admin_name} onChange={(e) => setComplex({ ...complex, admin_name: e.target.value })} className="input" />
            </div>
            <div>
              <label className="label">WhatsApp</label>
              <input value={complex.whatsapp_number} onChange={(e) => setComplex({ ...complex, whatsapp_number: e.target.value })} className="input" />
            </div>
          </div>
          <div className="flex justify-end">
            <Button onClick={saveComplex} disabled={complexSaving}>
              {complexSaved ? <><Check className="w-4 h-4" /> Guardado</> : complexSaving ? 'Guardando...' : <><Save className="w-4 h-4" /> Guardar cambios</>}
            </Button>
          </div>
        </div>
      )}
```

Delete the now-unused `InfoRow` function at the bottom of the file:

```tsx
function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-ink-400 font-medium uppercase tracking-wide">{label}</p>
      <p className="text-sm text-ink-800 font-medium">{value}</p>
    </div>
  );
}
```

- [ ] **Step 5: Typecheck and lint**

Run: `npm run typecheck && npx eslint src/pages/Settings.tsx src/lib/localData.ts`
Expected: both exit 0 (no unused-symbol errors — `InfoRow` is gone, `SettingsIcon`/`Save`/`Check`/`Button` are all still used).

- [ ] **Step 6: Manual browser check — both accounts**

Start `npm run dev` in the background. Using the Playwright MCP browser tools:

*Data account:* log in with `admin@livo.com` / `livo1234`, go to Configuración. Edit "Nombre" (e.g. append " (probado)"), click "Guardar cambios" on the Datos del conjunto card, confirm it shows "Guardado". Reload the page — confirm the edited name persisted. Change it back to the original name and save again, to leave no residue in the shared Supabase data.

*Empty account:* log out, log in with `admin1@livo.com` / `1234livo`, go to Configuración. Confirm the "Datos del conjunto" card now appears (it did not before this task) with empty fields. Fill in Nombre/NIT/Dirección/Ciudad/Administrador/WhatsApp with any test values, save, reload the page, confirm the values persisted (backed by `localStorage`, not Supabase).

- [ ] **Step 7: Commit**

```bash
git add src/pages/Settings.tsx
git commit -m "$(cat <<'EOF'
Make "Datos del conjunto" editable in Settings

Converts the 6 read-only fields (Nombre, NIT, Dirección, Ciudad,
Administrador, WhatsApp) into inputs with their own save action,
persisting to Supabase for the data account and to localStorage (via
localGetComplex/localSaveComplex) for the empty demo account, which
previously never even loaded this card. Drops the now-unused InfoRow
helper.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: "Mi perfil" — display name and password

**Files:**
- Modify: `src/lib/auth.ts`
- Modify: `src/components/Layout.tsx`
- Modify: `src/App.tsx`
- Create: `src/pages/Profile.tsx`

**Interfaces:**
- Consumes: nothing from Task 1 (independent).
- Produces: `getDisplayName(email: string): string`, `setDisplayName(email: string, displayName: string): void`, `setPasswordOverride(email: string, password: string): void` from `src/lib/auth.ts` — consumed by `Layout.tsx`, `App.tsx`, and `Profile.tsx` in this same task. `Page` type in `Layout.tsx` gains `'profile'`. `LayoutProps` gains `displayName: string`.

- [ ] **Step 1: Add profile overrides to `auth.ts`**

Replace the full contents of `src/lib/auth.ts` with:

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
  { email: 'admin1@livo.com', password: '1234livo',  complexId: EMPTY_DEMO_COMPLEX_ID, label: 'Conjunto nuevo' },
];

const PROFILE_OVERRIDES_KEY = 'livo_profile_overrides';

interface ProfileOverride {
  displayName?: string;
  password?: string;
}

const DEFAULT_DISPLAY_NAMES: Record<string, string> = {
  'admin@livo.com': 'María C. Rodríguez',
  'admin1@livo.com': 'Administrador/a',
};

function readProfileOverrides(): Record<string, ProfileOverride> {
  try {
    const raw = localStorage.getItem(PROFILE_OVERRIDES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeProfileOverrides(data: Record<string, ProfileOverride>): void {
  localStorage.setItem(PROFILE_OVERRIDES_KEY, JSON.stringify(data));
}

export function getDisplayName(email: string): string {
  const overrides = readProfileOverrides();
  return overrides[email]?.displayName || DEFAULT_DISPLAY_NAMES[email] || 'Administrador/a';
}

export function setDisplayName(email: string, displayName: string): void {
  const overrides = readProfileOverrides();
  overrides[email] = { ...overrides[email], displayName };
  writeProfileOverrides(overrides);
}

export function setPasswordOverride(email: string, password: string): void {
  const overrides = readProfileOverrides();
  overrides[email] = { ...overrides[email], password };
  writeProfileOverrides(overrides);
}

export function findAccount(email: string, password: string): DemoAccount | null {
  const account = DEMO_ACCOUNTS.find((a) => a.email === email);
  if (!account) return null;
  const overrides = readProfileOverrides();
  const effectivePassword = overrides[email]?.password || account.password;
  return password === effectivePassword ? account : null;
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: exit 0 (no other file references removed exports — `findAccount`, `DEMO_ACCOUNTS`, `DemoAccount`, `EMPTY_DEMO_COMPLEX_ID` are all still exported with the same names/signatures).

- [ ] **Step 3: Create `src/pages/Profile.tsx`**

```tsx
import { useState } from 'react';
import { User, Lock, Save, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { setPasswordOverride } from '@/lib/auth';

interface ProfileProps {
  email: string;
  displayName: string;
  onDisplayNameChange: (name: string) => void;
}

export function Profile({ email, displayName, onDisplayNameChange }: ProfileProps) {
  const [name, setName] = useState(displayName);
  const [nameSaved, setNameSaved] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaved, setPasswordSaved] = useState(false);

  function saveName() {
    if (!name.trim()) return;
    onDisplayNameChange(name.trim());
    setNameSaved(true);
    setTimeout(() => setNameSaved(false), 2000);
  }

  function updatePassword() {
    setPasswordError('');
    if (newPassword.length < 4) {
      setPasswordError('La contraseña debe tener al menos 4 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Las contraseñas no coinciden.');
      return;
    }
    setPasswordOverride(email, newPassword);
    setNewPassword('');
    setConfirmPassword('');
    setPasswordSaved(true);
    setTimeout(() => setPasswordSaved(false), 2000);
  }

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">Mi perfil</h1>
        <p className="text-sm text-ink-500 mt-0.5">Información de tu cuenta</p>
      </div>

      <div className="card p-5 space-y-4">
        <h3 className="font-semibold text-ink-900 flex items-center gap-2"><User className="w-4 h-4 text-ink-400" /> Cuenta</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Correo</label>
            <input value={email} disabled className="input opacity-60 cursor-not-allowed" />
          </div>
          <div>
            <label className="label">Nombre para mostrar</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="input" />
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={saveName} disabled={!name.trim()}>
            {nameSaved ? <><Check className="w-4 h-4" /> Guardado</> : <><Save className="w-4 h-4" /> Guardar cambios</>}
          </Button>
        </div>
      </div>

      <div className="card p-5 space-y-4">
        <h3 className="font-semibold text-ink-900 flex items-center gap-2"><Lock className="w-4 h-4 text-ink-400" /> Cambiar contraseña</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Nueva contraseña</label>
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">Confirmar contraseña</label>
            <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="input" />
          </div>
        </div>
        {passwordError && <p className="text-sm text-danger-600">{passwordError}</p>}
        <div className="flex justify-end">
          <Button onClick={updatePassword} disabled={!newPassword || !confirmPassword}>
            {passwordSaved ? <><Check className="w-4 h-4" /> Actualizada</> : <><Save className="w-4 h-4" /> Actualizar contraseña</>}
          </Button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Wire the sidebar card and `Page` type in `Layout.tsx`**

Add to the lucide-react import list (keep the rest of the list as-is): add nothing new here — the existing icon set already covers what's needed. Add a new import line right after the lucide-react import block:

```tsx
import { initials } from '@/lib/format';
```

Change the `Page` union type:

```tsx
export type Page =
  | 'dashboard' | 'directory' | 'finance' | 'reservations'
  | 'tickets' | 'communications' | 'whatsapp' | 'settings'
  | 'structure' | 'providers' | 'profile';
```

Add `displayName: string;` to `LayoutProps`, right after `current: Page;`:

```tsx
interface LayoutProps {
  current: Page;
  displayName: string;
  onNavigate: (page: Page) => void;
  children: ReactNode;
  badgeCounts?: Partial<Record<Page, number>>;
  onSpotlightSelect: (result: SpotlightResult) => void;
  onLogout: () => void;
}
```

Add `displayName` to the destructured props:

```tsx
export function Layout({ current, displayName, onNavigate, children, badgeCounts, onSpotlightSelect, onLogout }: LayoutProps) {
```

Replace the "User card" block:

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

with:

```tsx
        {/* User card */}
        <div className="p-3 border-t border-ink-100 shrink-0 space-y-2">
          <button
            onClick={() => onNavigate('profile')}
            className={`w-full flex items-center gap-3 px-2 py-2 rounded-xl transition-colors ${current === 'profile' ? 'bg-brand-50' : 'bg-ink-50 hover:bg-ink-100'}`}
          >
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-accent-400 to-accent-600 flex items-center justify-center text-white text-sm font-bold shrink-0">
              {initials(displayName)}
            </div>
            <div className="min-w-0 text-left">
              <p className="text-sm font-semibold text-ink-800 truncate">{displayName}</p>
              <p className="text-xs text-ink-400 truncate">Administradora</p>
            </div>
          </button>
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-ink-500 hover:bg-ink-50 hover:text-danger-600 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Cerrar sesión
          </button>
        </div>
```

Do **not** add `'profile'` to the `navItems` array — it must only be reachable via this card.

- [ ] **Step 5: Wire `App.tsx`**

Add to the imports:

```tsx
import { Profile } from '@/pages/Profile';
```

Change the auth import line:

```tsx
import { DEMO_ACCOUNTS, type DemoAccount, getDisplayName, setDisplayName } from '@/lib/auth';
```

Add a `displayName` state, right after `const [session, setSession] = useState<DemoAccount | null>(restoreSession);`:

```tsx
  const [displayName, setDisplayNameState] = useState(() => session ? getDisplayName(session.email) : '');
```

Update `handleLogin`:

```tsx
  function handleLogin(account: DemoAccount) {
    setComplexId(account.complexId);
    sessionStorage.setItem(SESSION_KEY, account.email);
    setSession(account);
    setDisplayNameState(getDisplayName(account.email));
  }
```

Update `handleLogout`:

```tsx
  function handleLogout() {
    sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
    setDisplayNameState('');
    setPage('dashboard');
    setSelectedUnitId(null);
  }
```

Add `displayName={displayName}` as a prop on `<Layout>` (alongside `current={page}`):

```tsx
    <Layout
      current={page}
      displayName={displayName}
      onNavigate={handleNavigate}
      badgeCounts={badgeCounts}
      onSpotlightSelect={handleSpotlightSelect}
      onLogout={handleLogout}
    >
```

Add a new render branch alongside the other `{page === '...' && <... />}` lines:

```tsx
      {page === 'profile' && <Profile email={session.email} displayName={displayName} onDisplayNameChange={(name) => { setDisplayName(session.email, name); setDisplayNameState(name); }} />}
```

- [ ] **Step 6: Typecheck and lint**

Run: `npm run typecheck && npx eslint src/lib/auth.ts src/components/Layout.tsx src/App.tsx src/pages/Profile.tsx`
Expected: all exit 0.

- [ ] **Step 7: Manual browser check — both accounts, both fields**

Start (or reuse) `npm run dev`. Using the Playwright MCP browser tools:

*Display name:* log in with `admin@livo.com` / `livo1234`. Confirm the sidebar card shows "María C. Rodríguez" (unchanged from before this task). Click the card — confirm it navigates to "Mi perfil" and the card gets a highlighted background while there. Change "Nombre para mostrar" to "Test QA", save — confirm the sidebar card updates immediately to "Test QA" with initials "TQ", without reloading. Reload the page — confirm it still shows "Test QA" (persisted). Change it back to "María C. Rodríguez" and save, to leave no residue.

*Password:* on the same account, go to Mi perfil, enter a new password (e.g. `test1234`) in both fields, click "Actualizar contraseña" — confirm it shows "Actualizada". Click "Cerrar sesión". Try logging in with the OLD password `livo1234` — confirm it now FAILS (invalid credentials). Log in with the NEW password `test1234` — confirm it succeeds. Go back to Mi perfil and change the password back to `livo1234`, so the account's login credential documented in `CLAUDE.md`/specs still works for future sessions.

*Isolation check:* confirm `admin1@livo.com` / `1234livo` still logs in successfully and shows its own (unedited, or independently edited) display name — not affected by anything changed on the other account.

- [ ] **Step 8: Commit**

```bash
git add src/lib/auth.ts src/components/Layout.tsx src/App.tsx src/pages/Profile.tsx
git commit -m "$(cat <<'EOF'
Add "Mi perfil" page for display name and password

The sidebar user card is now clickable and navigates to a new Profile
page, reachable only that way (not added to the main nav list). Display
name and password overrides live in localStorage, keyed by email in
auth.ts, independent of which account is Supabase-backed vs. local —
findAccount() now checks the override before falling back to the
hardcoded demo password.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: Full verification pass

**Files:**
- None expected to change, unless verification surfaces a bug — in that case, fix it in the relevant file from Task 1 or 2 as part of this task.

**Interfaces:**
- Consumes: the finished features from Tasks 1–2.
- Produces: nothing further downstream — this is the final task.

- [ ] **Step 1: Confirm scope**

Run `git log --oneline -20` and find the commit whose message starts with
"Add localStorage-backed complex info for the empty demo account" (this
plan's Task 1, Step 3) — call the commit just before it `BASE`. Run:
`git diff --stat BASE..HEAD`
Expected: only `src/lib/localData.ts`, `src/pages/Settings.tsx`,
`src/lib/auth.ts`, `src/components/Layout.tsx`, `src/App.tsx`,
`src/pages/Profile.tsx` (new). No other page (`Communications.tsx`,
`Tickets.tsx`, `Directory.tsx`, `Finance.tsx`, `Structure.tsx`,
`Providers.tsx`, `WhatsAppBot.tsx`, `Dashboard.tsx`) should appear.

- [ ] **Step 2: Full typecheck, lint, and build**

Run: `npm run typecheck && npm run lint && npm run build`
Expected: `typecheck` and `build` exit 0. `npm run lint` (full repo) may still exit non-zero only due to pre-existing, unrelated `no-unused-vars` errors documented in the QA report (`docs/qa/2026-07-30-casos-de-uso-usuario-con-datos.md`) in `Communications.tsx`, `Dashboard.tsx`, `Directory.tsx`, `Finance.tsx`, `Reservations.tsx`, `WhatsAppBot.tsx` — confirm via `npx eslint src/lib/localData.ts src/pages/Settings.tsx src/lib/auth.ts src/components/Layout.tsx src/App.tsx src/pages/Profile.tsx` that every file this plan touched is individually clean.

- [ ] **Step 3: Walk every acceptance criterion from the spec**

With `npm run dev` running, using the Playwright MCP browser tools, go through each line of "Criterios de aceptación" in `docs/superpowers/specs/2026-07-30-conjunto-editable-y-mi-perfil-design.md` and confirm it holds — most of this was already exercised in Tasks 1 and 2's manual checks; this pass specifically re-confirms:
- Editing "Datos del conjunto" on one account does not affect the other account's complex data.
- After all the back-and-forth testing, `admin@livo.com` still logs in with `livo1234` and shows "María C. Rodríguez", and `admin1@livo.com` still logs in with `1234livo` — both restored to their original documented state.

- [ ] **Step 4: If any criterion failed in Step 3, fix it and re-verify**

Make the minimal fix in the relevant file, re-run Step 2, and re-check only the previously-failing criterion from Step 3.

- [ ] **Step 5: Commit (only if Step 4 produced changes)**

```bash
git add -A
git commit -m "$(cat <<'EOF'
Fix issues found in conjunto/perfil acceptance walkthrough

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

If Step 3 found no issues, skip this commit — there's nothing to commit.

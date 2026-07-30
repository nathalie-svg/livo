# Rediseño del perfil del inmueble Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rediseñar el perfil de un inmueble en Directorio (`src/pages/Directory.tsx`)
para que el header muestre el estado junto al botón de cobro, ese botón abra
un modal real con datos prellenados del responsable de pago, el historial de
pagos viva en su propio tab paginado y exportable a Excel, y exista una forma
de editar propietario/arrendatario/vehículos/mascotas de un inmueble ya
creado.

**Architecture:** Todo el trabajo vive en `UnitDetail`, el componente interno
de `Directory.tsx` que renderiza el perfil de una unidad. Se agrega una
columna nueva (`payer_role`) a `units` vía migración, se sube la consulta de
`settings` al componente padre `Directory` para poder calcular el monto de
cobro, y se agrega un nuevo componente `EditUnitModal` (formulario puro,
igual patrón que `TowerModal` en `Structure.tsx`) cuyo `onSave` dispara la
persistencia real en `UnitDetail`.

**Tech Stack:** React 18 + TypeScript, Supabase (`@supabase/supabase-js`),
Tailwind (clases existentes `.card`/`.input`/`.label`/`.btn-*`), `lucide-react`,
librería `xlsx` (ya es dependencia, usada en `src/lib/bulkUpload.ts`).

## Global Constraints

- Aplica **solo** a la cuenta con datos reales (`admin@livo.com` /
  Supabase). La cuenta local (`admin1@livo.com`) no se toca en este plan.
- No hay framework de tests en este repo. Verificación en cada tarea: `npm
  run typecheck`, `npx eslint <archivo tocado>`, `npm run build`, y para
  tareas con cambios visuales/de flujo, una verificación manual en vivo
  contra `npm run dev` (Playwright si está disponible).
- Usa las clases utilitarias ya existentes en `src/index.css` (`.card`,
  `.input`, `.label`, `.btn-primary`/`.btn-secondary`, `.badge`) — no
  estilos ad hoc. Iconos solo de `lucide-react`. Imports siempre vía el
  alias `@/`.
- Nunca edites una migración de Supabase existente — cualquier cambio de
  esquema va en un archivo nuevo con timestamp, en
  `supabase/migrations/`, siguiendo el patrón idempotente (`DO $$ ... IF
  NOT EXISTS ... END $$;`) ya usado en
  `supabase/migrations/20260729153427_livo_providers_nomenclature.sql`.
- RLS: no se agrega ninguna política nueva. La tabla `units` ya tiene
  políticas permisivas (`USING (true)` para `anon, authenticated`) que
  cubren la columna nueva automáticamente.
- El "historial de cambios" (log de auditoría de ediciones) **no se
  implementa en este plan** — quedó explícitamente pospuesto.
- El botón "Enviar" del modal de cobro es visual únicamente (igual patrón
  que `SendCobroContent` en `src/pages/Finance.tsx:364-...`, con
  `setTimeout` simulado) — no hay integración real de WhatsApp/email.

---

### Task 1: Columna `payer_role` en `units` + tipo

**Files:**
- Create: `supabase/migrations/20260730120000_livo_units_payer_role.sql`
- Modify: `src/lib/types.ts:33-42` (interfaz `Unit`)
- Modify: `src/lib/localData.ts:83-97` (`localCreateUnit`)

**Interfaces:**
- Produce: `Unit.payer_role: 'owner' | 'tenant'` — todas las tareas
  siguientes que lean o escriban `Unit` asumen este campo presente.

- [ ] **Step 1: Escribir la migración**

Crea `supabase/migrations/20260730120000_livo_units_payer_role.sql` con
este contenido exacto:

```sql
-- # Livo - Payer role on units
--
-- ## Overview
-- Adds `payer_role` to `units`, marking whether the owner or the tenant is
-- the contact responsible for paying administration fees on that unit.
-- Defaults to 'owner' for all existing and future units — most units don't
-- have a tenant, and when they do, the owner remains the default payer
-- until an admin explicitly changes it from the unit's edit form.
--
-- ## Modified Tables
-- - units: adds payer_role text column (default 'owner', check constraint
--   'owner' | 'tenant')
--
-- ## Security
-- No RLS changes. Existing permissive policies on `units` already cover
-- the new column.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'units' AND column_name = 'payer_role') THEN
    ALTER TABLE units ADD COLUMN payer_role text NOT NULL DEFAULT 'owner';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'units_payer_role_check') THEN
    ALTER TABLE units ADD CONSTRAINT units_payer_role_check CHECK (payer_role IN ('owner', 'tenant'));
  END IF;
END $$;
```

- [ ] **Step 2: Actualizar la interfaz `Unit`**

En `src/lib/types.ts`, la interfaz `Unit` (líneas 33-42) queda:

```ts
export interface Unit {
  id: string;
  tower_id: string;
  complex_id: string;
  internal_id: string;
  floor: number;
  area: number;
  coefficient: number;
  payer_role: 'owner' | 'tenant';
  tower?: Tower;
}
```

- [ ] **Step 3: Actualizar `localCreateUnit` para que siga compilando**

`localCreateUnit` en `src/lib/localData.ts` (líneas 83-97) construye un
literal `Unit` completo — con el campo nuevo obligatorio, `tsc` fallaría sin
este cambio. Cambia el objeto `unit` para incluir `payer_role: 'owner'`:

```ts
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
    payer_role: 'owner',
  };
  store.units.push(unit);
  writeStore(store);
  return unit;
}
```

(`supabase.from('units').insert({...})` en `Structure.tsx:99-106` y en
`Directory.tsx:189-196` no necesita cambios — esas llamadas no están
tipadas contra la interfaz `Unit`, y la columna nueva toma su valor default
`'owner'` en la base de datos.)

- [ ] **Step 4: Verificar**

Ejecuta:
```bash
npm run typecheck
npx eslint src/lib/types.ts src/lib/localData.ts
```
Ambos deben pasar sin errores.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260730120000_livo_units_payer_role.sql src/lib/types.ts src/lib/localData.ts
git commit -m "Add payer_role column to units for cobro contact selection"
```

---

### Task 2: Header reorganizado + modal "Generar link de cobro"

**Files:**
- Modify: `src/pages/Directory.tsx`

**Interfaces:**
- Consumes: `Unit.payer_role` (Task 1), `calculateMoraInterest(balance:
  number, dueDate: string | Date, moraRateAnnual: number): number` de
  `src/lib/format.ts` (ya existe, usado igual en `Finance.tsx`).
- Produce: `UnitDetail` pasa a recibir `settings: SettingsType | null` y
  pierde la prop `onSendCobro` — la Tarea 3 reutiliza esta misma firma de
  `UnitDetail` sin volver a tocarla en este aspecto.

- [ ] **Step 1: Cargar `settings` en el componente padre `Directory`**

En el bloque de imports (línea 8), agrega `Settings as SettingsType` al
import de tipos:

```ts
import type { Unit, Resident, Vehicle, Pet, Invoice, Payment, Tower, Settings as SettingsType } from '@/lib/types';
```

Después del estado `bulkError` (línea 35), agrega:

```ts
  const [settings, setSettings] = useState<SettingsType | null>(null);
```

Reemplaza el `loadTowers` + `useEffect` (líneas 48-56) por:

```ts
  const loadTowers = useCallback(async () => {
    const { data } = await supabase.from('towers').select('*').eq('complex_id', COMPLEX_ID).order('name');
    setTowers(data || []);
  }, []);

  const loadSettings = useCallback(async () => {
    const { data } = await supabase.from('settings').select('*').eq('complex_id', COMPLEX_ID).maybeSingle();
    setSettings(data as unknown as SettingsType | null);
  }, []);

  useEffect(() => {
    loadUnits();
    loadTowers();
    loadSettings();
  }, [loadUnits, loadTowers, loadSettings]);
```

- [ ] **Step 2: Eliminar el modal placeholder y el estado `sendModal` del padre**

Elimina la línea `const [sendModal, setSendModal] = useState(false);`
(línea 30).

Elimina por completo el bloque `{/* Send cobro modal */}` (líneas
338-352):

```tsx
      <Modal
        open={sendModal}
        onClose={() => setSendModal(false)}
        title="Enviar cuenta de cobro"
        subtitle="Se enviará por WhatsApp con link de pago"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSendModal(false)}>Cancelar</Button>
            <Button onClick={() => setSendModal(false)}><Send className="w-4 h-4" /> Enviar</Button>
          </>
        }
      >
        <p className="text-sm text-ink-600">Selecciona una unidad desde el directorio para generar y enviar la cuenta de cobro.</p>
      </Modal>
```

- [ ] **Step 3: Actualizar cómo se renderiza `UnitDetail`**

La línea:

```tsx
    return <UnitDetail unit={selectedUnit} onBack={() => { setSelectedUnit(null); onClearSelection?.(); }} onSendCobro={() => setSendModal(true)} />;
```

pasa a:

```tsx
    return (
      <UnitDetail
        unit={selectedUnit}
        settings={settings}
        onBack={() => { setSelectedUnit(null); onClearSelection?.(); }}
        onRefresh={() => openUnitDetail(selectedUnit.id)}
      />
    );
```

- [ ] **Step 4: Cambiar la firma de `UnitDetail` y quitar `onSendCobro`**

La firma actual (líneas 531-535):

```tsx
function UnitDetail({ unit, onBack, onSendCobro }: {
  unit: Unit & { tower: Tower; residents: Resident[]; vehicles: Vehicle[]; pets: Pet[]; invoices: Invoice[] };
  onBack: () => void;
  onSendCobro: () => void;
}) {
```

pasa a:

```tsx
function UnitDetail({ unit, settings, onBack, onRefresh }: {
  unit: Unit & { tower: Tower; residents: Resident[]; vehicles: Vehicle[]; pets: Pet[]; invoices: Invoice[] };
  settings: SettingsType | null;
  onBack: () => void;
  onRefresh: () => void;
}) {
```

- [ ] **Step 5: Agregar estado y cálculos del modal de cobro dentro de `UnitDetail`**

Justo después de la firma de la función (antes de `const owner = ...`),
agrega:

```ts
  const [costModal, setCostModal] = useState(false);
  const [costSending, setCostSending] = useState(false);
  const [costSent, setCostSent] = useState(false);
  const [payerPhone, setPayerPhone] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
```

Después de las líneas existentes `const owner = ...`, `const tenant = ...`,
`const otherResidents = ...`, `const sortedInvoices = ...`, `const
currentInvoice = ...`, `const isPazYSalvo = ...`, agrega:

```ts
  const payer = unit.payer_role === 'tenant' && tenant ? tenant : owner;
  const moraInterest = currentInvoice && currentInvoice.status === 'overdue' && settings
    ? calculateMoraInterest(Number(currentInvoice.balance), currentInvoice.due_date, settings.mora_rate_annual)
    : 0;
  const cobroAmount = currentInvoice ? Number(currentInvoice.balance) + moraInterest : 0;

  function openCostModal() {
    setPayerPhone(payer?.phone || '');
    setPayerEmail(payer?.email || '');
    setCostSent(false);
    setCostModal(true);
  }
```

- [ ] **Step 6: Importar `calculateMoraInterest`**

En el import de `src/lib/format.ts` (línea 9):

```ts
import { calculateMoraInterest, formatCOP, formatDate, initials, invoiceStatusMeta, monthName, paymentMethodLabel } from '@/lib/format';
```

- [ ] **Step 7: Reestructurar el header**

El bloque del header (líneas 551-574) pasa de:

```tsx
      <div className="card p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-accent-400 to-accent-600 flex items-center justify-center text-white text-xl font-bold">
              {unit.internal_id}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-ink-900">Apartamento {unit.internal_id}</h1>
              <p className="text-sm text-ink-500">{unit.tower?.name} · Piso {unit.floor} · {unit.area} m²</p>
              <div className="flex items-center gap-2 mt-2">
                {isPazYSalvo ? (
                  <Badge color="success" dot dotColor="bg-success-500">Paz y salvo</Badge>
                ) : currentInvoice?.status === 'overdue' ? (
                  <Badge color="danger" dot dotColor="bg-danger-500">En mora</Badge>
                ) : (
                  <Badge color="warning" dot dotColor="bg-warning-500">Saldo pendiente</Badge>
                )}
                <span className="text-xs text-ink-400">Coef. {unit.coefficient}</span>
              </div>
            </div>
          </div>
          <Button onClick={onSendCobro}><Send className="w-4 h-4" /> Generar cobro</Button>
        </div>
      </div>
```

a:

```tsx
      <div className="card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-accent-400 to-accent-600 flex items-center justify-center text-white text-xl font-bold">
              {unit.internal_id}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-ink-900">Apartamento {unit.internal_id}</h1>
              <p className="text-sm text-ink-500">{unit.tower?.name} · Piso {unit.floor} · {unit.area} m²</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {isPazYSalvo ? (
              <Badge color="success" dot dotColor="bg-success-500">Paz y salvo</Badge>
            ) : currentInvoice?.status === 'overdue' ? (
              <Badge color="danger" dot dotColor="bg-danger-500">En mora</Badge>
            ) : (
              <Badge color="warning" dot dotColor="bg-warning-500">Saldo pendiente</Badge>
            )}
            <span className="text-xs text-ink-400">Coef. {unit.coefficient}</span>
            <Button onClick={openCostModal} disabled={isPazYSalvo} title={isPazYSalvo ? 'No hay saldo pendiente' : undefined}>
              <Send className="w-4 h-4" /> Generar link de cobro
            </Button>
          </div>
        </div>
      </div>
```

- [ ] **Step 8: Agregar el modal "Generar link de cobro"**

Justo antes del `</div>` final de `UnitDetail` (después del bloque de
"Payment history" — ese bloque lo reemplaza la Tarea 3, así que por ahora
puede quedar donde está; el modal se agrega después de él, todavía dentro
del `<div className="space-y-5 max-w-5xl mx-auto animate-slide-up">`):

```tsx
      <Modal
        open={costModal}
        onClose={() => setCostModal(false)}
        title="Generar link de cobro"
        subtitle={payer ? `${payer.full_name} · ${unit.payer_role === 'tenant' ? 'Arrendatario' : 'Propietario'}` : undefined}
        footer={
          !payer ? (
            <Button variant="secondary" onClick={() => setCostModal(false)}>Cerrar</Button>
          ) : costSent ? (
            <Button onClick={() => setCostModal(false)}><CheckCircle2 className="w-4 h-4" /> Listo</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setCostModal(false)}>Cancelar</Button>
              <Button
                onClick={async () => { setCostSending(true); await new Promise((r) => setTimeout(r, 1200)); setCostSending(false); setCostSent(true); }}
                disabled={costSending}
              >
                {costSending ? 'Enviando...' : <><Send className="w-4 h-4" /> Enviar</>}
              </Button>
            </>
          )
        }
      >
        {!payer ? (
          <p className="text-sm text-ink-600">Esta unidad no tiene un residente registrado para generar el cobro.</p>
        ) : costSent ? (
          <div className="text-center py-6">
            <div className="w-14 h-14 rounded-full bg-success-100 flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-7 h-7 text-success-600" />
            </div>
            <p className="text-sm font-semibold text-ink-900">Link de cobro enviado</p>
            <p className="text-xs text-ink-500 mt-1">{payer.full_name} recibirá el link por WhatsApp</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="label">Nombre</label>
              <p className="text-sm font-medium text-ink-800 mt-1">{payer.full_name}</p>
            </div>
            <div>
              <label className="label">Teléfono</label>
              <input value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)} className="input" />
            </div>
            <div>
              <label className="label">Correo</label>
              <input value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} className="input" />
            </div>
            <div>
              <label className="label">Monto a cobrar</label>
              <p className="text-lg font-bold text-ink-900 tabular mt-1">{formatCOP(cobroAmount)}</p>
            </div>
          </div>
        )}
      </Modal>
```

- [ ] **Step 9: Verificar**

```bash
npm run typecheck
npx eslint src/pages/Directory.tsx
npm run build
```

Luego, con `npm run dev` corriendo, entra a Directorio → abre un
apartamento con saldo pendiente → confirma que el badge y "Coef." están
junto al botón renombrado "Generar link de cobro" → haz clic → confirma que
el modal muestra nombre/teléfono/correo/monto correctos → clic en Enviar →
confirma el estado "Enviado". Repite con un apartamento paz y salvo y
confirma que el botón está deshabilitado.

- [ ] **Step 10: Commit**

```bash
git add src/pages/Directory.tsx
git commit -m "Reposition unit status badge and add real cobro-link modal"
```

---

### Task 3: Tabs "Datos del inmueble" / "Historial de pagos" con paginación y Excel

**Files:**
- Modify: `src/pages/Directory.tsx`

**Interfaces:**
- Consumes: `UnitDetail` de la Tarea 2 (misma firma, sin cambios en props).
- Produce: `activeTab` state — la Tarea 4 coloca el botón "Editar" dentro
  del bloque `activeTab === 'info'` que esta tarea crea.

- [ ] **Step 1: Traer los ítems de cada factura en la consulta**

En `openUnitDetail` (línea 65-74), la consulta pasa de:

```ts
      .select('*, tower:towers(*), residents(*), vehicles(*), pets(*), invoices(*)')
```

a:

```ts
      .select('*, tower:towers(*), residents(*), vehicles(*), pets(*), invoices(*, items:invoice_items(*))')
```

Y el tipo de `selectedUnit` (línea 28) y el cast en `openUnitDetail` (línea
72) cambian su campo `invoices: Invoice[]` a `invoices: (Invoice &
{ items: InvoiceItem[] })[]`. Agrega `InvoiceItem` al import de tipos
(línea 8):

```ts
import type { Unit, Resident, Vehicle, Pet, Invoice, InvoiceItem, Payment, Tower, Settings as SettingsType } from '@/lib/types';
```

```ts
  const [selectedUnit, setSelectedUnit] = useState<(Unit & { tower: Tower; residents: Resident[]; vehicles: Vehicle[]; pets: Pet[]; invoices: (Invoice & { items: InvoiceItem[] })[] }) | null>(null);
```

```ts
    if (data) setSelectedUnit(data as unknown as (Unit & { tower: Tower; residents: Resident[]; vehicles: Vehicle[]; pets: Pet[]; invoices: (Invoice & { items: InvoiceItem[] })[] }) | null);
```

- [ ] **Step 2: Actualizar la firma de `UnitDetail` con el nuevo tipo de `invoices`**

```tsx
function UnitDetail({ unit, settings, onBack, onRefresh }: {
  unit: Unit & { tower: Tower; residents: Resident[]; vehicles: Vehicle[]; pets: Pet[]; invoices: (Invoice & { items: InvoiceItem[] })[] };
  settings: SettingsType | null;
  onBack: () => void;
  onRefresh: () => void;
}) {
```

- [ ] **Step 3: Agregar estado de tabs, paginación y helpers de cálculo**

Junto a los demás `useState` agregados en la Tarea 2, agrega:

```ts
  const [activeTab, setActiveTab] = useState<'info' | 'payments'>('info');
  const [pageSize, setPageSize] = useState(15);
  const [page, setPage] = useState(1);
```

Después de `const cobroAmount = ...` (de la Tarea 2), agrega:

```ts
  const totalPages = Math.max(1, Math.ceil(sortedInvoices.length / pageSize));
  const pagedInvoices = sortedInvoices.slice((page - 1) * pageSize, page * pageSize);

  function invoiceCuotaBase(inv: Invoice & { items: InvoiceItem[] }): number {
    return (inv.items || []).filter((i) => i.kind === 'ordinary').reduce((sum, i) => sum + Number(i.amount), 0);
  }

  function invoiceExtras(inv: Invoice & { items: InvoiceItem[] }): { total: number; concept: string | null } {
    const extraItems = (inv.items || []).filter((i) => i.kind !== 'ordinary');
    const total = extraItems.reduce((sum, i) => sum + Number(i.amount), 0);
    const concept = extraItems.length === 1 ? extraItems[0].concept : null;
    return { total, concept };
  }

  function downloadPaymentHistory() {
    const headers = ['Mes', 'Cuota Base', 'Extras y Multas', 'Descuento Pronto Pago', 'Intereses Mora', 'Total Cobrado', 'Pagado', 'Estado'];
    const rows = sortedInvoices.map((inv) => {
      const extras = invoiceExtras(inv);
      return [
        `${monthName(inv.period_month)} ${inv.period_year}`,
        invoiceCuotaBase(inv),
        extras.total,
        -Number(inv.discount_applied),
        Number(inv.interest_applied),
        Number(inv.total),
        Number(inv.amount_paid),
        invoiceStatusMeta(inv.status).label,
      ];
    });
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 2, 16) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Historial de pagos');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Historial_pagos_Apt${unit.internal_id}_${unit.tower?.name || ''}.xlsx`.replace(/\s+/g, '_');
    a.click();
    URL.revokeObjectURL(url);
  }
```

- [ ] **Step 4: Importar `XLSX` y los íconos nuevos**

Agrega al inicio del archivo (junto a los demás imports):

```ts
import * as XLSX from 'xlsx';
```

En el import de `lucide-react` (línea 2-6), agrega `Download`,
`ChevronLeft`, `ChevronRight`:

```ts
import {
  Building2, Search, User, Phone, Mail, CreditCard, Car, PawPrint,
  ChevronRight, ChevronLeft, Home, Users, ArrowLeft, Send, Link2, CheckCircle2,
  Upload, FileSpreadsheet, AlertCircle, Loader2, Download,
} from 'lucide-react';
```

- [ ] **Step 5: Envolver el contenido existente en el tab "info" y agregar los botones de tab**

Entre el cierre del `</div>` del header (fin del Step 7 de la Tarea 2) y el
bloque `{/* Residents */}` actual, agrega los botones de tab:

```tsx
      <div className="flex gap-2">
        <button
          onClick={() => setActiveTab('info')}
          className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${activeTab === 'info' ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-600 hover:bg-ink-50'}`}
        >
          Datos del inmueble
        </button>
        <button
          onClick={() => setActiveTab('payments')}
          className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${activeTab === 'payments' ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-600 hover:bg-ink-50'}`}
        >
          Historial de pagos
        </button>
      </div>
```

Después, envuelve TODO el contenido existente entre `{/* Residents */}` y
el cierre de `{/* Vehicles + Pets */}` (es decir, los bloques de residentes,
otros residentes, y vehículos/mascotas — todo menos el bloque `{/* Payment
history */}` que sigue) en una condición:

```tsx
      {activeTab === 'info' && (
        <>
          {/* Residents */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {owner && (
              <ResidentCard resident={owner} role="Propietario" roleColor="brand" description="Recibe avisos legales, asambleas y cuotas extraordinarias" />
            )}
            {tenant && (
              <ResidentCard resident={tenant} role="Arrendatario" roleColor="accent" description="Recibe notificaciones del día a día, reparaciones y multas" />
            )}
          </div>

          {/* Other residents */}
          {otherResidents.length > 0 && (
            <div className="card p-5">
              <h3 className="font-semibold text-ink-900 mb-3">Otros residentes</h3>
              <div className="space-y-2">
                {otherResidents.map((r) => (
                  <div key={r.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-ink-50">
                    <div className="w-8 h-8 rounded-lg bg-ink-100 flex items-center justify-center text-xs font-bold text-ink-600">{initials(r.full_name)}</div>
                    <span className="text-sm font-medium text-ink-700">{r.full_name}</span>
                    <span className="text-xs text-ink-400 ml-auto">{r.phone}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Vehicles + Pets */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="card p-5">
              <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2"><Car className="w-4 h-4 text-ink-400" /> Vehículos ({unit.vehicles.length})</h3>
              {unit.vehicles.length === 0 ? (
                <p className="text-sm text-ink-400">Sin vehículos registrados</p>
              ) : (
                <div className="space-y-2">
                  {unit.vehicles.map((v) => (
                    <div key={v.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-ink-50">
                      <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center">
                        <Car className="w-5 h-5 text-ink-500" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-ink-800">{v.brand} · {v.color}</p>
                        <p className="text-xs text-ink-400 font-mono">{v.plate}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="card p-5">
              <h3 className="font-semibold text-ink-900 mb-3 flex items-center gap-2"><PawPrint className="w-4 h-4 text-ink-400" /> Mascotas ({unit.pets.length})</h3>
              {unit.pets.length === 0 ? (
                <p className="text-sm text-ink-400">Sin mascotas registradas</p>
              ) : (
                <div className="space-y-2">
                  {unit.pets.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-ink-50">
                      <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center">
                        <PawPrint className="w-5 h-5 text-ink-500" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-ink-800">{p.name}</p>
                        <p className="text-xs text-ink-400">{p.breed}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
```

(Nota: el botón "Editar" de la Tarea 4 se agrega dentro de este mismo
bloque, justo antes de `{/* Residents */}` — esta tarea no lo incluye
todavía.)

- [ ] **Step 6: Reemplazar el bloque "Payment history" por el tab de historial**

El bloque actual (antiguas líneas 646-672, `{/* Payment history */}` con la
lista simple de facturas) se reemplaza por:

```tsx
      {activeTab === 'payments' && (
        <div className="card p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h3 className="font-semibold text-ink-900">Historial de pagos</h3>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-ink-500">
                Filas por página
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                  className="input !w-auto !py-1.5 text-xs"
                >
                  {[5, 15, 25, 35, 45, 50].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <Button variant="secondary" size="sm" onClick={downloadPaymentHistory} disabled={sortedInvoices.length === 0}>
                <Download className="w-4 h-4" /> Descargar Excel
              </Button>
            </div>
          </div>

          {sortedInvoices.length === 0 ? (
            <EmptyState title="Sin historial de pagos" />
          ) : (
            <>
              <div className="overflow-x-auto scrollbar-thin">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-ink-100">
                      <th className="text-left font-semibold text-ink-500 px-3 py-2">Mes</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Cuota Base</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Extras y Multas</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Descuento Pronto Pago</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Intereses Mora</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Total Cobrado</th>
                      <th className="text-right font-semibold text-ink-500 px-3 py-2">Pagado</th>
                      <th className="text-center font-semibold text-ink-500 px-3 py-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedInvoices.map((inv) => {
                      const meta = invoiceStatusMeta(inv.status);
                      const extras = invoiceExtras(inv);
                      return (
                        <tr key={inv.id} className="border-b border-ink-50">
                          <td className="px-3 py-2.5 text-ink-800 font-medium">{monthName(inv.period_month)} {inv.period_year}</td>
                          <td className="px-3 py-2.5 text-right tabular text-ink-700">{formatCOP(invoiceCuotaBase(inv))}</td>
                          <td className="px-3 py-2.5 text-right tabular text-ink-700">
                            {formatCOP(extras.total)}
                            {extras.concept && <span className="block text-[10px] text-ink-400">{extras.concept}</span>}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular text-success-600">{Number(inv.discount_applied) > 0 ? `-${formatCOP(inv.discount_applied)}` : formatCOP(0)}</td>
                          <td className="px-3 py-2.5 text-right tabular text-danger-600">{Number(inv.interest_applied) > 0 ? `+${formatCOP(inv.interest_applied)}` : formatCOP(0)}</td>
                          <td className="px-3 py-2.5 text-right tabular font-semibold text-ink-900">{formatCOP(inv.total)}</td>
                          <td className="px-3 py-2.5 text-right tabular text-ink-700">{formatCOP(inv.amount_paid)}</td>
                          <td className="px-3 py-2.5 text-center"><Badge color={meta.color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'}>{meta.label}</Badge></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {sortedInvoices.length > pageSize && (
                <div className="flex items-center justify-between mt-4 pt-3 border-t border-ink-100">
                  <p className="text-xs text-ink-400">Página {page} de {totalPages}</p>
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}><ChevronLeft className="w-4 h-4" /></Button>
                    <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}><ChevronRight className="w-4 h-4" /></Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
```

- [ ] **Step 7: Verificar**

```bash
npm run typecheck
npx eslint src/pages/Directory.tsx
npm run build
```

Con `npm run dev`: abre un apartamento con varias facturas → confirma que
"Datos del inmueble" muestra lo de siempre y "Historial de pagos" muestra
la tabla nueva con las 8 columnas → cambia el selector de filas por página
(5/15/25/35/45/50) y confirma que la tabla y la paginación se actualizan →
clic en "Descargar Excel" y confirma que se descarga un `.xlsx` con todas
las filas (no solo la página visible).

- [ ] **Step 8: Commit**

```bash
git add src/pages/Directory.tsx
git commit -m "Add paginated payment history tab with Excel export"
```

---

### Task 4: Editar inmueble (propietario, arrendatario, vehículos, mascotas)

**Files:**
- Modify: `src/pages/Directory.tsx`

**Interfaces:**
- Consumes: bloque `activeTab === 'info'` de la Tarea 3 (se agrega el botón
  "Editar" al inicio de ese bloque), `Unit.payer_role` de la Tarea 1.
- Produce: componente `EditUnitModal` nuevo, no consumido por ninguna otra
  tarea de este plan.

- [ ] **Step 1: Importar los íconos que faltan**

En el import de `lucide-react`, agrega `Pencil`, `Plus`, `Trash2`, `Check`:

```ts
import {
  Building2, Search, User, Phone, Mail, CreditCard, Car, PawPrint,
  ChevronRight, ChevronLeft, Home, Users, ArrowLeft, Send, Link2, CheckCircle2,
  Upload, FileSpreadsheet, AlertCircle, Loader2, Download, Pencil, Plus, Trash2, Check,
} from 'lucide-react';
```

- [ ] **Step 2: Definir los tipos del formulario de edición**

Justo antes de la declaración de `function UnitDetail(...)`, agrega:

```ts
type VehicleFormRow = { id?: string; plate: string; type: string; brand: string; color: string };
type PetFormRow = { id?: string; name: string; species: string; breed: string };

interface EditUnitFormResult {
  owner: { full_name: string; document_id: string; phone: string; email: string };
  hasTenant: boolean;
  tenant: { full_name: string; document_id: string; phone: string; email: string };
  payerRole: 'owner' | 'tenant';
  vehicles: VehicleFormRow[];
  pets: PetFormRow[];
}
```

- [ ] **Step 3: Agregar estado de edición y `saveUnitEdits` dentro de `UnitDetail`**

Junto a los demás `useState` de `UnitDetail`, agrega:

```ts
  const [editModal, setEditModal] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
```

Después de `downloadPaymentHistory` (definida en la Tarea 3), agrega:

```ts
  async function saveUnitEdits(result: EditUnitFormResult) {
    setEditSaving(true);
    setEditError('');
    try {
      if (owner) {
        await supabase.from('residents').update({
          full_name: result.owner.full_name,
          document_id: result.owner.document_id,
          phone: result.owner.phone,
          email: result.owner.email,
        }).eq('id', owner.id);
      } else {
        await supabase.from('residents').insert({
          unit_id: unit.id,
          role: 'owner',
          is_primary: true,
          ...result.owner,
        });
      }

      if (result.hasTenant) {
        if (tenant) {
          await supabase.from('residents').update({
            full_name: result.tenant.full_name,
            document_id: result.tenant.document_id,
            phone: result.tenant.phone,
            email: result.tenant.email,
          }).eq('id', tenant.id);
        } else {
          await supabase.from('residents').insert({
            unit_id: unit.id,
            role: 'tenant',
            is_primary: false,
            ...result.tenant,
          });
        }
      } else if (tenant) {
        await supabase.from('residents').delete().eq('id', tenant.id);
      }

      await supabase.from('units').update({ payer_role: result.hasTenant ? result.payerRole : 'owner' }).eq('id', unit.id);

      const existingVehicleIds = unit.vehicles.map((v) => v.id);
      const keptVehicleIds = new Set(result.vehicles.filter((v) => v.id).map((v) => v.id as string));
      const removedVehicleIds = existingVehicleIds.filter((id) => !keptVehicleIds.has(id));
      if (removedVehicleIds.length > 0) {
        await supabase.from('vehicles').delete().in('id', removedVehicleIds);
      }
      for (const v of result.vehicles) {
        if (v.id) {
          await supabase.from('vehicles').update({ plate: v.plate, type: v.type, brand: v.brand, color: v.color }).eq('id', v.id);
        } else {
          await supabase.from('vehicles').insert({ unit_id: unit.id, plate: v.plate, type: v.type, brand: v.brand, color: v.color });
        }
      }

      const existingPetIds = unit.pets.map((p) => p.id);
      const keptPetIds = new Set(result.pets.filter((p) => p.id).map((p) => p.id as string));
      const removedPetIds = existingPetIds.filter((id) => !keptPetIds.has(id));
      if (removedPetIds.length > 0) {
        await supabase.from('pets').delete().in('id', removedPetIds);
      }
      for (const p of result.pets) {
        if (p.id) {
          await supabase.from('pets').update({ name: p.name, species: p.species, breed: p.breed }).eq('id', p.id);
        } else {
          await supabase.from('pets').insert({ unit_id: unit.id, name: p.name, species: p.species, breed: p.breed });
        }
      }

      setEditModal(false);
      onRefresh();
    } catch {
      setEditError('No se pudo guardar. Intenta de nuevo.');
    } finally {
      setEditSaving(false);
    }
  }
```

- [ ] **Step 4: Agregar el botón "Editar" al tab "Datos del inmueble"**

Dentro del bloque `{activeTab === 'info' && (<> ... </>)}` de la Tarea 3,
justo antes del comentario `{/* Residents */}`, agrega:

```tsx
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={() => { setEditError(''); setEditModal(true); }}>
              <Pencil className="w-3.5 h-3.5" /> Editar
            </Button>
          </div>
```

- [ ] **Step 5: Renderizar `EditUnitModal`**

Justo después del modal `costModal` agregado en la Tarea 2 (todavía dentro
del `<div className="space-y-5 max-w-5xl mx-auto animate-slide-up">` que
envuelve todo `UnitDetail`), agrega:

```tsx
      <EditUnitModal
        unit={unit}
        open={editModal}
        saving={editSaving}
        error={editError}
        onClose={() => setEditModal(false)}
        onSave={saveUnitEdits}
      />
```

- [ ] **Step 6: Escribir el componente `EditUnitModal`**

Al final del archivo, después de la función `ResidentCard`, agrega:

```tsx
function EditUnitModal({ unit, open, saving, error, onClose, onSave }: {
  unit: Unit & { residents: Resident[]; vehicles: Vehicle[]; pets: Pet[] };
  open: boolean;
  saving: boolean;
  error: string;
  onClose: () => void;
  onSave: (result: EditUnitFormResult) => void;
}) {
  const [ownerName, setOwnerName] = useState('');
  const [ownerDoc, setOwnerDoc] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [hasTenant, setHasTenant] = useState(false);
  const [tenantName, setTenantName] = useState('');
  const [tenantDoc, setTenantDoc] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [payerRole, setPayerRole] = useState<'owner' | 'tenant'>('owner');
  const [vehicles, setVehicles] = useState<VehicleFormRow[]>([]);
  const [pets, setPets] = useState<PetFormRow[]>([]);

  useEffect(() => {
    if (!open) return;
    const owner = unit.residents.find((r) => r.role === 'owner' && r.is_primary);
    const tenant = unit.residents.find((r) => r.role === 'tenant');
    setOwnerName(owner?.full_name || '');
    setOwnerDoc(owner?.document_id || '');
    setOwnerPhone(owner?.phone || '');
    setOwnerEmail(owner?.email || '');
    setHasTenant(!!tenant);
    setTenantName(tenant?.full_name || '');
    setTenantDoc(tenant?.document_id || '');
    setTenantPhone(tenant?.phone || '');
    setTenantEmail(tenant?.email || '');
    setPayerRole(unit.payer_role || 'owner');
    setVehicles(unit.vehicles.map((v) => ({ id: v.id, plate: v.plate, type: v.type, brand: v.brand, color: v.color })));
    setPets(unit.pets.map((p) => ({ id: p.id, name: p.name, species: p.species, breed: p.breed })));
  }, [open, unit]);

  function updateVehicle(index: number, field: keyof VehicleFormRow, value: string) {
    setVehicles((prev) => prev.map((v, i) => (i === index ? { ...v, [field]: value } : v)));
  }
  function updatePet(index: number, field: keyof PetFormRow, value: string) {
    setPets((prev) => prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)));
  }

  const canSave = ownerName.trim().length > 0 && (!hasTenant || tenantName.trim().length > 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Editar inmueble"
      subtitle={`Apartamento ${unit.internal_id}`}
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button
            disabled={!canSave || saving}
            onClick={() => onSave({
              owner: { full_name: ownerName.trim(), document_id: ownerDoc.trim(), phone: ownerPhone.trim(), email: ownerEmail.trim() },
              hasTenant,
              tenant: { full_name: tenantName.trim(), document_id: tenantDoc.trim(), phone: tenantPhone.trim(), email: tenantEmail.trim() },
              payerRole,
              vehicles: vehicles.map((v) => ({ ...v, plate: v.plate.trim(), type: v.type.trim(), brand: v.brand.trim(), color: v.color.trim() })),
              pets: pets.map((p) => ({ ...p, name: p.name.trim(), species: p.species.trim(), breed: p.breed.trim() })),
            })}
          >
            {saving ? 'Guardando...' : <><Check className="w-4 h-4" /> Guardar cambios</>}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-danger-50 border border-danger-200">
            <AlertCircle className="w-4 h-4 text-danger-600" />
            <p className="text-sm text-danger-700">{error}</p>
          </div>
        )}

        <div>
          <h4 className="text-sm font-semibold text-ink-900 mb-3">Propietario</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="label">Nombre</label><input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="input" /></div>
            <div><label className="label">Cédula</label><input value={ownerDoc} onChange={(e) => setOwnerDoc(e.target.value)} className="input" /></div>
            <div><label className="label">Teléfono</label><input value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} className="input" /></div>
            <div><label className="label">Correo</label><input value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} className="input" /></div>
          </div>
        </div>

        <div>
          <label className="flex items-center gap-2.5 mb-3">
            <input type="checkbox" checked={hasTenant} onChange={(e) => setHasTenant(e.target.checked)} className="w-4 h-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500" />
            <span className="text-sm font-semibold text-ink-900">Esta unidad tiene arrendatario</span>
          </label>
          {hasTenant && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="label">Nombre</label><input value={tenantName} onChange={(e) => setTenantName(e.target.value)} className="input" /></div>
              <div><label className="label">Cédula</label><input value={tenantDoc} onChange={(e) => setTenantDoc(e.target.value)} className="input" /></div>
              <div><label className="label">Teléfono</label><input value={tenantPhone} onChange={(e) => setTenantPhone(e.target.value)} className="input" /></div>
              <div><label className="label">Correo</label><input value={tenantEmail} onChange={(e) => setTenantEmail(e.target.value)} className="input" /></div>
            </div>
          )}
        </div>

        <div>
          <label className="label">Responsable de pago</label>
          <select
            value={hasTenant ? payerRole : 'owner'}
            onChange={(e) => setPayerRole(e.target.value as 'owner' | 'tenant')}
            disabled={!hasTenant}
            className="input disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <option value="owner">Propietario</option>
            <option value="tenant">Arrendatario</option>
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-ink-900">Vehículos</h4>
            <Button variant="secondary" size="sm" onClick={() => setVehicles((prev) => [...prev, { plate: '', type: '', brand: '', color: '' }])}>
              <Plus className="w-3.5 h-3.5" /> Agregar vehículo
            </Button>
          </div>
          {vehicles.length === 0 ? (
            <p className="text-sm text-ink-400">Sin vehículos registrados</p>
          ) : (
            <div className="space-y-2">
              {vehicles.map((v, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2 items-center p-2.5 rounded-xl bg-ink-50">
                  <input value={v.plate} onChange={(e) => updateVehicle(i, 'plate', e.target.value)} placeholder="Placa" className="input !py-2 text-sm" />
                  <input value={v.type} onChange={(e) => updateVehicle(i, 'type', e.target.value)} placeholder="Tipo" className="input !py-2 text-sm" />
                  <input value={v.brand} onChange={(e) => updateVehicle(i, 'brand', e.target.value)} placeholder="Marca" className="input !py-2 text-sm" />
                  <input value={v.color} onChange={(e) => updateVehicle(i, 'color', e.target.value)} placeholder="Color" className="input !py-2 text-sm" />
                  <button onClick={() => setVehicles((prev) => prev.filter((_, idx) => idx !== i))} className="p-2 rounded-lg text-ink-400 hover:bg-danger-50 hover:text-danger-600 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-ink-900">Mascotas</h4>
            <Button variant="secondary" size="sm" onClick={() => setPets((prev) => [...prev, { name: '', species: '', breed: '' }])}>
              <Plus className="w-3.5 h-3.5" /> Agregar mascota
            </Button>
          </div>
          {pets.length === 0 ? (
            <p className="text-sm text-ink-400">Sin mascotas registradas</p>
          ) : (
            <div className="space-y-2">
              {pets.map((p, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center p-2.5 rounded-xl bg-ink-50">
                  <input value={p.name} onChange={(e) => updatePet(i, 'name', e.target.value)} placeholder="Nombre" className="input !py-2 text-sm" />
                  <input value={p.species} onChange={(e) => updatePet(i, 'species', e.target.value)} placeholder="Especie" className="input !py-2 text-sm" />
                  <input value={p.breed} onChange={(e) => updatePet(i, 'breed', e.target.value)} placeholder="Raza" className="input !py-2 text-sm" />
                  <button onClick={() => setPets((prev) => prev.filter((_, idx) => idx !== i))} className="p-2 rounded-lg text-ink-400 hover:bg-danger-50 hover:text-danger-600 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
```

- [ ] **Step 7: Verificar**

```bash
npm run typecheck
npx eslint src/pages/Directory.tsx
npm run build
```

Con `npm run dev`: abre un inmueble → tab "Datos del inmueble" → clic
"Editar" → confirma que el formulario viene prellenado con los datos
actuales → cambia el nombre del propietario, activa el toggle de
arrendatario y llena sus datos, cambia el responsable de pago a
"Arrendatario", agrega un vehículo y una mascota → Guardar cambios →
confirma que el modal cierra, los datos se reflejan de inmediato en la
página, y que "Generar link de cobro" ahora prellena los datos del
arrendatario. Recarga la página y confirma que todo persiste. Repite
quitando el arrendatario (desactivar el toggle) y confirma que desaparece
y que el responsable de pago vuelve a "Propietario" automáticamente.

- [ ] **Step 8: Commit**

```bash
git add src/pages/Directory.tsx
git commit -m "Add property editing for owner, tenant, vehicles, and pets"
```

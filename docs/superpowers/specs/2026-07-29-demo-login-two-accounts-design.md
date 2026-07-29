# Login demo con dos cuentas (con datos / vacía)

## Contexto

Livo es hoy una app single-tenant sin pantalla de login: `COMPLEX_ID` es una
constante fija en `src/lib/supabase.ts` y todas las páginas consultan
Supabase directamente contra ese único conjunto residencial.

La necesidad: poder mostrar dos experiencias distintas del producto sin tocar
la arquitectura single-tenant de fondo ni construir autenticación real:

- **Cuenta con datos** (`admin@livo.com` / `livo1234`): el conjunto ya
  existente, con torres, unidades, residentes, facturas, etc.
- **Cuenta vacía** (`admin1@livo.com` / `1234livo`): un conjunto nuevo sin
  ninguna fila cargada — ni siquiera `settings` — para ver cómo se siente
  configurar el producto desde cero, con persistencia real en Supabase.

Esto es explícitamente un **mecanismo de demo**, no el sistema de
autenticación definitivo del producto. El equipo de backend se encargará más
adelante de hacerlo robusto (Supabase Auth real, RLS por usuario, etc.) — así
quedó acordado con la usuaria.

## Alcance

Incluye:
- Pantalla de login con dos cuentas hardcodeadas.
- `COMPLEX_ID` dinámico según la cuenta que inicia sesión.
- Persistencia de sesión en `localStorage` (sobrevive a refrescar la página).
- Botón de cerrar sesión / cambiar de cuenta.
- Un segundo `complex_id` completamente vacío en Supabase (incluye
  `settings` vacío) para la cuenta demo sin datos.
- Ajustes puntuales en `Settings.tsx` y `Structure.tsx` para que no se rompan
  cuando `settings` no existe todavía.

Explícitamente fuera de alcance:
- Supabase Auth real, tabla de usuarios, o sesiones con JWT.
- Cambios a las políticas RLS (siguen siendo `USING (true)`, intencional).
- Un wizard de onboarding guiado. La cuenta vacía usa las pantallas ya
  existentes (Structure, Directory, Providers, Settings) como su flujo
  natural de configuración inicial.
- Endurecer la seguridad de las credenciales hardcodeadas (ver "Riesgos").

## Arquitectura

### `COMPLEX_ID` dinámico

`src/lib/supabase.ts` cambia `export const COMPLEX_ID` por
`export let COMPLEX_ID` más una función `setComplexId(id: string)`.

Como todas las páginas ya importan `COMPLEX_ID` como *named import* (binding
vivo de ES modules), reasignar el valor una sola vez al iniciar sesión hace
que cada página lea el valor correcto sin modificar los ~10 archivos de
páginas existentes. Es el cambio de menor superficie posible dado el patrón
actual del proyecto (sin Context, sin state manager).

### Cuentas demo

Archivo nuevo `src/lib/auth.ts`:

```ts
export interface DemoAccount {
  email: string;
  password: string;
  complexId: string;
  label: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { email: 'admin@livo.com',  password: 'livo1234', complexId: 'c1000000-0000-0000-0000-000000000001', label: 'Los Altos del Bosque' },
  { email: 'admin1@livo.com', password: '1234livo',  complexId: 'c2000000-0000-0000-0000-000000000002', label: 'Conjunto nuevo' },
];

export function findAccount(email: string, password: string): DemoAccount | null;
```

El primer `complexId` es el valor que hoy vive hardcodeado en
`src/lib/supabase.ts` (el conjunto con datos ya existente). El segundo es un
UUID nuevo fijo para el conjunto vacío, en el mismo estilo.

### Flujo de sesión

- `App.tsx` en el primer render lee `localStorage.getItem('livo_session')`
  (guarda el email de la cuenta activa).
- Si hay sesión guardada: busca la cuenta en `DEMO_ACCOUNTS`, llama
  `setComplexId(cuenta.complexId)` **antes** de montar `Layout`/páginas, y
  continúa como hoy.
- Si no hay sesión: renderiza `<Login onLogin={...} />` en vez de `<Layout>`.
  Ninguna página hace fetch todavía en este punto.
- Al loguear con éxito: `setComplexId`, `localStorage.setItem('livo_session', email)`,
  y se actualiza el estado de `App` para montar el resto de la app.
- `Layout.tsx` gana un botón "Cerrar sesión" (junto a Configuración o en el
  footer del sidebar) que llama un `onLogout` prop: limpia `localStorage`,
  resetea el estado de sesión en `App`, vuelve a mostrar `Login`.

### `src/components/Login.tsx` (nuevo)

Vive en `components/`, no en `pages/`: no es una de las rutas del tipo
`Page` de `Layout.tsx`, sino un gate de nivel superior que `App.tsx` renderiza
*en vez de* `Layout` mientras no hay sesión — mismo tipo de rol que
`Spotlight.tsx`, que tampoco es una página.

Formulario simple: correo + contraseña, validación contra `findAccount`,
mensaje de error si no coincide. Estética consistente con el resto de la app
(usa `.input`, `.btn-primary`, tipografía Plus Jakarta Sans, colores `brand`).
Sin registro, sin "olvidé mi contraseña" — son solo dos cuentas fijas.

## La cuenta vacía: ajustes necesarios

Revisé qué páginas usan `settings` (`Settings.tsx`, `Finance.tsx`,
`Structure.tsx`) y cuáles ya tienen manejo de estado vacío (`EmptyState` ya
existe en casi todas las páginas — buena noticia, poco que arreglar ahí).
Dos huecos reales si `settings` no existe para el complex_id vacío:

1. **`Settings.tsx`**: hoy el formulario completo está envuelto en
   `{settings && (...)}` — si no hay fila, la página no muestra nada, ni
   forma de crearla. Se agrega un estado "configurar por primera vez" con un
   formulario equivalente que hace `INSERT` (con `complex_id` actual) en vez
   de `UPDATE`.
2. **`Structure.tsx` → `savePattern`**: hace `if (!settings) return;` — si no
   existe la fila, el botón "Aplicar" del patrón de nomenclatura no hace
   nada. Se cambia para hacer `INSERT` si `settings` es `null` (dejando que
   las demás columnas tomen sus valores por defecto de la base de datos).

### Nueva migración: seed del complex vacío

Nuevo archivo `supabase/migrations/<timestamp>_livo_demo_empty_complex.sql`:

```sql
INSERT INTO complexes (id, name, city)
VALUES ('c2000000-0000-0000-0000-000000000002', 'Conjunto nuevo (demo)', 'Bogotá')
ON CONFLICT (id) DO NOTHING;
```

Deliberadamente **no** inserta fila en `settings` ni en ninguna otra tabla —
ese es justamente el punto de la cuenta vacía. Se aplica de la misma forma
manual que la migración de `providers` (pegar en el SQL Editor del
Dashboard), ya que Supabase CLI no está enlazado en este entorno.

## Riesgos / notas de seguridad

- Las credenciales viven en el bundle del frontend en texto plano —
  cualquiera que inspeccione el JS compilado las puede ver. Es aceptable
  para esta fase de demo (mismo nivel de "no-seguridad" que las políticas
  RLS `USING (true)` ya intencionales en el proyecto), pero **no debe
  usarse tal cual si en algún momento hay datos reales de residentes**.
- No hay expiración de sesión ni protección contra fuerza bruta — no
  aplica en este alcance porque no es un sistema de login real.

## Criterios de aceptación

- Al abrir la app sin sesión previa, se ve la pantalla de login (no el
  dashboard).
- Con `admin@livo.com` / `livo1234` se ve el conjunto existente con todos
  sus datos, igual que hoy.
- Con `admin1@livo.com` / `1234livo` se ve la app completamente vacía en
  todas las páginas (Dashboard, Directory, Finance, Structure, Providers,
  Settings), sin errores en consola.
- Desde la cuenta vacía se puede: crear una torre y una unidad (Structure),
  agregar un proveedor (Providers), y configurar `settings` por primera vez
  (Settings) — y esos datos persisten al refrescar la página o cerrar
  sesión y volver a entrar.
- Refrescar la página estando logueada mantiene la sesión (no vuelve al
  login).
- El botón "Cerrar sesión" regresa al login y permite entrar con la otra
  cuenta.

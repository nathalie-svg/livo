# Editar datos del conjunto y "Mi perfil" (nombre + contraseña)

## Contexto

Del reporte de QA de casos de uso (`docs/qa/2026-07-30-casos-de-uso-usuario-con-datos.md`),
dos huecos de bajo esfuerzo y alto impacto:

- **Caso 1:** la tarjeta "Datos del conjunto" en `Settings.tsx` (Nombre, NIT,
  Dirección, Ciudad, Administrador, WhatsApp) es de solo lectura — no hay
  forma de editarla.
- **Caso 8:** no existe ninguna pantalla de "mi perfil". El usuario no puede
  cambiar el nombre que se muestra en el sidebar ni su contraseña. La
  tarjeta "María C. Rodríguez / Administradora" en `Layout.tsx` es texto
  estático hardcodeado, igual para las dos cuentas demo.

Se acordó con la usuaria durante el brainstorming:

- La tarjeta de "Datos del conjunto" se vuelve **completamente editable**
  (los 6 campos que ya muestra hoy), con su propio botón de guardar, igual
  que ya funciona "Reglas financieras" en la misma página.
- El cambio de contraseña **sí debe tener efecto real** en el login de esa
  cuenta en ese navegador (no es solo cosmético), guardado en
  `localStorage` — consistente con que esto sigue siendo un mecanismo de
  demo (`docs/superpowers/specs/2026-07-29-demo-login-two-accounts-design.md`),
  no autenticación real.
- "Mi perfil" se abre **al hacer clic en el nombre** del usuario en la
  tarjeta inferior del sidebar (no se agrega un ítem nuevo al menú
  principal).

## Fuera de alcance

- Autenticación real (Supabase Auth, tabla de usuarios, JWT) — sigue sin
  existir; esto es una capa de override local sobre el mismo mecanismo de
  demo ya existente.
- Editar `admin_email` / `admin_phone` del conjunto — hoy no se muestran en
  la tarjeta y no se agregan ahora (no ampliar lo que ya existía).
- Editar el rol/subtítulo ("Administradora") en la tarjeta del sidebar — el
  caso de uso solo pide nombre y contraseña.
- Cualquier migración de Supabase — `complexes` ya tiene todas las columnas
  necesarias (`name`, `nit`, `address`, `city`, `admin_name`,
  `whatsapp_number`); esto es un cambio de aplicación, no de esquema.
- Un campo de "contraseña actual" para confirmar el cambio — son cuentas
  demo visibles en el código fuente, no aporta seguridad real pedirlo.

## Diseño

### 1. `Settings.tsx` — "Datos del conjunto" editable

Los 6 `InfoRow` de solo lectura se reemplazan por inputs controlados sobre
el mismo estado `complex` que ya existe, con su propio botón "Guardar
cambios" (estado `complexSaving`/`complexSaved`, independiente del que ya
usa la tarjeta de Reglas financieras). El componente `InfoRow` queda sin
uso y se elimina.

- **Cuenta con datos:** `saveComplex()` hace
  `supabase.from('complexes').update({ name, nit, address, city, admin_name, whatsapp_number }).eq('id', COMPLEX_ID)`.
  Solo se envían estas 6 columnas — `admin_email`/`admin_phone` no se tocan.
- **Cuenta demo vacía:** hoy `load()` hace `setComplex(null)` para
  `isLocalComplex(COMPLEX_ID)`, así que la tarjeta ni siquiera se muestra.
  Se agregan `localGetComplex()` / `localSaveComplex(patch)` a
  `src/lib/localData.ts`, siguiendo exactamente el mismo patrón que ya
  usan `localGetSettings()` / `localSaveSettings()`: se agrega `complex:
  Complex | null` a `LocalStore`, y `localGetComplex()` crea uno con
  campos vacíos (`''`) la primera vez — coherente con que esta cuenta es
  "un conjunto para configurar desde cero" (`CLAUDE.md`), no con datos de
  ejemplo precargados.

### 2. `src/lib/auth.ts` — overrides locales de nombre y contraseña

Se agrega una capa de override en `localStorage` (clave
`livo_profile_overrides`, un `Record<string, { displayName?: string;
password?: string }>` indexado por email), independiente de
`isLocalComplex` — aplica igual a `admin@livo.com` y `admin1@livo.com`,
porque es sobre el mecanismo de login, no sobre los datos del conjunto.

```ts
const DEFAULT_DISPLAY_NAMES: Record<string, string> = {
  'admin@livo.com': 'María C. Rodríguez',
  'admin1@livo.com': 'Administrador/a',
};

export function getDisplayName(email: string): string;
export function setDisplayName(email: string, displayName: string): void;
export function setPasswordOverride(email: string, password: string): void;
```

`findAccount(email, password)` cambia para comparar contra el override de
contraseña si existe, si no contra `account.password` (el valor
hardcodeado de siempre). `DEFAULT_DISPLAY_NAMES['admin@livo.com']`
preserva el nombre que ya se veía hoy — nadie pierde su nombre actual por
este cambio; `admin1@livo.com` pasa de mostrar (incorrectamente) el mismo
nombre que la otra cuenta a un placeholder neutro hasta que se edite.

### 3. Sidebar clickeable → nueva página `Profile`

- `Layout.tsx` gana una prop `displayName: string`. La tarjeta inferior
  (hoy un `<div>` con "MR" e "María C. Rodríguez" fijos) se convierte en un
  `<button onClick={() => onNavigate('profile')}>`, usando
  `initials(displayName)` y `{displayName}` en vez de los valores fijos.
  El subtítulo "Administradora" no cambia (fuera de alcance). Se resalta
  visualmente (mismo patrón `bg-brand-50` que ya usan los ítems activos
  del nav) cuando `current === 'profile'`.
- `'profile'` se agrega al union type `Page`. No se agrega a `navItems` —
  solo se llega ahí por la tarjeta del sidebar, tal como se pidió.
- `App.tsx` agrega estado `const [displayName, setDisplayNameState] =
  useState('')`, inicializado con `getDisplayName(session.email)` cuando
  cambia la sesión, se lo pasa a `Layout`, y renderiza
  `<Profile email={session.email} displayName={displayName} onDisplayNameChange={(name) => { setDisplayName(session.email, name); setDisplayNameState(name); }} />`
  cuando `page === 'profile'` — `setDisplayName` (de `auth.ts`, persiste en
  `localStorage`) y `setDisplayNameState` (el setter de React state, para
  que el sidebar se actualice sin recargar) son funciones distintas.

### 4. `src/pages/Profile.tsx` (nuevo)

Página nueva, mismo lenguaje visual que `Settings.tsx` (tarjetas `.card`,
`label`/`input`, botón con estado guardado):

- **Tarjeta "Cuenta":** correo (solo lectura, `email` prop), "Nombre para
  mostrar" (input controlado, valor inicial = `displayName` prop), botón
  "Guardar cambios" que llama `onDisplayNameChange(name.trim())` — no
  guarda si está vacío.
- **Tarjeta "Cambiar contraseña":** dos inputs `type="password"` (nueva,
  confirmar), validación en el cliente (no vacías, coinciden, mínimo 4
  caracteres) con un mensaje de error inline si falla, botón "Actualizar
  contraseña" que llama `setPasswordOverride(email, nueva)` y limpia los
  campos, mostrando "Actualizada" brevemente (mismo patrón de feedback que
  ya usa `Settings.tsx`).

## Criterios de aceptación

- En Configuración, los 6 campos de "Datos del conjunto" son editables y
  el botón "Guardar cambios" de esa tarjeta persiste el cambio: recargar
  la página lo mantiene (en ambas cuentas demo).
- En la cuenta vacía, "Datos del conjunto" ya no aparece en blanco/oculta
  — se puede llenar por primera vez y persiste en esa misma cuenta.
- Hacer clic en el nombre del sidebar navega a "Mi perfil".
- Cambiar el "nombre para mostrar" en Mi perfil actualiza de inmediato la
  tarjeta del sidebar (sin recargar la página) y persiste al recargar o
  cerrar sesión y volver a entrar con la misma cuenta.
- Cambiar la contraseña en Mi perfil hace que la próxima vez que se cierre
  sesión y se intente entrar, la contraseña antigua ya no funcione y la
  nueva sí. Esto se prueba en el mismo navegador — no es un requisito
  multi-dispositivo.
- La otra cuenta demo (la que no se editó) no se ve afectada por los
  cambios de nombre/contraseña de la primera — el override es por email.
- `Communications.tsx`, `Tickets.tsx`, `Directory.tsx`, `Finance.tsx`,
  `Structure.tsx`, `Providers.tsx`, `WhatsAppBot.tsx` y `Dashboard.tsx`
  quedan sin cambios.

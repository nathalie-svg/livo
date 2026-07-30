# Rediseño del perfil del inmueble (Directorio)

## Contexto

Del reporte de QA (`docs/qa/2026-07-30-casos-de-uso-usuario-con-datos.md`), el
perfil de un inmueble en Directorio (`UnitDetail` en `src/pages/Directory.tsx`)
tiene varios huecos: no se puede generar un cobro dirigido a un contacto real
(el modal de "Generar cobro" hoy es un placeholder genérico, sin datos de la
unidad seleccionada), el historial de pagos no es tabla paginada ni exportable,
y no existe forma de editar un inmueble ya creado (caso 9 del QA, 0% de
cobertura).

La usuaria pidió, a partir de dos capturas de la UI real:

1. Mover el badge de estado ("Paz y salvo" / "Saldo pendiente" / "En mora") y
   el coeficiente junto al botón de generar cobro, en vez de debajo del
   título.
2. Renombrar el botón "Generar cobro" a "Generar link de cobro".
3. Que ese botón abra un modal prellenado con teléfono y correo del
   responsable de pago (propietario o arrendatario, según quién pague la
   administración), el monto, y botones Enviar/Cancelar.
4. Dos tabs: "Datos del inmueble" e "Historial de pagos". El de historial
   lleva la tabla de pagos paginada (selector de filas por página) y
   descarga a Excel.
5. Una opción de "Editar inmueble" que permita cambiar propietario,
   arrendatario, vehículos y mascotas.

Se acordó explícitamente dejar en espera el "historial de cambios" (log de
quién editó qué) que se había planteado junto con el punto 5 — se implementa
todo lo demás de ese punto, sin el log.

## Fuera de alcance

- **Cuenta local (`admin1@livo.com`):** hoy no tiene modelo de datos para
  residentes/vehículos/mascotas/facturas (`src/lib/localData.ts` solo cubre
  torres y unidades). Este rediseño aplica solo a la cuenta con datos reales
  en Supabase (`admin@livo.com`); el Directorio de la cuenta local queda
  igual que está (vacío).
- **Historial de cambios** (quién editó qué campo y cuándo) — pospuesto,
  explícitamente fuera de esta iteración.
- **Envío real de WhatsApp/email** — el botón "Enviar" del modal de cobro
  sigue siendo visual, igual que el patrón ya existente en
  `Finance.tsx` (`SendCobroContent`, delay simulado + estado "Enviado"). No
  se agrega integración real.
- **Validación de capacidad, creación individual de inmuebles** — casos 4, 5
  y 7 del QA, no piden nada de esto.
- Migraciones de RLS o cambios al patrón `USING (true)` — el nuevo campo
  usa las mismas políticas permisivas ya existentes.

## Diseño

### 1. Header del inmueble

En `UnitDetail` (`Directory.tsx:551-574`), el `Badge` de estado y el texto
"Coef. X" se sacan del bloque bajo el título y se mueven a un grupo junto al
botón, a la derecha:

```
[avatar] Apartamento 402          [Badge estado] [Coef. 0.0035]  [Generar link de cobro]
         Torre A · Piso 4 · 75.5 m²
```

El botón se renombra de "Generar cobro" a **"Generar link de cobro"**. Si la
unidad está paz y salvo (`isPazYSalvo` — ya calculado hoy en el componente),
el botón queda deshabilitado (`disabled`, con `title="No hay saldo
pendiente"` para el tooltip nativo) — no tiene sentido generar un cobro de
$0.

### 2. Modal "Generar link de cobro"

Reemplaza el modal placeholder actual en `Directory.tsx:338-352` (hoy vive en
el componente padre `Directory` y siempre muestra el mismo texto genérico,
sin importar qué unidad esté seleccionada — es un stub). El nuevo modal se
renderiza dentro de `UnitDetail`, con acceso directo a `unit`.

**Quién es el responsable de pago:** se agrega la columna `payer_role` a
`units` (ver sección 5 — schema cambia). Si `payer_role === 'tenant'` y
existe un arrendatario, se usa ese residente; en cualquier otro caso
(`'owner'`, o `'tenant'` sin arrendatario cargado) se usa el propietario
principal.

Como el modal se mueve al componente `UnitDetail`, el estado `sendModal` del
componente padre `Directory` (`Directory.tsx:30`), el modal placeholder que
renderiza (`Directory.tsx:338-352`) y la prop `onSendCobro` que hoy recibe
`UnitDetail` (`Directory.tsx:239,531-535,572`) se eliminan por completo — no
quedan como código muerto.

**Contenido del modal:**
- Nombre del responsable — solo lectura.
- Teléfono y correo — inputs de texto editables, prellenados con los datos
  del residente, por si hay que corregirlos antes de enviar (no se guardan
  en el residente, solo se usan para este envío puntual).
- Monto — solo lectura, calculado igual que en Cartera:
  `Number(currentInvoice.balance) + calculateMoraInterest(Number(currentInvoice.balance), currentInvoice.due_date, settings.mora_rate_annual)`.
  Esto requiere cargar `settings` (tabla `settings`, ya usada en
  `Finance.tsx` y `Settings.tsx`) dentro de `Directory.tsx`, que hoy no la
  consulta.
- Footer: **Cancelar** (cierra sin acción) y **Enviar** — mismo patrón que
  `Finance.tsx:251-253`: estado `sending`, `await new Promise(r =>
  setTimeout(r, 1200))`, luego estado `sent` con botón "Listo". No hay
  llamada real a WhatsApp ni a ningún backend de mensajería.

Si la unidad no tiene ningún residente (caso extremo, no debería ocurrir con
datos reales pero el modal no debe romperse), el botón que abre el modal ya
está deshabilitado por falta de saldo/factura en la mayoría de esos casos;
si igual se diera, el modal muestra un texto simple: "Esta unidad no tiene
un residente registrado para generar el cobro." en vez de los campos.

### 3. Tabs "Datos del inmueble" / "Historial de pagos"

`UnitDetail` gana un estado `activeTab: 'info' | 'payments'` (default
`'info'`), con dos botones tipo tab bajo el header (mismo patrón visual de
pill/underline que ya usan los filtros de torre en el Directorio —
`bg-brand-600 text-white` para el activo, `border border-ink-200` para el
inactivo).

**Tab "Datos del inmueble":** todo el contenido que hoy ya existe entre las
líneas 576-644 de `Directory.tsx` (propietario, arrendatario, otros
residentes, vehículos, mascotas) se mueve sin cambios funcionales dentro de
este tab, más el nuevo botón "Editar" (sección 4).

**Tab "Historial de pagos":** reemplaza la sección actual de líneas
646-672. Es una tabla con las mismas columnas de la captura:

| Mes | Cuota Base | Extras y Multas | Descuento Pronto Pago | Intereses Mora | Total Cobrado | Pagado | Estado |

- **Mes:** `monthName(inv.period_month)` + `inv.period_year`.
- **Cuota Base:** suma de `items` con `kind === 'ordinary'`.
- **Extras y Multas:** suma de `items` con `kind` en
  `('extraordinary', 'fine', 'other')`. Si un ítem tiene descripción
  (`concept`), se muestra como texto secundario debajo del monto (igual
  patrón que la captura: "$30.000 / parqueadero visitantes"), solo cuando
  hay exactamente un ítem en ese grupo; con más de uno se omite el detalle
  para no saturar la celda.
- **Descuento Pronto Pago:** `inv.discount_applied` (negativo, en verde).
- **Intereses Mora:** `inv.interest_applied` — el valor **histórico
  guardado** en la factura, no el recalculado en vivo (`calculateMoraInterest`)
  que se usa en otras pantallas. Esto es intencional: una tabla de historial
  debe mostrar lo que realmente se cobró en su momento, no un valor que
  cambia retroactivamente si la tasa de mora cambia hoy (la salvedad que ya
  señaló el reporte de QA en el caso 13).
- **Total Cobrado:** `inv.total`.
- **Pagado:** `inv.amount_paid`.
- **Estado:** `Badge` con `invoiceStatusMeta(inv.status)`, igual que hoy.

Esto requiere que `openUnitDetail` (`Directory.tsx:65-74`) también traiga los
ítems de cada factura: la query pasa de `invoices(*)` a
`invoices(*, items:invoice_items(*))`.

**Paginación:** selector de "Filas por página" con las opciones **5, 15, 25,
35, 45, 50** (default 15). Estado `pageSize` y `page` (reinicia a `1` cuando
cambia `pageSize` o cuando se abre una unidad distinta). Controles
Anterior/Siguiente + indicador "Página X de Y". Si `sortedInvoices.length <=
pageSize`, no se muestran controles de paginación (evita ruido visual con
pocos registros).

**Descargar Excel:** botón junto al selector de filas por página, usa la
librería `xlsx` (ya es dependencia del proyecto, usada en
`src/lib/bulkUpload.ts`) para generar un `.xlsx` con las 8 columnas de la
tabla, sobre el listado **completo** (no solo la página visible), nombrado
`Historial_pagos_Apt{internal_id}_{tower.name}.xlsx`. Sigue el mismo patrón
de `downloadTemplate()` en `bulkUpload.ts` (crear worksheet → workbook →
`XLSX.write` → blob → link temporal → click → revoke).

### 4. Editar inmueble

Botón "Editar" (ícono lápiz) en el header del tab "Datos del inmueble", abre
un modal `size="xl"` (`EditUnitModal`) con:

- **Propietario:** nombre, cédula (`document_id`), teléfono, correo — todos
  editables, requeridos (no se puede guardar con nombre vacío).
- **Arrendatario:** un toggle "Esta unidad tiene arrendatario" (checkbox o
  switch). Si está activo, se muestran los mismos 4 campos que propietario.
  Si se desactiva y antes existía un arrendatario, al guardar se **elimina**
  ese registro de `residents`. Si se activa y no existía, al guardar se
  **inserta** uno nuevo (`role: 'tenant'`, `is_primary: false`).
- **Responsable de pago:** `<select>` con "Propietario" / "Arrendatario",
  solo habilitado cuando el toggle de arrendatario está activo (si no hay
  arrendatario, siempre es el propietario y el select se deshabilita
  mostrando "Propietario"). Escribe en `units.payer_role` al guardar.
- **Vehículos:** lista editable de filas (placa, tipo, marca, color) con
  botón "Agregar vehículo" que añade una fila vacía, y un ícono de eliminar
  (`X` o `Trash2`) por fila que la quita de la lista en memoria. Al guardar:
  las filas que ya tenían `id` y siguen presentes se actualizan
  (`update`), las que ya tenían `id` pero fueron eliminadas de la lista se
  borran (`delete`), las nuevas (sin `id`) se insertan (`insert`).
- **Mascotas:** mismo patrón que vehículos, con campos nombre, especie,
  raza.
- Footer: Cancelar / Guardar cambios (estado `saving`, deshabilita el botón
  mientras persiste).

**Persistencia:** todo se guarda contra Supabase al hacer clic en "Guardar
cambios" (no hay autoguardado por campo). Tras guardar exitosamente, se
vuelve a cargar el detalle de la unidad (`openUnitDetail(unit.id)`) para
reflejar los datos actualizados y cerrar el modal.

**Errores:** si alguna operación de Supabase falla, se muestra un banner rojo
inline dentro del modal (mismo patrón `bg-danger-50` / `text-danger-700` que
ya usa el modal de carga masiva) y el modal permanece abierto para reintentar
— no se pierde lo que el usuario ya había editado.

### 5. Cambio de esquema: `units.payer_role`

Nueva migración (`supabase/migrations/`, timestamp nuevo — nunca se edita
una migración existente):

```sql
alter table units
  add column payer_role text not null default 'owner'
  check (payer_role in ('owner', 'tenant'));
```

Se agrega `payer_role: 'owner' | 'tenant';` a la interfaz `Unit` en
`src/lib/types.ts`. Mismas políticas RLS permisivas ya existentes en la
tabla `units` — no se agrega ninguna política nueva.

## Criterios de aceptación

- En el perfil de un inmueble, el badge de estado y el coeficiente aparecen
  junto al botón "Generar link de cobro" (no bajo el título).
- El botón "Generar link de cobro" está deshabilitado cuando la unidad está
  paz y salvo, y habilitado en cualquier otro estado.
- Al hacer clic en "Generar link de cobro", el modal muestra el nombre,
  teléfono y correo del responsable de pago configurado para esa unidad
  (propietario por defecto, o arrendatario si así se configuró desde
  Editar), y el monto correcto del saldo pendiente + interés de mora
  vigente.
- Enviar desde ese modal simula el envío (delay + estado "Enviado") sin
  llamar a ningún servicio real; Cancelar cierra sin cambios.
- El perfil del inmueble tiene dos tabs funcionales: "Datos del inmueble" e
  "Historial de pagos", cada uno mostrando su contenido correspondiente.
- La tabla de historial de pagos muestra las 8 columnas especificadas, con
  el interés de mora histórico (no recalculado en vivo).
- El selector de filas por página ofrece exactamente 5/15/25/35/45/50,
  cambia la paginación en vivo, y "Descargar Excel" genera un archivo con
  el historial completo de esa unidad (no solo la página visible).
- Desde "Editar inmueble" se puede: corregir datos del propietario, agregar
  o quitar un arrendatario, cambiar quién es el responsable de pago,
  agregar/editar/eliminar vehículos y mascotas — y todo persiste al
  recargar la página.
- La cuenta local (`admin1@livo.com`) no se ve afectada por ningún cambio de
  este spec.
- No se implementa ningún historial de cambios de edición en esta
  iteración.

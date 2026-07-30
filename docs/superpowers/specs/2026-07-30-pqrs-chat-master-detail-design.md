# PQRS como bandeja tipo chat (master-detail)

## Contexto

`src/pages/Tickets.tsx` (ítem de sidebar "PQRS") hoy muestra: tarjetas de
conteo por categoría (Quejas/Preguntas/Solicitudes/Sugerencias), un buscador,
tabs de estado (Todos/Nuevos/En proceso/Resueltos), una lista de tarjetas en
columna única, y un modal de detalle con el mensaje y botones para cambiar
estado.

La usuaria compartió dos mockups (herramienta externa, no Bolt) con un layout
de bandeja tipo WhatsApp embebido en la plataforma: panel izquierdo con lista
de conversaciones (avatar, nombre, unidad, tiempo, badge de estado) y panel
derecho con el hilo de mensajes de la conversación seleccionada, más un input
de respuesta abajo. Se pidió llevar `Tickets.tsx` a esa estructura.

Alcance acordado con la usuaria durante el brainstorming:

- **No se toca** `Communications.tsx` ni el ítem de sidebar "Comunicados".
  No se crean tabs — el mockup mostraba una página con tabs "Bandeja de
  PQRS"/"Comunicados Masivos", pero eso queda fuera; solo se rediseña la
  página de PQRS existente.
- El modelo de datos (`Ticket` en `src/lib/types.ts`, tabla `tickets` en
  Supabase) no tiene tabla de mensajes/hilo — solo un campo `description`
  único. No se modifica el modelo ni Supabase: el hilo de chat es una
  construcción puramente visual en el frontend.
- Las respuestas que el admin escriba en el input del chat **no persisten**:
  viven en estado local del componente y se pierden al recargar o cambiar de
  ticket seleccionado. Encaja con la fase "UI-first con datos dummy" del
  proyecto (ver `CLAUDE.md`).
- Las tarjetas de categoría y los tabs de estado se **ocultan** (se quitan
  del render), porque en el contexto real de un chat no siempre se sabe de
  entrada si es queja/pregunta/sugerencia. Categoría y prioridad se siguen
  mostrando como badges dentro del panel de detalle, no como filtros arriba
  de la lista.

## Fuera de alcance

- Tabla de mensajes en Supabase / persistencia del hilo de conversación.
- Tabs "Bandeja de PQRS" / "Comunicados Masivos" o cualquier cambio a
  `Communications.tsx`.
- Cambios al sidebar (`Layout.tsx`) o a `App.tsx`.
- Soporte para la cuenta demo local (`isLocalComplex`) — `Tickets.tsx` no lo
  tiene hoy y no se agrega en este cambio (gap ya conocido, documentado en
  `CLAUDE.md`).
- Filtro por categoría/estado en algún otro punto de la UI (buscador de texto
  se mantiene, es lo único que sigue filtrando la lista).

## Diseño

### Layout general

Two-column master-detail dentro de `Tickets.tsx`, reemplazando la lista de
tarjetas + `Modal`:

- **Header de página**: se mantiene el h1 "Bandeja PQRS" +
  subtítulo actual, arriba de las dos columnas (no viene del mockup, pero
  sigue el patrón de encabezado que usan el resto de páginas del proyecto).
- **Panel izquierdo** (lista, ancho fijo tipo `w-full lg:w-80 xl:w-96`):
  - Encabezado "Solicitudes {n}" con el conteo del total filtrado.
  - Buscador (reutiliza el `input`/estado `search` ya existente).
  - Lista scrolleable de tickets. Cada fila:
    - Avatar circular con iniciales vía `initials()` de `@/lib/format`
      (mismo helper que usa `Directory.tsx`), `bg-ink-100 text-ink-600`.
    - Nombre (`submitted_by`), unidad (`Apt {unit.internal_id}` o "Sin
      unidad"), tiempo relativo (`timeAgo`).
    - Badge de estado (`ticketStatusMeta`) a la derecha.
    - Fila activa (ticket seleccionado) resaltada con `bg-brand-50` / borde
      izquierdo, similar al estilo `active` que ya usa `Layout.tsx` en el
      nav.
  - Se eliminan del render: las 4 tarjetas de categoría y los tabs de estado
    (Todos/Nuevos/En proceso/Resueltos). El estado `categoryFilter` /
    `statusFilter` y sus contadores derivados (`counts`) se eliminan del
    componente ya que dejan de tener UI que los use (evitar estado muerto).
  - `EmptyState` si la lista filtrada queda vacía (ya existe, se conserva).
- **Panel derecho** (detalle/chat, `flex-1`):
  - Si no hay ticket seleccionado: estado vacío centrado ("Selecciona una
    solicitud para ver la conversación", ícono `MessageSquare`), usando el
    mismo patrón visual que `EmptyState`.
  - Si hay ticket seleccionado:
    - Header: asunto (`subject`), remitente + unidad + fecha
      (`formatDateTime` o `timeAgo`, ya se usa `timeAgo` hoy), badges de
      categoría (`ticketCategoryMeta`) y prioridad (`priorityMeta`).
    - Selector de estado: `<select>` nativo estilado con `.input` (o un
      dropdown simple con las mismas 4 opciones que hoy tiene el grupo de
      botones: new/in_progress/resolved/closed), en la esquina superior
      derecha del panel. Al cambiar, sigue llamando al `updateStatus`
      existente (mismo `supabase.from('tickets').update(...)`) — no cambia
      la lógica de persistencia del estado, solo el control visual.
    - Hilo de mensajes: burbuja inicial a la izquierda (fondo blanco/borde)
      con el `description` del ticket, atribuida a `submitted_by`. Debajo,
      cualquier respuesta que el admin haya escrito en esta sesión aparece
      como burbuja a la derecha (`bg-brand-600 text-white`, como ya usa
      `WhatsAppBot.tsx` para sus burbujas salientes — reutilizar ese
      patrón).
    - Input de respuesta abajo: textarea/input de una línea + botón enviar
      (ícono `Send`, deshabilitado si está vacío). Al enviar: agrega un
      mensaje al array de estado local `replies` (keyed por ticket id, en
      memoria del componente `Tickets`), limpia el input. No llama a
      Supabase.
  - En mobile (`< lg`): el panel izquierdo ocupa el ancho completo; al
    seleccionar un ticket, el panel derecho se muestra a pantalla completa
    (el izquierdo se oculta) con un botón "volver" (`ChevronLeft`) en el
    header del detalle que limpia la selección. En `lg+` ambos paneles se
    ven simultáneamente como hoy lo hacen otros layouts de dos columnas del
    proyecto.

### Estado del componente (reemplaza el actual)

```ts
const [tickets, setTickets] = useState<(Ticket & { unit: Unit })[]>([]);
const [search, setSearch] = useState('');
const [selectedId, setSelectedId] = useState<string | null>(null);
const [replies, setReplies] = useState<Record<string, { text: string; at: string }[]>>({});
const [replyDraft, setReplyDraft] = useState('');
```

Se elimina `categoryFilter`, `statusFilter`, `counts`, y el estado `selected`
(objeto completo) se reemplaza por `selectedId` + derivar el ticket
seleccionado de `tickets` (evita desincronización cuando `updateStatus` muta
`tickets`).

### Qué no cambia

- `load()` sigue trayendo `tickets` de Supabase igual que hoy (mismo query,
  mismo filtro por `complex_id`).
- `updateStatus()` sigue siendo la misma función, solo cambia quién la
  invoca (un `<select onChange>` en vez de botones).
- `ticketCategoryMeta`, `priorityMeta`, `ticketStatusMeta`, `timeAgo` de
  `@/lib/format` se siguen usando tal cual.

## Criterios de aceptación

- La página "PQRS" ya no muestra tarjetas de categoría ni tabs de estado.
- Se ve una lista de conversaciones a la izquierda (avatar, nombre, unidad,
  tiempo, badge de estado) y, al seleccionar una, el detalle con el hilo de
  mensajes a la derecha.
- El buscador sigue filtrando la lista por asunto/descripción.
- Cambiar el estado desde el dropdown del panel derecho actualiza el badge
  en la lista y persiste en Supabase (recargar la página mantiene el nuevo
  estado).
- Escribir una respuesta y enviarla la muestra como burbuja en el hilo;
  recargar la página la hace desaparecer (no persiste — comportamiento
  esperado y documentado).
- En una ventana angosta (mobile), la lista y el detalle no se muestran
  encimados; se puede navegar entre ambos con un botón de volver.
- `Communications.tsx`, el sidebar y `App.tsx` quedan sin cambios.

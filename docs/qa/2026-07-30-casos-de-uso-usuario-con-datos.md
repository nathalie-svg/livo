# QA de casos de uso — Usuario con datos existentes

**Fecha:** 2026-07-30
**Cuenta probada:** `admin@livo.com` (Conjunto Los Altos del Bosque — cuenta con datos reales en Supabase)
**Método:** lectura de código (`Settings.tsx`, `Structure.tsx`, `Directory.tsx`, `Finance.tsx`) + navegación real en el navegador (Playwright) contra `npm run dev`, incluyendo intentos reales de crear/editar datos para confirmar el comportamiento, no solo lo que la UI sugiere.

## Resumen ejecutivo

De los 14 casos de uso, **6 no están soportados en absoluto** (0%), **1 está roto de forma crítica** (la UI sugiere que funciona pero no persiste el cambio correcto), y el resto tiene cobertura parcial. Los huecos más grandes están en **edición** en general: crear cosas funciona razonablemente bien (torres, comunicados, tickets), pero editar información ya creada — nombre del conjunto, nombre propio del usuario, cualquier dato de un inmueble individual (arrendatario, mascotas, vehículos) — casi no existe todavía en la UI.

El hallazgo más importante es un **bug real, no solo un hueco de alcance**: editar el nombre de una torre no actualiza la torre, crea una torre nueva duplicada. Se explica en el caso 3.

| # | Caso de uso | Cobertura | Estado |
|---|---|---|---|
| 1 | Modificar nombre del conjunto | 0% | ❌ No existe |
| 2 | Agregar torre nueva | 100% | ✅ Funciona bien |
| 3 | Editar nombre de una torre existente | 0%* | 🐛 Bug crítico |
| 4 | Crear inmueble individual (no masivo) en Directorio | ~15% | ❌ Casi no existe |
| 5 | Validación de capacidad por piso/torre | 0% | ❌ No existe |
| 6 | Propietario = arrendatario en la misma unidad | ~70% | ⚠️ No rompe, pero confunde |
| 7 | Definir vehículos+placas y mascotas+tipo al crear individual | 0% | ❌ No existe |
| 8 | Editar nombre propio y cambiar contraseña | 0% | ❌ No existe |
| 9 | Editar inmueble individual ya creado | 0% | ❌ No existe |
| 10 | Editar inmueble ya creado de forma masiva | ~40% | ⚠️ Parcial |
| 11 | Qué información hay en Cartera | 100% | ✅ Completo y bien organizado |
| 12 | Historial de pagos con fecha, monto, método | ~80% | ⚠️ Existe, pero repartido en 2 pantallas |
| 13 | Ver cobro extra por mora | ~85% | ✅ Bien, con una salvedad |
| 14 | Ver recaudado y a qué corresponde | ~55% | ⚠️ Parcial, sin desglose agregado |

*\*La UI aparenta soportarlo (modal "Editar torre" pre-llenado), pero al guardar crea una torre nueva en vez de modificar la existente — peor que no tener la función, porque engaña.*

---

## Detalle por caso de uso

### 1. Modificar el nombre del conjunto — 0%

**Dónde se probó:** Configuración → "Datos del conjunto".

La sección muestra Nombre, NIT, Dirección, Ciudad, Administrador y WhatsApp como texto plano (`InfoRow`), sin ningún input, botón de editar o modal. Es puramente de solo lectura.

**Qué falta:** cualquier forma de editar estos campos. Ni siquiera hay un ícono de lápiz que al menos prometa la función.

**Mejora sugerida:** agregar un modo de edición a esa tarjeta (mismo patrón que ya usa "Reglas financieras" justo debajo, que sí es un formulario funcional) — sería consistente con el resto de la página, que ya tiene el `save()` conectado a Supabase.

### 2. Agregar una torre nueva — 100%

**Dónde se probó:** Estructura → "Nueva torre".

Funciona bien: modal simple (nombre, número de pisos), aparece de inmediato en la lista con su conteo de unidades, y el patrón de nomenclatura se previsualiza en vivo. Buen ejemplo de flujo bien resuelto — feedback inmediato, sin pasos innecesarios.

### 3. Editar el nombre de una torre ya creada — Bug crítico

**Dónde se probó:** Estructura → ícono de lápiz sobre "Torre A" → cambiar nombre → Guardar.

**Esto es lo que encontré en vivo:** el modal se abre correctamente titulado "Editar torre", pre-llenado con "Torre A" y 8 pisos — visualmente parece una edición. Al guardar con el nuevo nombre, el sistema **crea una torre nueva** ("Torre A (renombrada QA)", 0 unidades) y dejó **la Torre A original intacta** (32 unidades, sin cambios). Pasé de 4 a 5 torres en el conjunto.

**Causa raíz (confirmada en el código):** en `src/pages/Structure.tsx`, el modal (`TowerModal`) llama `onSave(name.trim(), floors)` — nunca pasa el id de la torre que se está editando. La función `saveTower(name, floors, editingId)` en el componente padre recibe entonces `editingId` como `undefined` siempre, sin importar si el usuario abrió "Nueva torre" o el lápiz de una existente, y por eso siempre ejecuta un `insert` en vez de un `update`.

**Por qué importa más que un hueco normal:** el usuario ve un modal que dice "Editar torre", con los datos correctos precargados — todo indica que va a funcionar. El resultado real (duplicar en vez de corregir) es silencioso: no hay error, no hay aviso, solo aparece una torre nueva vacía en la lista. Es exactamente el escenario que describiste (Torre a → Torre A) y hoy termina en dos torres en vez de una corregida.

**Dejé sin limpiar** una torre de prueba ("Torre A (renombrada QA)", 0 unidades) en la cuenta con datos — no pude borrarla porque el sistema de permisos bloqueó la acción destructiva contra datos reales. Recomiendo borrarla manualmente desde Estructura antes de que alguien más la vea.

### 4. Crear un inmueble individual (no masivo) en Directorio — ~15%

**Dónde se probó:** Directorio de inmuebles.

Directorio solo ofrece "Carga masiva Excel" — no hay ningún botón para crear un inmueble uno por uno desde ahí. Lo más cercano que existe es Estructura → torre → "Agregar unidad", pero ese formulario solo pide identificador, piso y área — es decir, crea el apartamento físico vacío, sin propietario, arrendatario, vehículos ni mascotas. No hay ningún formulario en toda la app para capturar esos datos de forma individual.

**Qué falta:** un formulario de "crear inmueble completo" que, además de la unidad física, permita cargar al menos el propietario (nombre, cédula, teléfono, email).

### 5. Validación de capacidad por piso/torre — 0%

**Dónde se probó:** Torre A (8 pisos, 32 unidades — patrón de 4 por piso, ya completa) → "Agregar unidad" → creé la unidad "105" en el Piso 1, que ya tenía 101–104.

**Resultado:** se creó sin ninguna advertencia ni bloqueo. Revisando el modelo de datos, la torre solo guarda un número total de pisos (`floors`) — no existe ningún concepto de "unidades por piso" ni límite de capacidad en ningún lado del código. El sistema permite agregar unidades ilimitadas a cualquier piso o torre, sin importar cuántas ya tenga.

**Nota:** esto también significa que no hay forma de que el sistema "sepa" cuál es la capacidad esperada de una torre — sería una funcionalidad nueva, no un bug puntual.

**Dejé sin revertir** la unidad de prueba "105" en Torre A — no existe botón de eliminar unidades individuales en la UI actual, así que quedó como dato de prueba en la cuenta real.

### 6. Propietario = arrendatario en la misma unidad — ~70%, no rompe pero confunde

Un residente es un registro con un solo `role` ('owner' o 'tenant') — no hay forma de marcar "esta misma persona es ambas cosas" como un solo registro. Si se cargan dos filas (una de propietario, una de arrendatario) con el mismo nombre — hoy solo es posible vía la carga masiva de Excel, ya que la creación individual de residentes no existe (ver casos 4 y 9) — la UI **no se rompe**: simplemente muestra dos tarjetas lado a lado ("Propietario" y "Arrendatario") con el mismo nombre repetido, sin ningún indicador de que es la misma persona.

**Mejora sugerida:** si en algún momento se agrega creación/edición manual de residentes, valdría la pena poder marcar "el propietario también es el arrendatario" en vez de duplicar el registro.

### 7. Definir vehículos (con placa) y mascotas (con tipo) al crear individualmente — 0%

Como la creación individual de un inmueble no incluye ningún campo más allá de identificador/piso/área (caso 4), tampoco existe forma de capturar vehículos o mascotas en ese momento. Ni siquiera la carga masiva por Excel lo cubre del todo: la plantilla no tiene columnas para vehículos en absoluto, y para mascotas solo acepta un "Sí/No" — si es "Sí", el sistema inserta automáticamente una mascota genérica hardcodeada ("Mascota", especie "Perro", raza "Criollo"), sin poder indicar cantidad, nombre real ni tipo real.

### 8. Editar nombre propio y cambiar contraseña — 0%

No existe ninguna pantalla de "mi perfil" ni "mi cuenta". La tarjeta con "María C. Rodríguez / Administradora" en la parte inferior del sidebar es texto estático, no es un botón ni tiene ninguna acción asociada. El único lugar donde existe un campo de contraseña es la pantalla de login (autenticación demo hardcodeada), y no hay forma de cambiarla desde dentro de la app.

### 9. Editar un inmueble ya creado individualmente (arrendatario, mascotas, vehículos) — 0%

**Dónde se probó:** Directorio → Apartamento 402, Torre A.

Toda la vista de detalle de un inmueble (propietario, arrendatario, vehículos, mascotas, historial de pagos) es de solo lectura — confirmado navegando la página real, no hay ni un ícono de editar en ningún bloque. Para cambiar cualquier dato de un inmueble ya existente, hoy la única vía es la carga masiva de Excel (ver caso 10), y solo para una parte de los datos.

### 10. Editar un inmueble ya creado de forma masiva — ~40%

La carga masiva sí hace upsert: si la combinación Torre + Apartamento ya existe, actualiza nombre/teléfono/email del propietario y nombre/teléfono del arrendatario. Sin embargo:
- **No toca vehículos en absoluto** — la plantilla ni siquiera tiene esas columnas.
- **No actualiza ni agrega mascotas en una unidad ya existente** — la lógica que inserta la mascota genérica solo corre en la rama de "unidad nueva", nunca en la de "unidad existente".

Entonces la edición masiva cubre datos de residentes, pero no vehículos ni mascotas de unidades que ya tienen datos previos.

### 11. Qué tipo de información encuentra el usuario en Cartera — 100%, completo

Cartera está bien resuelto. Se puede ver:
- 4 KPIs arriba: Recaudado, Pendiente (con # de facturas), En mora (con # de facturas), Intereses de mora (con la tasa anual usada).
- Gráfico de tendencia de recaudo de los últimos 6 meses.
- Tabla de facturas filtrable por estado (Todas / Paz y salvo / Pendientes / En mora) y buscable por torre/apartamento, con periodo, fecha de vencimiento, total, saldo (+ interés si aplica) y estado.
- Al abrir el detalle de una factura: conceptos cobrados (ordinaria/extraordinaria/multa/otro), descuento por pronto pago si aplica, link de pago, y pagos ya registrados.

### 12. Historial de pagos con fecha, monto y método de pago — ~80%

Los tres datos existen, pero repartidos en dos pantallas distintas:
- **Directorio → detalle del inmueble → "Historial de pagos":** muestra fecha (mes/año, vencimiento) y monto (total, pagado) por periodo — pero **no el método de pago**.
- **Cartera → factura → "Pagos registrados":** ahí sí aparece el método (ej. "PSE") junto con fecha y monto — pero esta vista es por factura individual, no un historial consolidado de la unidad.

**Mejora sugerida:** que el historial de pagos del inmueble (Directorio) también muestre el método, para no tener que cruzar a Cartera y abrir factura por factura.

### 13. Ver si hubo cobro extra por mora — ~85%

Sí es visible: tanto en la tabla de Cartera (columna "Saldo" muestra "+$X int." en rojo cuando aplica) como en el detalle de la factura (línea separada "Intereses de mora" en el resumen). **Salvedad importante:** ese valor se calcula en vivo (`calculateMoraInterest`, con la fecha de hoy vs. la fecha de vencimiento), no es un cargo histórico guardado — es "cuánto interés hay ahora mismo", no necesariamente "cuánto se cobró efectivamente en tal fecha". Si la tasa de interés cambia en Configuración, el número mostrado en facturas antiguas cambiaría retroactivamente también, lo cual puede no ser lo esperado para efectos de auditoría.

### 14. Ver lo recaudado y a qué corresponde — ~55%

El KPI "Recaudado" y el gráfico de tendencia mensual dan el número agregado. Para saber "a qué corresponde", hay que abrir factura por factura y mirar su sección "Conceptos cobrados" (ordinaria/extraordinaria/multa/otro) — no existe ninguna vista que agregue esa composición a nivel de todo el conjunto o de un mes completo (ej. "de los $18.9M recaudados en julio, X% fue cuota ordinaria, Y% multas").

**Mejora sugerida:** un desglose por tipo de concepto en el KPI o el gráfico de "Tendencia de recaudo", ya que el dato de `kind` (ordinary/extraordinary/fine/other) ya existe por factura — es una agregación, no un dato nuevo que capturar.

---

## Lo que funciona bien (para no perder de vista al priorizar)

- **Crear** cosas nuevas está resuelto de forma sólida: torres, comunicados masivos, el nuevo diseño de PQRS tipo chat. El patrón de modal + feedback inmediato es consistente.
- **Cartera** como módulo de consulta (caso 11) es el más completo de los 14 casos — buena jerarquía visual, buenos estados vacíos, buen uso de badges de color.
- Los estados de "sin datos" (`EmptyState`) están bien resueltos en toda la app — no hay pantallas rotas cuando algo está vacío.
- La carga masiva de Excel (validación, preview de errores/advertencias antes de procesar, resumen de creados/actualizados) es un flujo bien pensado dentro de sus límites actuales.

## Prioridad sugerida de arreglos

1. **Bug de "editar torre" (caso 3)** — es el único que activamente engaña al usuario (aparenta funcionar, no funciona). Arreglo pequeño: pasar el id de la torre al callback `onSave`.
2. **Editar inmueble individual (caso 9)** — es el hueco más grande de uso diario para un administrador (corregir un nombre mal escrito, actualizar un vehículo).
3. **Editar nombre del conjunto y perfil propio (casos 1 y 8)** — bajo esfuerzo relativo, alto impacto en percepción de "esto es un producto terminado".
4. **Validación de capacidad (caso 5)** y **creación individual completa con vehículos/mascotas (casos 4 y 7)** — requieren más diseño de producto (¿qué pasa si la torre no tiene un número fijo de unidades por piso?), recomendable brainstormear antes de implementar.

## Nota sobre datos de prueba dejados en la cuenta real

Durante esta verificación, quedaron dos artefactos de prueba en la cuenta `admin@livo.com` que no pude revertir porque el sistema bloqueó las acciones destructivas contra datos reales sin confirmación explícita:
- Torre duplicada **"Torre A (renombrada QA)"** (0 unidades) — se puede borrar desde Estructura con el ícono de basura.
- Unidad **"105"** agregada a Torre A, Piso 1 — no hay forma de eliminarla desde la UI actual (no existe botón de eliminar unidad individual); requeriría borrarla directamente en Supabase si se quiere quitar.

# F11a — Calendarios (diseño)

Primera de las cuatro entregas de la F11. Requisitos: TL-01, TL-02, TL-09 y el tipo de propiedad «Fecha de calendario» (DB-02).

| Entrega | Qué trae |
|---|---|
| **F11a (este documento)** | Calendarios, pantalla «Calendario» con lunas, propiedad «Fecha» |
| F11b | Línea de tiempo del mundo: eventos, carriles, zoom, enlaces (TL-03..07, DB-09) |
| F11c | Partidas: inicio de campaña, fecha de cada grupo, «En tu partida…» (TL-08, TL-10..14, PG-08) |
| F11d | Misiones y diario de misiones (QST-01..06) |

## Para qué

La usuaria quiere ordenar la historia del mundo, seguir lo que hace cada partida, que los jugadores lo consulten y preparar misiones. Todo eso necesita primero fechas que se puedan escribir, leer y ordenar. Todavía no tiene un calendario inventado: la app trae uno de ejemplo editable. Se usa en PC y en celular.

## Objetivos

- El GM crea y edita uno o más calendarios por mundo.
- Todos los miembros ven una pantalla «Calendario» (grilla mensual) con las fases de las lunas.
- El GM puede marcar una luna como secreta; un jugador nunca la recibe.
- Las fichas y tablas pueden tener propiedades de tipo «Fecha».

## Fuera de alcance

Eventos, línea de tiempo, fecha actual de cada partida, misiones (F11b–d). Años bisiestos (T-01). Horas (T-02). Fecha en las entradas de diario (DIA-05). Mostrar un secreto de calendario a una sola partida. Buscar por fecha en el buscador.

## Enfoques

Hay uno solo razonable porque ya está decidido (TL-02, ADR del número de día): cada fecha se guarda como **número de día** entero y un motor puro en TypeScript la convierte a texto según el calendario.

- Guardar año/mes/día por separado: descartado, cambiar un mes rompería el orden y habría que migrar datos.
- Convertir también en SQL: descartado, duplica la lógica; la base solo necesita ordenar y comparar números.

## Motor puro `src/engines/calendar`

Sin red ni base de datos, probado con Vitest.

- `toDate(calendar, day)` → `{ year, month, dayOfMonth }`; `toDay(calendar, date)` → número. Ida y vuelta exacta, también con números negativos.
- `formatDate(calendar, day, precision)` → «12 de Brumal de 1203 E.H.», «Brumal de 1203 E.H.», «1203 E.H.».
- `weekdayOf(calendar, day)`; `moonPhase(moon, day)` → valor de 0 a 1 y uno de 8 nombres (nueva, creciente, cuarto creciente, gibosa creciente, llena, gibosa menguante, cuarto menguante, menguante).
- `monthGrid(calendar, year, month)` → casillas para dibujar el mes.
- `validateCalendar(config)` → errores en español.
- Años limitados a ±1 000 000 para no salir de los enteros seguros de JavaScript.

### Configuración de un calendario

- **Meses:** de 1 a 40, cada uno con nombre y de 1 a 200 días.
- **Días de la semana:** ninguno, o de 2 a 20 nombres.
- **Modo de semana** (casillero): `continuous` (sigue de largo) o `monthly` (cada mes arranca en el primer día).
- **Eras:** lista ordenada. Cada era tiene nombre, abreviatura y año en que empieza; la primera empieza en el año interno 1 y cada una vuelve a contar desde 1. Opcionalmente una era «anterior» que cuenta hacia atrás (el año interno 0 es el año 1 de esa era). Sin eras, los años se muestran tal cual (…, -1, 0, 1, …). Con eras pero sin era «anterior», los años 0 o menores se muestran como número con la abreviatura de la primera era («-5 E.H.»).
  - En el editor, cada era nueva pregunta «empieza en el año ___ de la era anterior».
- **Día de arranque** (`epoch_day`): qué número de día es el primer día del año interno 1. Por defecto 0. Sirve para que dos calendarios del mismo mundo coincidan (en el editor: «Este calendario empieza en el día equivalente a ___ del otro»).

## Datos

Migración nueva, posterior a las del PR 66.

- `calendars`: `id`, `world_id`, `name` (1–60), `epoch_day bigint`, `config jsonb` (meses, semana, eras), `is_default boolean` (uno solo por mundo), `created_at`, `updated_at`. Auditoría (`audit_row`).
- `calendar_moons`: `id`, `world_id`, `calendar_id`, `name`, `cycle_days` (2–1000), `offset_days`, `color` (de una lista fija), `secret boolean`, `position`. Máximo 6 por calendario. Auditoría.
  - Van en tabla aparte, y no dentro de `config` como decía DATA_MODEL, porque las reglas de la base filtran **filas**, no partes de un JSON.
- **RLS:** `calendars` la lee cualquier miembro del mundo; `calendar_moons` la leen los miembros solo si `secret = false`; escribir, solo el GM. `anon` nada.
- Guardado del calendario y sus lunas en una sola función transaccional (`security invoker`).
- La pantalla y las fichas leen calendarios y lunas con una función (`get_calendars(world, p_as_participation)`), no con una consulta directa: «ver como jugador» solo vale dentro de una función, y así tampoco muestra lunas secretas.

## Propiedad «Fecha»

- Tipo nuevo `date` en `property_type`.
- Configuración de la propiedad o columna: `calendar_id`, **siempre guardado** al crearla (el editor propone el predeterminado). Cambiar el predeterminado no toca propiedades existentes. En un mundo sin calendario no se puede crear una propiedad «Fecha»: el editor pide crear uno primero.
- Valor: `{ day: entero | null, precision: "year" | "month" | "day" }`. El calendario vive en la configuración, así cambiarlo no mueve fechas.
- Se muestra formateada en infobox, tablas, galerías, historial y en la revisión de solicitudes de conocimiento (la vista previa de página y el informe de sesión hoy no muestran propiedades). Respeta la visibilidad de la propiedad como cualquier otra.
- Editor del valor: era, año, mes (opcional) y día (opcional); la precisión sale de lo que se completa.
- Las tablas ordenan por número de día; las vacías al final. Se puede filtrar con «antes de» y «después de» eligiendo era y año.
- No entra en las fichas de partida ni en las fórmulas.
- No se puede borrar un calendario que use alguna propiedad, columna o plantilla. La regla deja pasar el borrado en cascada cuando se purga un mundo.
- Un punto de guardado viejo puede recuperar una propiedad que apunta a un calendario ya borrado: se muestra «Fecha (calendario borrado)» y el GM puede elegirle otro.

## Pantallas

**Calendario** (`/w/[slug]/calendario`, entrada nueva en la barra lateral, para todos):

```
Calendario: [Calendario de Eldoria ▾]        [Ir a fecha]
◀   Brumal · 1203 E.H.   ▶
Lunadía  Fuegodía  Aguadía  Vientodía  …
  1 ●       2         3         4
  8 ◐       9        10        11
```

- Cada día muestra un dibujo de la fase de cada luna visible; al tocar el día se abre el detalle (fecha completa y nombre de cada fase).
- En celular la grilla se mantiene si la semana tiene hasta 7 días; con semanas más largas o sin semana, se muestra como lista de días.
- Sin ningún calendario: el GM ve «Crear calendario»; el jugador, «Todavía no hay calendario».

**Editor** (en Ajustes del mundo, solo GM): lista de calendarios; crear (arranca con el ejemplo), editar, marcar como predeterminado, borrar. Muestra una vista previa de un mes mientras se edita. Si el calendario ya está en uso y cambian los meses, avisa: «Las fechas guardadas son números de día: se van a leer distinto».

**Ejemplo cargado:** 12 meses inventados de 30 días, semana de 7 que sigue de largo, dos lunas (una secreta), una era y su era anterior. El mundo de demostración (seed) trae uno.

## Pruebas

- Motor: ida y vuelta de miles de días, negativos, bordes de mes y de año, eras, fases.
- pgTAP: un jugador no lee lunas secretas ni escribe nada; otro mundo no ve nada; un solo predeterminado; no se borra un calendario en uso, pero purgar un mundo sigue funcionando.
- e2e: el GM crea un calendario, pone una fecha en una página, el jugador la ve y abre el calendario sin ver la luna secreta (canario: el nombre de la luna secreta no aparece en ninguna respuesta del jugador).

## Entrega

Guía `docs/guias/F11a-calendarios.md` con «Qué probar», docs actualizados (DATA_MODEL, PERMISSIONS, STRUCTURE, ROADMAP), PR, CI verde, respaldo, `db push` (después de que el PR 66 esté mergeado) y verificación en Vercel.

## Decisiones

Elegidas por la usuaria: cuatro entregas; pantalla para todos con lunas secretas; varias eras que vuelven a contar desde 1; modo de semana configurable; propiedad «Fecha» en esta entrega; PC y celular.

Decisiones mías (revisalas): lunas secretas son un sí o no para todo el mundo, no por partida; los jugadores ven todos los calendarios; los límites (40 meses, 6 lunas); un calendario en uso no se puede borrar; no se busca por fecha; un calendario predeterminado por mundo.

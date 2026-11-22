# Mazmorras 2b — Pincel de niebla y fichas de jugadores: plan de implementación

**Spec base:** `docs/superpowers/specs/2026-11-21-mazmorras-2-3-partida-y-jugadores-design.md`. Este plan **corrige** dos
cosas de ese spec tras el pedido de la persona usuaria (2026-11-22: «debe ser sencillo para el master ocultar salas,
pintar niebla o mostrar partes, y acomodar a los jugadores en el mapa»):

1. **La niebla pintada es de tres estados por casilla, no un bit.** Cada casilla del piso guarda `0` = sin pincelar
   (sigue a su sala: visible si la sala está revelada), `1` = **mostrada** a la fuerza, `2` = **tapada** a la fuerza.
   Así «Tapar» funciona también sobre una sala revelada (cosa que con «unión de bits» no se podía) y no hay que tocar
   las funciones de la 2a ni reescribir estados viejos. **Casilla visible para jugadores** =
   `cells[i]='1'` **o** (`cells[i]='0'` **y** la casilla está dentro de una sala con `revealed=true`). Sin fila de
   niebla en el piso = todo `0`.
2. **Fichas de jugadores** (nuevo): además de la ficha del grupo (2a), el GM pone una ficha por jugador de la partida
   (una por participación) en una casilla del piso y las arrastra. Los jugadores las verán en la etapa 3 (solo las que
   estén sobre casillas visibles).

Esta entrega es el **segundo PR** de tres. No toca nada de mapas (`maps*`, `map_fog*`). Los jugadores todavía no ven
nada (etapa 3): las tablas son solo GM.

**Stack/convenciones:** las de la 2a (ver `docs/guias/mazmorras-2a-estado-y-dirigir.md`, plan 2a). Patrón del pincel:
`src/lib/fog/{mask,history}.ts` y `src/components/maps/fog-*.ts(x)` (referencia, no se modifican).

## Global Constraints

- **No modificar** `maps`, `map_fog`, `map_fog_events` ni sus datos/funciones/disparadores. Nunca `supabase db reset`.
- Solo GM lee/escribe las tablas nuevas (`my_gm_world_ids()`); acciones solo con partida en curso y fuera de «Ver como…».
- TDD, vistas puras `*View` con `renderToStaticMarkup`, textos en `src/i18n/es.ts` (`dungeons.play…`), `pnpm.cmd`.
- Simplicidad para el GM: pocas herramientas, un toque o un arrastre, deshacer siempre a mano, ayuda de una línea.
- Un archivo de la pantalla no pasa de ~400 líneas: si `dungeon-screen.tsx` crece, extraer a hooks/componentes.

## Contrato compartido (todas las tareas lo respetan)

Base de datos (migración nueva `supabase/migrations/20261127120000_dungeon_fog_tokens.sql`):

- `dungeon_fog` — clave `(playthrough_id, floor_id)`; `world_id`, `dungeon_id` (con claves foráneas compuestas como
  `dungeon_room_states`), `cols int`, `rows int` (deben coincidir con el piso), `cells text` de largo exacto `cols*rows`
  con solo `0`/`1`/`2` (fila mayor primero: índice `row*cols+col`), `created_at`/`updated_at`, auditoría.
  Si cambia el ancho o alto del piso, el disparador **borra** su niebla de todas las partidas.
- `dungeon_tokens` — `id uuid`, `world_id`, `playthrough_id`, `dungeon_id`, `floor_id`, `participation_id uuid null`
  (clave compuesta con el mundo; único por `(playthrough_id, participation_id)` si no es nulo; al borrarse la
  participación se borra la ficha), `label text` 1–40, `col int`, `row int` (dentro del piso: lo exige un
  disparador), tope **40 fichas por (partida, mazmorra)**. Si el piso se achica, se borran las fichas que quedan fuera.
- Ambas: solo GM (RLS como las de la 2a), columnas padre inmutables, `updated_at`, auditoría, y **avisos**
  (`dungeon_events`) por el mismo disparador/función que usan las tablas de estado de la 2a.

TypeScript (`src/lib/dungeons/`):

- `fog.ts` — puro: `type FogCell = "0"|"1"|"2"`; `emptyFog(cols,rows): string`; `isValidFog(cells,cols,rows)`;
  `paintCells(cells,cols,rows,{shape:"brush"|"rect", mode:"show"|"hide", from:{col,row}, to:{col,row}, size:1|2|3})`
  devuelve texto nuevo; `clearFog`; `visibleGrid(cells|null, rooms, roomStates, cols, rows): boolean[]` (la fórmula de
  arriba; **es la única definición de «visible»**: la etapa 3 la reproduce en SQL y se prueban con los mismos casos);
  `isCellVisible(...)`.
- `fog-history.ts` — deshacer hasta 20 instantáneas del texto (como `src/lib/fog/history.ts`).
- `tokens.ts` — puro: `Token = { id, participationId: string|null, label, floorId, col, row }`,
  `tokenColor(index)` (paleta de 8 tokens del tema, estable por orden), `nextFreeCell(tokens, rooms, cols, rows, near?)`
  (dónde poner una ficha nueva: la sala del grupo, o la primera sala, o (0,0), sin pisar otra ficha),
  `clampToFloor`.
- `play-types.ts`: `PlayState` gana `fog: Record<string, { cols: number; rows: number; cells: string }>` (por piso) y
  `tokens: Record<string, Token>`; `EMPTY_PLAY_STATE` y todo lo que lo construye se actualizan.
- `play-schema.ts`: esquemas zod nuevos.

Servidor: `src/server/queries/dungeon-play.ts` (`getPlayState` devuelve también `fog` y `tokens`); acciones en
`src/server/actions/dungeon-play.ts` o archivo nuevo si pasa de ~400 líneas: `saveDungeonFog({worldSlug,floorId,cells})`
(valida largo/símbolos contra el tamaño real del piso; `cells` todo `0` borra la fila), `clearDungeonFog`,
`addToken({worldSlug,floorId,participationId|null,label,col,row})`, `moveToken({worldSlug,tokenId,floorId,col,row,
revealOnEnter})` (con `revealOnEnter` revela y marca visitada la sala de esa casilla en la misma operación atómica,
función SQL `dungeon_move_token` `security invoker` en la migración, como `dungeon_move_party`), `removeToken`.
Más una consulta `getPlaythroughRoster(worldId, playthroughId)`: participaciones activas con el nombre del personaje
(para la lista «Jugadores»).

## Tareas

### Tarea 1 — Migración y pgTAP (base de datos)
Migración del contrato + `supabase/tests/dungeon_fog_tokens.test.sql`: solo GM (Ana y Bruno `42501`/0 filas), cascadas
(borrar piso, mazmorra, partida, participación), claves compuestas (partida/mazmorra de otro mundo falla), largo y símbolos
de `cells`, tamaño igual al del piso, borrado al achicar el piso, fichas fuera del piso rechazadas y borradas al achicar,
tope de 40, una ficha por participación, avisos creados (sin datos), `dungeon_move_token` (revela + visita atómico; sala
sin revelar / sin sala; fuera del piso falla). Aplicar con `supabase migration up` (nunca `db reset`) y regenerar
`src/lib/database.types.ts` quedándose solo con las adiciones. **Antes de cualquier `db push` a producción: copia de
seguridad de datos** (lo hace quien coordina, no el implementador).

### Tarea 2 — Piezas puras (`fog.ts`, `fog-history.ts`, `tokens.ts`, esquemas, tipos)
TDD completo: pincel de 1/2/3 casillas redondo-cuadrado, recortado a los bordes; rectángulo en cualquier dirección de
arrastre; modos mostrar/tapar; `visibleGrid` con todos los casos (sala revelada sin pincel, sala revelada con casillas
tapadas, sala oculta con casillas mostradas, niebla `null`, casillas de pasillo); historial; `nextFreeCell`; colores.

### Tarea 3 — Consultas y acciones
Según el contrato. Tests con mocks como `dungeon-play.test.ts`. Reutilizar helpers (partida en curso, `.select("id")`,
errores traducidos, `refresh()`).

### Tarea 4 — Pantalla «Dirigir»: pincel y fichas
Rediseño pensado para que sea **sencillo**: la barra de herramientas pasa a **Sala · Pincel · Puertas · Pines ·
Jugadores · Grupo**.
- **Pincel:** un solo botón; al elegirlo aparece una fila con **Mostrar / Tapar**, **tamaño 1·2·3**, **Pincel /
  Rectángulo**, **Deshacer** y **Borrar pincel** (confirmar). Arrastrar sobre el plano pinta; se ve al instante y se
  guarda al soltar (un trazo = una escritura de `saveDungeonFog`), con estado optimista y vuelta atrás con aviso
  (`data-dungeon-error`). Con la herramienta activa el plano no se desplaza (`touch-action: none`).
- **Vista del GM:** el GM sigue viendo todo, y encima se marca qué ve el grupo: las casillas **no visibles** llevan un
  rayado tenue (reemplaza el rayado «sala no revelada» de la 2a: ahora sale de `visibleGrid`) y las **mostradas/tapadas
  por pincel** se distinguen con un borde suave; leyenda de una línea.
- **Jugadores:** al elegir la herramienta se abre el panel «Jugadores» con la lista de participaciones activas de la
  partida (nombre del personaje): **Poner** (o tocar una casilla del plano con el jugador elegido) crea la ficha en
  `nextFreeCell`; las fichas son círculos con las iniciales y el color de `tokenColor`; **arrastrar** una ficha a otra
  casilla la mueve (la casilla se calcula con el `cell` del plano); interruptor **«Revelar al entrar»** (el mismo de la
  ficha del grupo); botón **Quitar** por ficha; «Poner a todos» las pone juntas en la sala del grupo.
- «Todo visible» / «Todo oculto» del piso: reutilizar «Revelar piso»/«Ocultar piso» (salas) y agregar a «Ocultar piso»
  el borrado de la niebla pintada del piso (documentado).
- Móvil: el GM puede ver, no cambiar (como el editor).
- Hooks para e2e: `data-direct-tool="paint|reveal|door|pin|players|party"`, `data-paint-mode`, `data-paint-size`,
  `data-token`, `data-token-id`, `data-fog-cell` solo si hace falta.
- Hacer el pintado con `use-fog-paint.ts` (puntero → casillas → `fog.ts`) y `use-token-drag.ts`; vistas puras
  `fog-toolbar.tsx`, `token-panel.tsx`, capa SVG `fog-layer-marks.tsx`.

### Tarea 5 — Seed, e2e y documentación
Seed: niebla y 2–3 fichas para «Los Lobos» en «Cripta de prueba» (insertar a mano con psql en la base local, sin
resetear). e2e `e2e/dungeons-fog.spec.ts`: el GM pinta mostrar/tapar (también sobre una sala revelada), deshacer, borrar
pincel, pone y arrastra una ficha (con y sin «Revelar al entrar»), quita una ficha; Ana sigue sin ver nada (404). Guía
`docs/guias/mazmorras-2b-pincel-y-fichas.md` y actualización de ROADMAP/DATA_MODEL/PERMISSIONS/DESIGN/STRUCTURE/QUESTIONS.

## Revisión
Cada tarea: implementador Sonnet + revisor Sonnet fresco; Tareas 1 y 2 en paralelo (archivos disjuntos); al final,
revisión de la rama completa, arreglos, PR, CI y copia de seguridad de datos de mapas antes del `db push`.

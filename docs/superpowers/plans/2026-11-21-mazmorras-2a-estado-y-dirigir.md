# Mazmorras 2a — Estado por partida y pantalla «Dirigir»: plan de implementación

**Spec (autoridad):** `docs/superpowers/specs/2026-11-21-mazmorras-2-3-partida-y-jugadores-design.md` (secciones «Modelo de
datos» sin `dungeon_fog` —eso es 2b— y «Pantalla “Dirigir” del GM» sin el pincel). Esta entrega es el **primer PR** de tres.
No toca nada de mapas. Los jugadores todavía no ven nada (eso es la etapa 3): las tablas son solo GM.

**Stack/convenciones:** las de la etapa 1 (ver `docs/guias/mazmorras-1-editor.md`, `docs/superpowers/plans/2026-11-17-mazmorras-1-editor.md`
Global Constraints, y `common.md` de las reglas de entorno). Modelo de partida en curso y niebla de mapas: `src/server/queries/map-fog.ts`,
`src/server/actions/map-fog.ts`, `src/lib/fog/choose.ts`, `supabase/migrations/20261121120000_map_fog.sql`.

## Global Constraints

- **No modificar** `maps`, `map_fog`, `map_fog_events` ni sus datos, políticas, funciones o disparadores.
- Solo GM lee y escribe las tablas nuevas (RLS `my_gm_world_ids()`); un jugador o alguien de afuera no lee ni una fila.
- Todo cambio de estado se hace para **una partida concreta**: la partida en curso del GM (como la niebla de mapas). Sin partida en curso o con «Ver como…» → las acciones rechazan (`es.dice.errors.viewAs` / un texto nuevo «No hay una partida en curso.»).
- Textos en `src/i18n/es.ts`, sección `dungeons`; tokens del tema; textos del GM solo como texto.
- Vistas puras `*View` probadas con `renderToStaticMarkup`; TDD; `pnpm.cmd`; `supabase migration up`, nunca `db reset`.

## Tareas

### Tarea 1 — Tablas de estado, columna `player_visible`, avisos (pgTAP)

Migración `supabase/migrations/20261126120000_dungeon_play_state.sql` (la última existente es `20261125120000_combat_settings.sql`) y
`supabase/tests/dungeon_play_state.test.sql`. Crea `dungeon_room_states`, `dungeon_door_states`, `dungeon_pin_states`,
`dungeon_parties`, `dungeon_events`, y `dungeon_pins.player_visible`, con las reglas del spec (claves compuestas con mundo, cascadas,
auditoría, `updated_at`, solo GM, columnas padre inmutables como en la migración de la etapa 1, avisos creados por disparador en
las cuatro tablas de estado sin datos, barrido a la hora, publicación realtime solo de `dungeon_events`, la RLS de los avisos como
`map_fog_events`). Comprueba también que `dungeon_pins.player_visible` solo lo cambia el GM (ya lo cubre la RLS de la tabla). Tests: el GM
lee/escribe todo; Ana y Bruno no leen ni escriben nada (`42501`/0 filas) y no pueden leer filas de `dungeon_events` de otra partida pero
sí ven el aviso de la suya (sin datos); cascadas; una partida de otro mundo falla; no se duplica estado (clave); `dungeon_parties` una por
(partida, mazmorra); `player_visible` por defecto falso. Regenerar `src/lib/database.types.ts` con `pnpm.cmd db:types` y dejar solo los cambios esperados
(si el archivo cambia entero por formato, restaurar y quedarse con las adiciones).

### Tarea 2 — Consultas y acciones del servidor

`src/lib/dungeons/play-types.ts` (tipos del estado: `RoomState`, `DoorState`, `PinState`, `Party`, `PlayState`, `PlayContext`) y
`src/lib/dungeons/play-schema.ts` (zod). `src/server/queries/dungeon-play.ts`: `getPlayContext(worldCtx)` (la partida en curso del GM, o
`reason: "no-playthrough" | "view-as"`; reutiliza el mismo helper que la niebla de mapas, sin duplicar lógica) y
`getPlayState(worldId, dungeonId, playthroughId): Promise<PlayState>` (estados de salas, puertas, pines y grupo de esa mazmorra y partida).
`src/server/actions/dungeon-play.ts`: `setRoomState({ worldSlug, roomId, revealed?, visited? })`, `setDoorState({ worldSlug, doorId, state: "hidden"|"revealed"|"open" })`
(«hidden» borra la fila), `setPinResolved({ worldSlug, pinId, resolved })`, `setParty({ worldSlug, dungeonId, roomId|null, revealOnEnter })`
(con `revealOnEnter` revela y marca visitada la sala en la misma operación atómica; usa una función SQL `dungeon_move_party(...)` `security invoker` si hace falta atomicidad —si se agrega,
va en la migración de la Tarea 1—), `setFloorReveal({ worldSlug, floorId, mode: "all"|"none" })` (revelar/ocultar todas las salas del piso y sus
puertas), y extender `savePin` para aceptar `player_visible`. Todas: zod, solo GM, no «Ver como…», partida en curso obligatoria, `.select("id")` con fila vacía = fallo,
errores traducidos, `refresh()`. Tests con mocks como `dungeons.test.ts`.

### Tarea 3 — Modo «Dirigir» (pantalla del GM)

Modificar `dungeon-screen.tsx`/`tool-bar.tsx`/`dungeon-grid.tsx` y crear `play-toolbar.tsx`, `play-panel.tsx`, `use-play-tools.ts`, `use-play-run.ts` (o reutilizar `use-dungeon-run`). La pantalla
carga el `PlayState` (la página servidor lo pasa) y añade el modo «Dirigir» excluyente con «Editar» (visible solo en escritorio como el editor; en móvil el GM puede ver el estado
sin cambiarlo). `DungeonGridView` (pura) recibe props opcionales de estado para dibujar: salas reveladas (borde y relleno claro) y visitadas (marca), puertas abiertas/reveladas
(otro trazo), pines resueltos (tachados/atenuados), **ficha del grupo** (círculo con ícono sobre la sala) y un resaltado de «oculta para jugadores» (rayado tenue sobre lo no revelado);
sin las props se ve como hoy (el editor y el bloque no cambian). Herramientas: tocar sala = alternar revelada; tocar puerta = ciclar estado; tocar pin = alternar resuelto; arrastrar la ficha
del grupo a una sala (con interruptor «Revelar al entrar», activo por defecto); botones «Revelar piso», «Ocultar piso». Panel lateral con contadores
(«Reveladas 3/9 · Pines resueltos 2/7») y aviso «Elegí una partida en curso para dirigir» sin partida. Estado optimista con vuelta atrás y aviso (`data-dungeon-error`), igual que Task 6/7 de
la etapa 1. En el formulario de pin (modo Editar) agregar el interruptor «Visible para jugadores» (`data-pin-visible`). Hooks para e2e: `data-mode="direct"`, `data-direct-toggle`,
`data-direct-tool`, `data-room-revealed`, `data-party-token`. Vista previa «Ver como jugadores»: **no** en esta entrega (etapa 3).

### Tarea 4 — Seed, e2e y documentación

Seed: en la mazmorra «Cripta de prueba», estado para la partida «Los Lobos» (la de Ana): dos salas reveladas, una visitada, una puerta abierta, un pin resuelto, un pin `player_visible`, y el grupo en una sala; más
estado para la mazmorra canario (solo GM, sin que cambie lo que ve nadie todavía). Inserción local a mano con psql (no resetear). e2e `e2e/dungeons-play.spec.ts`: el GM entra a «Dirigir» (fijando la partida en curso
como los otros e2e), revela una sala, abre una puerta, resuelve un pin, mueve al grupo (con y sin «Revelar al entrar»), «Revelar piso»/«Ocultar piso», sin partida en curso (si es posible simular) ve el aviso; Ana
sigue sin ver nada de mazmorras (404) y el canario no cambia. Documentación: nueva guía `docs/guias/mazmorras-2-estado-y-dirigir.md` (qué hay, decisiones con su costo, qué probar a mano, pruebas, lo que queda) y actualizar
ROADMAP, DATA_MODEL, PERMISSIONS, DESIGN, STRUCTURE, QUESTIONS.

## Revisión

Cada tarea: implementador Sonnet + revisor Sonnet fresco; al final, revisión de la rama completa, arreglos y PR. Antes del `supabase db push`, copia de seguridad de los datos de mapas.

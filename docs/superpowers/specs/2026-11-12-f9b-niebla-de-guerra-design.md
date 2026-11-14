# F9b — Niebla de guerra

Fecha: 2026-11-12. Estado: implementada (PR 55, 2026-11-13).

Segunda mitad de la F9 (la primera, 9a Editor de imágenes, está en `docs/guias/F9a-editor-imagenes.md`). Requisitos: IMG-03 e
IMG-04. Reutiliza de la F5 el patrón de "aviso sin datos" del roll log (`roll_events` + `postgres_changes` filtrado por RLS), de la
F8b el visor Leaflet y el modo edición del GM, y de la 9a el patrón de remontar widgets imperativos bajo `Activity`.

## Objetivo

Que el GM tape un mapa con una **niebla** para **la partida en curso** y la vaya revelando con pincel o formas mientras el grupo
explora, y que los jugadores de **esa partida** vean cómo se abre, **en tiempo real**, sin recibir nunca la niebla de otra partida.
La niebla es **solo visual** (S-05, riesgo aceptado F-12): se dibuja en el navegador encima del mapa; quien sepa abrir DevTools
podría quitarla. No se intenta hacerla a prueba de trampas.

## Decisiones tomadas (con la persona usuaria, 2026-11-12)

- **Herramientas:** pincel redondo de tamaño ajustable (revela u oculta), rectángulo y elipse (arrastrando, revelan u ocultan),
  botones **«Revelar todo»** y **«Ocultar todo»**, y **deshacer**.
- **Inicio:** el GM **activa** la niebla por mapa y partida. Sin niebla activada, la partida ve el mapa entero como hoy. Al
  activarla en la partida en curso, todo empieza oculto. Se puede **desactivar** (se borra la niebla de esa partida en ese mapa).
- **Aspecto:** los jugadores ven **negro total** donde está oculto (los pines que quedan bajo la niebla tampoco se ven). El GM la ve
  **atenuada** para saber qué hay debajo, con un interruptor **«Ver como jugador»**.
- **Por partida:** una niebla por (mapa, partida); cada grupo explora zonas distintas.

## Decisiones técnicas (mías, a revisar)

- **Máscara como una grilla de bits de baja resolución**, no como lista de formas ni como imagen en Storage. El lado mayor tiene
  como máximo **512 celdas**; cada celda mide `cell = ceil(max(ancho, alto) / 512)` píxeles de la imagen del mapa. Cada celda es 1
  bit (1 = revelada). Una grilla de 512×512 pesa 32 KB y va como texto **base64** (≈ 44 KB) en una columna de la base. Ventajas:
  tamaño acotado sin importar cuántos trazos haga el GM, nada de Storage (ni archivos huérfanos), se actualiza entera en un
  `upsert`, y el borde suave sale de escalar la grilla con suavizado. Costo: la precisión es de una celda (≈ 16 px en un mapa de
  8 000 px); se acepta porque la niebla es un recurso de ambiente, no de precisión.
- **Aviso en tiempo real = tabla de avisos sin datos**, igual que el roll log (`roll_events`), en vez del `broadcast` que
  menciona STRUCTURE §5: ya está probado en el repo, la RLS decide qué aviso le llega a cada quien (un jugador de otra partida no
  recibe ni el aviso) y no depende de que el navegador del GM envíe nada. Tabla `map_fog_events` (`id`, `world_id`,
  `map_id`, `playthrough_id`, `created_at`) dentro de la publicación `supabase_realtime`, con un disparador sobre `map_fog` que
  inserta un aviso en cada alta, cambio o baja. **El aviso nunca lleva la máscara**: cada cliente vuelve a pedirla por una
  consulta sujeta a RLS. El disparador borra de paso los avisos de más de una hora. STRUCTURE §5 se corrige en la documentación.
- **Red de seguridad:** además del aviso, la niebla se vuelve a pedir al recuperar el foco de la pestaña y al reconectarse el canal.
- **Qué partida ve cada quien:** el GM edita la **partida en curso** de la barra superior (si no eligió ninguna, el panel de
  niebla lo dice y no hay herramientas). Un jugador ve la de su **participación activa** («Jugando como»); si no hay activa y solo
  una de sus partidas tiene niebla en ese mapa, esa; si hay varias y ninguna coincide, la más reciente. Si «Ver como…» está
  activo, el GM ve la niebla de la partida de esa participación, opaca y sin herramientas.
- **Dibujo:** una capa propia del visor Leaflet por encima de los pines, con un `<canvas>` del tamaño de la grilla pintado en negro
  (alfa 255 para jugadores, ≈ 0,55 para el GM) donde la celda está oculta, estirado sobre los límites de la imagen con suavizado
  y un desenfoque leve. Los **pines** cuyo centro cae en una celda oculta **no se dibujan** para los jugadores (se filtran en el
  cliente con la misma máscara; la posición sigue viajando al navegador, es parte del riesgo aceptado S-05). La capa deja pasar
  los clics.
- **Edición:** un modo **«Niebla»** junto a «Editar» (solo GM, solo escritorio). Mientras está activo el mapa no se arrastra: el
  puntero pinta. Cada trazo o forma modifica la máscara en memoria y la imagen se refresca en vivo; al soltar, se guarda con un
  `upsert` (con una espera corta para juntar trazos). **Deshacer**: instantáneas de la máscara en memoria (hasta 20 por sesión de
  edición).
- **Última escritura gana**; hay un solo GM por mundo.

## Modelo de datos

Una migración nueva.

**`map_fog`** — clave primaria `(map_id, playthrough_id)`:

- `world_id`; claves foráneas compuestas `(map_id, world_id)` → `maps (id, world_id)` y `(playthrough_id, world_id)` →
  `playthroughs (id, world_id)`, las dos `on delete cascade` (borrar el mapa o la partida borra su niebla).
- `cols`, `rows` (enteros entre 1 y 512), `cell` (entero entre 1 y 8 000), `mask` (texto base64).
- `updated_at`, `updated_by` (`auth.uid()` por defecto).
- Reglas en la base: la longitud de `mask` debe ser exactamente la de la grilla (`4 × ceil(ceil(cols × rows / 8) / 3)` caracteres) y
  solo caracteres base64; un disparador comprueba que `cols`/`rows`/`cell` correspondan al tamaño del mapa
  (`cols = ceil(width / cell)`, `rows = ceil(height / cell)`). `updated_at` se actualiza solo.

**`map_fog_events`** — avisos sin datos (ver arriba), alta solo por el disparador de `map_fog`.

## Permisos

- **`map_fog` lectura (RLS):** la fila es de una partida **propia** (`playthrough_id = any(my_playthrough_ids())`, W-10) **o** el
  usuario es GM del mundo, **y** el mapa es visible para quien pregunta (`exists` sobre `maps` bajo RLS). Un jugador de otra
  partida no recibe la máscara.
- **Escritura:** solo el GM del mundo (políticas y permisos por columna); no hay `update` de `world_id`, `map_id` ni
  `playthrough_id`.
- **`map_fog_events` lectura:** igual que `roll_events` (partidas propias o GM). Nadie escribe directo.
- **Acciones:** `setFog`, `enableFog`, `disableFog` comprueban GM y encadenan `.select(...)` (un `update`/`delete` denegado por RLS
  devuelve 0 filas y se trata como fallo). El servidor valida la máscara (Zod + `cols/rows/cell` contra el mapa).
- **Canario:** el seed suma una niebla de la partida *Arena* en un mapa visible con una máscara que es el base64 de
  `CANARIO-niebla-de-Arena` rellenado hasta el tamaño exacto; Ana (Lyra · Los Lobos) nunca la recibe, en ninguna respuesta.

## Pantallas y flujo

- **Mapa (jugador):** si hay niebla de su partida, el visor dibuja la capa negra y oculta los pines que quedan bajo ella; cuando el
  GM revela, el aviso llega y la niebla se actualiza sin recargar. Sin niebla, todo como hoy.
- **Mapa (GM, escritorio):** botón **«Niebla»** (junto a «Editar») abre un panel con: estado («Niebla activada para <partida en
  curso>» / «Activar niebla»), herramientas (pincel revelar, pincel ocultar, rectángulo, elipse), tamaño del pincel, «Revelar todo»,
  «Ocultar todo», «Deshacer», «Ver como jugador» y «Desactivar niebla» (con confirmación). Sin partida en curso, solo un mensaje.
- **Bloque «Mapa» en páginas (`map_embed`):** dibuja la niebla de la partida de quien mira, igual que el visor.
- **Textos** en `src/i18n/es.ts` (sección `maps.fog`), tokens del tema.

## Estructura de archivos (a precisar en el plan)

- `src/lib/fog/`: `mask.ts` (crear, empaquetar/desempaquetar base64, pincel, rectángulo, elipse, llenar, consultar celda,
  `pinsVisible`, `toRgba`), `history.ts` (instantáneas), `schema.ts` (Zod de la acción), `choose.ts` (qué partida ve cada quien).
- `supabase/migrations/…_map_fog.sql`, pruebas pgTAP `map_fog.test.sql`.
- `src/server/queries/map-fog.ts`, `src/server/actions/map-fog.ts`.
- `src/components/maps/fog-layer.tsx` (capa Leaflet), `fog-panel.tsx` (+ vista pura), `use-fog-live.ts` (suscripción a avisos),
  integración en `map-canvas.tsx`, `map-screen.tsx`, `map-embed.tsx`.

## Pruebas

- **Vitest:** máscara (empaquetado ida y vuelta, pincel en bordes, rectángulo y elipse recortados al mapa, llenar y vaciar, celda
  consultada por píxel, tamaño máximo), `pinsVisible`, historial (tope 20), esquema de la acción (longitud exacta, base64,
  `cols/rows` fuera de rango, tamaño contra el mapa), `choose` (participación activa, única con niebla, varias, ninguna), acciones
  con mocks (GM, 0 filas, no GM), vistas puras del panel.
- **pgTAP:** lectura (jugador de la partida sí, de otra partida no, mapa oculto no, GM sí), escritura solo GM, claves foráneas y
  cascadas (borrar mapa/partida), reglas de longitud y tamaño, disparador de avisos (alta, cambio y baja crean un aviso; el aviso
  no lleva la máscara; un jugador de otra partida no lo lee).
- **e2e:** el GM abre un mapa, activa la niebla, revela una zona con el pincel; Ana (Los Lobos) ve la niebla y no ve el pin
  tapado; el GM revela todo y Ana lo ve **sin recargar**; el GM la desactiva; Bruno (Arena) nunca recibe la niebla de Los Lobos y
  Ana nunca la de Arena (canario: el base64 de `CANARIO-niebla-de-Arena` no aparece en ninguna respuesta de Ana).

## Documentación

ROADMAP («Hecho 9b»), DATA_MODEL §3.9 (`map_fog` real, `map_fog_events`), PERMISSIONS (§3.5/§3.6, F-12, canario), DESIGN (niebla),
STRUCTURE (§5: aviso sin datos en vez de `broadcast`; carpetas), QUESTIONS (decisiones de hoy; M-05), y una guía
`docs/guias/F9b-niebla.md` con lo que probar a mano en Vercel y en el móvil.

## Límites y fuera de esta fase

- Niebla que se revela sola por el movimiento de personajes (fichas/«fichas en el mapa»); revelar a varias partidas a la vez;
  copiar la niebla de una partida a otra; capas de anotaciones vivas del mapa; edición de la niebla desde el móvil.
- Precisión mayor que una celda (≈ 16 px en un mapa de 8 000 px).
- Niebla a prueba de trampas (S-05).

## Riesgos

- **Tiempo real:** que el aviso llegue pero la consulta posterior falle o llegue vieja; mitigado con reconsulta al volver el foco y al
  reconectar, y con la última escritura gana.
- **Rendimiento en móviles:** la capa es una sola imagen de ≤ 512×512 estirada por Leaflet; se prueba a mano en Android.
- **Leaflet y `Activity`:** el visor ya se remonta con `key`; la capa de niebla vive dentro de él y se reconstruye con él.
- **Pines bajo la niebla:** su posición viaja al navegador (aceptado S-05), solo se dejan de dibujar.

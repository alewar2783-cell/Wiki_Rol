# STRUCTURE — Arquitectura y estructura del repositorio

> Cómo está construido el sistema. Las decisiones importantes se registran como **ADR** al final de este documento.
> Modelo de datos: [DATA_MODEL.md](DATA_MODEL.md) · Seguridad: [PERMISSIONS.md](PERMISSIONS.md).

---

## 1. Stack

| Capa | Tecnología | Motivo |
|---|---|---|
| Lenguaje | **TypeScript** (strict) | Tipos compartidos entre front, server y tipos generados de la BD. |
| Framework web | **Next.js** (App Router, React Server Components) | Pedido en la spec; layouts persistentes (reproductor de audio), SSR para lectura rápida. |
| Estilos | **Tailwind CSS** + **CSS custom properties** | Tailwind para la UI de la app; variables CSS para el tema de cada mundo. |
| Componentes UI | **Propios** con Tailwind, en `src/components/` (elementos nativos `button`/`a`; íconos Phosphor en `src/components/icons/`) | Sin librería de componentes: nada de shadcn ni Radix. |
| Editor de texto | **TipTap** (ProseMirror) dentro de cada bloque de texto | Marcas, menciones y nodos inline (botón de tirada) personalizados. Ver ADR-001. |
| Arrastrar y soltar | **Eventos nativos del navegador** (HTML5 drag y punteros) y `fractional-indexing` para las posiciones | Bloques, árbol lateral y mazmorras. No se usa dnd-kit. |
| Estado cliente | **Zustand** (`src/stores/`: audio y UI) y `useState`. Los datos del servidor llegan por Server Components y Server Actions | Sin TanStack Query. |
| Validación | **Zod** | En toda frontera: Server Actions, Route Handlers, JSON de bloques. |
| Backend | **Supabase** (plan gratuito): PostgreSQL, Auth (Google), Realtime, **Storage** (archivos) | Pedido en la spec. Todo en un solo servicio (A-11). Ver ADR-007. |
| Tablas | **Componente propio** con filas virtualizadas (`src/components/collections/use-virtual-rows.ts`) | Vista Tabla con miles de filas. No se usa TanStack. |
| Grafo | **Cytoscape.js** `3.35.0` + **cytoscape-fcose** `2.2.0` (F10a, versiones exactas; alternativa: Sigma.js si > 5 000 nodos) | Etiquetas en aristas, posiciones fijas, layouts de fuerza. Solo se cargan en el navegador (`import()` dinámico) y el lienzo se remonta bajo `Activity`. |
| Mapas | **Leaflet** con `CRS.Simple` (react-leaflet) | Mapas de imagen con zoom, capas y marcadores. |
| Editor de imagen | **Konva** `10.9.1` + **react-konva** `19.3.2` (F9a, ya instalados, versiones exactas) | Anotaciones, filtros y exportar a WebP. La niebla de guerra (9b) **no** los usa: se dibuja como una imagen de Leaflet sobre el mapa. Solo se cargan en el navegador, con `next/dynamic` y `ssr: false`. |
| Línea de tiempo | **Componente propio** (SVG + virtualización) | Ninguna librería soporta calendarios ficticios. Ver ADR-005. |
| Búsqueda | **PostgreSQL Full-Text Search** (`tsvector`, `unaccent`, `pg_trgm`) | Respeta RLS de forma natural. Ver ADR-004. |
| Tests | **Vitest** (unit), **Playwright** (e2e), **pgTAP** (RLS y funciones SQL) | |
| Paquetes | **pnpm** | |
| Hosting | **Vercel Hobby** (gratuito, solo uso no comercial), región São Paulo | Despliegue automático desde `main`. |

---

## 2. Vista general

```
┌────────────────────────── Navegador ──────────────────────────┐
│  Next.js (Client Components)                                  │
│  ┌──────────┐ ┌──────────────┐ ┌──────────┐ ┌──────────────┐  │
│  │ Editor   │ │ Vistas (tabla│ │ Mapas /  │ │ AudioPlayer  │  │
│  │ bloques  │ │ galería, TL) │ │ Imagen   │ │ (layout raíz)│  │
│  └────┬─────┘ └──────┬───────┘ └────┬─────┘ └──────────────┘  │
│       │ supabase-js (JWT del usuario)  │  Realtime (roll log,  │
│       │                                │  visibilidad, fichas) │
└───────┼────────────────────────────────┼──────────────────────┘
        │                                │
┌───────▼──────── Next.js server ────────▼──────────────────────┐
│  Server Components (lectura) · Server Actions (escritura)     │
│  Usa SIEMPRE el JWT del usuario → RLS se aplica               │
└───────┬───────────────────────────────────────────────────────┘
        │
┌───────▼──────────────────── Supabase ─────────────────────────┐
│  PostgreSQL + RLS (fuente única de permisos)                  │
│  RPCs: search(), graph(), roll_dice(), join_playthrough(), …     │
│  Realtime (postgres_changes filtrado por RLS + broadcast)     │
│  Storage (bucket privado, URLs firmadas tras comprobar RLS)   │
└───────────────────────────────────────────────────────────────┘
```

**Regla de oro:** el código de la app **nunca** usa la `service_role` key para leer datos en nombre de un usuario.
La app no usa ninguna clave de servidor: `SUPABASE_SERVICE_ROLE_KEY` está prohibida en `src/` (regla de ESLint) y no existe `src/server/admin/`. Lo que necesita permisos elevados se hace dentro de la base con funciones `SECURITY DEFINER` revisadas (ADR-006).

---

## 3. Estructura de carpetas

Lo que existe hoy (no hay `src/features/` ni `tests/`):

```
wiki-rol/
├── .github/workflows/     # ci.yml (CI) y respaldo.yml (respaldo diario + anti-pausa)
├── docs/                  # Esta documentación
├── e2e/                   # Playwright: *.spec.ts, canary.spec.ts y helpers.ts
├── public/                # Service worker (sw*.js); `sin-conexion/` y `piezas-mapa/` se generan al compilar
├── scripts/
│   ├── mapas/             # Herramienta de escritorio para dibujar mapas que se acercan, con un mundo inventado
│   ├── prueba-ia/         # Intenta todo lo prohibido con la llave de una IA
│   ├── sin-conexion/      # Compila la app sin conexión en un solo HTML (antes de `dev` y `build`)
│   ├── verificar/         # `pnpm verificar`: todas las pruebas locales
│   └── rendimiento/       # Supabase aparte y mediciones de rendimiento
├── supabase/
│   ├── config.toml
│   ├── migrations/        # SQL versionado: única forma de cambiar el esquema (120)
│   ├── seed.sql           # Mundo demo y cuentas de prueba (solo local)
│   └── tests/             # pgTAP (107 archivos)
└── src/
    ├── app/               # Rutas (App Router): auth, mundos, unirse, panel, w/[worldSlug]/…
    ├── components/        # Un directorio por dominio: editor, collections, character-sheet, maps, dungeons, graph, timeline, quests, calendar, combat, shell, …
    ├── engines/           # Lógica PURA, sin React ni Supabase: dice, formula, calendar, timeline, combat
    ├── lib/               # Lógica de cada dominio (cliente y servidor), sin React; `database.types.ts` es generado
    ├── server/            # Solo servidor
    │   ├── supabase.ts    # Cliente por petición, con las cookies del usuario
    │   ├── queries/       # Lecturas tipadas por dominio
    │   ├── actions/       # Server Actions (escrituras) con Zod
    │   └── storage/       # Único módulo que habla con Storage (URLs firmadas)
    ├── sin-conexion/      # La app que se abre sin internet: aparte de Next, comparte `engines` y `lib`
    ├── stores/            # Zustand globales (audio, UI)
    ├── i18n/              # Textos de interfaz: `es.ts` y, aparte, los de pantallas grandes (`dungeons.ts`, `combat.ts`…)
    ├── styles/            # Tokens del tema
    └── proxy.ts           # Antes `middleware` (Next 16): refresca la sesión
```

**Rutas de un mundo** (`src/app/w/[worldSlug]/`, en español): `p/[pageId]` (página), `menu`, `avisos` y `tiradas` (datos que se piden después de la página), `fichas`, `diario`, `sesiones`, `mapas`, `mapa`, `imagen`, `audio`, `grafo`, `calendario`, `linea`, `misiones`, `mazmorras`, `simulador`, `combate`, `bestiario`, `catalogo`, `solicitudes`, `herramientas`, `dados`, `auditoria`, `papelera`, `propuestas` y `ajustes`. Otras rutas raíz: `mundos`, `panel`, `unirse/[code]`, `sin-internet`, `auth`, `conectar-ia`, `oauth/consent`, `api/mcp` y `demo`.

**Capas** (convención, hoy sin vigilancia automática; ver «Pendiente» de [CODESTYLE.md](CODESTYLE.md)): `app` → `components` → `lib`/`engines`/`stores`; `components` y `app` llaman al servidor solo mediante `server/queries` y `server/actions`; `engines` no importa nada del proyecto. Hay dos cruces conocidos que la rompen.

### 3.1 Mazmorras (etapa 1): dónde está cada cosa

Función pedida el 2026-11-17 (fuera del ROADMAP original; ver [guía](guias/mazmorras-1-editor.md)). Solo el GM la ve.

| Qué | Dónde |
|---|---|
| Pantallas | `src/app/w/[worldSlug]/mazmorras/page.tsx` (lista) y `mazmorras/[dungeonId]/page.tsx` (la mazmorra, con `?piso=`) |
| Lógica pura (sin React ni Supabase) | `src/lib/dungeons/`: `types.ts` (listas cerradas y tipos), `limits.ts`, `geometry.ts`, `schema.ts` y `generate-input.ts` (zod), `generator.ts` (con semilla), `prng.ts` (números al azar con semilla, compartidos), `room-content.ts` y `content-tables.ts` (contenido y descripciones al azar de una sala, 1b: la lógica y las tablas de frases por separado), `editor.ts` (gestos) y `pin-draft.ts` (borrador del pin), cada uno con su `*.test.ts` al lado |
| Componentes | `src/components/dungeons/`: `dungeon-grid.tsx` (plano, vista pura), `room-sheet.tsx` (ficha), `dungeon-screen.tsx` (pantalla con estado), `tool-bar.tsx`, `use-room-drag.ts` y `use-door-pin-tools.ts` (gestos), `room-form.tsx`, `door-menu.tsx`, `pin-form.tsx`, `floor-settings.tsx`, `dungeon-settings.tsx`, `generate-dialog.tsx`, `room-generate-button.tsx` (botón «Generar contenido»), `dungeon-embed.tsx` (bloque), `dungeon-card.tsx`, `new-dungeon-form.tsx`, `floor-tabs.tsx`, `empty-dungeon.tsx`, `pin-icons.tsx`, `use-dungeon-run.ts` |
| Servidor | `src/server/queries/dungeons.ts` (`listDungeons`, `getDungeon`, `getFloorContent`) y `src/server/actions/dungeons.ts` (17 acciones del GM y `loadDungeonEmbed`; `generateRoomContent` es de 1b) |
| Bloque | tipo `dungeon_embed` en `src/lib/blocks/schema.ts` y `catalog.ts`, y su dibujo y selector en `src/components/editor/block-view.tsx` y `block-editor.tsx` |
| Menú | `dungeonsHref` en `src/components/shell/sidebar.tsx`, `app-shell.tsx` y `src/app/w/[worldSlug]/layout.tsx` (solo se pasa al GM sin «Ver como…») |
| Base | `supabase/migrations/20261123120000_dungeons.sql` (tablas, reglas, RLS, `replace_floor_content`), `20261123120100_dungeon_embed_gm_only.sql` (bloque solo del GM) y `20261124120000_dungeon_generated_content.sql` (1b: contenido en `replace_floor_content` y `replace_room_content`); tipos en `src/lib/database.types.ts` |
| Pruebas | Vitest junto al código; pgTAP `supabase/tests/dungeons.test.sql`, `dungeon_embed_blocks.test.sql` y `dungeon_generated_content.test.sql`; e2e `e2e/dungeons.spec.ts` y el canario en `e2e/canary.spec.ts`; datos en el final de `supabase/seed.sql` |
| Textos | `src/i18n/dungeons.ts`; `nav.dungeons` y `blocks.types.dungeon_embed` en `es.ts` |

**Etapa 2a (estado por partida y «Dirigir»;** ver [guía](guias/mazmorras-2a-estado-y-dirigir.md)**):**

| Qué | Dónde |
|---|---|
| Lógica pura | `src/lib/dungeons/play-types.ts` (tipos: `PlayState`, `RoomState`, `DoorState`, `PinState`, `Party`, `PlayContext`, `PlayInfo`), `play-schema.ts` (zod de las acciones), `play-view.ts` (aspecto de las puertas, ciclo de estados, contadores, dónde cae un punto del plano) y `play-optimistic.ts` (cambios optimistas por id con vuelta atrás), cada uno con su `*.test.ts` |
| Componentes | `src/components/dungeons/`: `play-toolbar.tsx` (herramientas de Dirigir), `play-panel.tsx` (panel lateral), `use-play-run.ts` (acciones optimistas) y `use-play-tools.ts` (herramienta elegida y arrastre de la ficha), `grid-marks.tsx` (puertas, pines, marcas de estado y ficha del grupo, sacados del plano), `zoom-bar.tsx`, `edit-extras.tsx` y `pin-editor-panel.tsx` (extraídos de `dungeon-screen.tsx`); `dungeon-grid.tsx`, `dungeon-screen.tsx`, `tool-bar.tsx` y `pin-form.tsx` se ampliaron |
| Servidor | `src/server/queries/dungeon-play.ts` (`getPlayContext`: la partida en curso del GM, o `no-playthrough` / `view-as`; `getPlayState`: el estado de una mazmorra en esa partida) y `src/server/actions/dungeon-play.ts` (`setRoomState`, `setDoorState`, `setPinResolved`, `setParty`, `setFloorReveal`); `savePin` acepta `player_visible` |
| Base | `supabase/migrations/20261126120000_dungeon_play_state.sql` (cuatro tablas de estado, `dungeon_events`, `player_visible`, `dungeon_move_party`); tipos en `src/lib/database.types.ts` |
| Pruebas | Vitest junto al código; pgTAP `supabase/tests/dungeon_play_state.test.sql`; e2e `e2e/dungeons-play.spec.ts`; el seed («Mazmorras, etapa 2a», al final de `supabase/seed.sql`) trae estado de ejemplo |
| Textos | `src/i18n/dungeons.ts` (`play`, `pinForm.playerVisible`) |

**Etapa 2b (pincel de niebla y fichas de jugadores;** ver [guía](guias/mazmorras-2b-pincel-y-fichas.md)**):**

| Qué | Dónde |
|---|---|
| Lógica pura | `src/lib/dungeons/fog.ts` (pintar con pincel o rectángulo, `visibleGrid`: la **única** definición de «casilla visible»), `fog-history.ts` (deshacer, hasta 20 pasos), `fog-edit.ts` (la niebla que se ve + cola de guardados con vuelta atrás), `fog-gesture.ts` (un trazo del puntero) y `fog-view.ts` (de casillas a tiras y bordes para dibujar poco), `tokens.ts` (tipo, color por orden y `nextFreeCell`), `token-plan.ts` (qué hace cada toque) y `token-view.ts` (iniciales, apilado, filas del panel, casilla de un punto); `play-types.ts` y `play-schema.ts` ganan `fog`, `tokens` y los esquemas de las acciones. Cada uno con su `*.test.ts` |
| Componentes | `src/components/dungeons/`: `fog-toolbar.tsx` (fila del pincel), `fog-layer-marks.tsx` (capa SVG de la niebla), `token-marks.tsx` (las fichas en el plano), `token-panel.tsx` (panel «Jugadores»), `direct-tools.tsx` (los botones de Dirigir y la fila del pincel), `use-fog-paint.ts` (puntero → casillas → guardado), `use-token-drag.ts` (arrastrar y tocar), `use-token-run.ts` (poner, mover y quitar fichas con vuelta atrás) y `use-direct-mode.ts` (junta todo lo de Dirigir para que `dungeon-screen.tsx` no pase de ~400 líneas) |
| Servidor | `src/server/actions/dungeon-tokens.ts` (`saveDungeonFog`, `clearDungeonFog`, `addToken`, `moveToken`, `removeToken`; las ayudas comunes con la 2a están en `dungeon-play-core.ts`) y `src/server/queries/dungeon-play.ts` (`getPlayState` trae también `fog` y `tokens`; `getPlaythroughRoster`: los jugadores activos de la partida, solo para la página del GM) |
| Base | `supabase/migrations/20261127120000_dungeon_fog_tokens.sql` (`dungeon_fog`, `dungeon_tokens`, disparadores, avisos, `dungeon_move_token`); tipos en `src/lib/database.types.ts` |
| Pruebas | Vitest junto al código; pgTAP `supabase/tests/dungeon_fog_tokens.test.sql`; e2e `e2e/dungeons-fog.spec.ts`; el seed («Mazmorras, etapa 2b», al final de `supabase/seed.sql`) trae niebla y fichas de ejemplo |
| Textos | `src/i18n/dungeons.ts` (`play.paint`, `play.players`, `play.tools`, `play.toolHints`) |

**Etapa 3 (vista para jugadores;** ver [guía](guias/mazmorras-3-vista-jugadores.md)**):**

| Qué | Dónde |
|---|---|
| Base | `supabase/migrations/20261128120000_dungeon_player_view.sql` (`get_player_dungeon`, `list_player_dungeons` y dos ayudantes internos); tipos en `src/lib/database.types.ts` |
| Lógica pura | `src/lib/dungeons/player-types.ts` (el JSON de la vista), `player-parse.ts` (zod), `player-view.ts` (`fitCell`: zoom que ajusta el plano a un recuadro), `player-live.ts` (pasos puros del tiempo real) |
| Servidor | `src/server/queries/dungeon-player.ts` (`getPlayerPlaythrough`, `getPlayerDungeon`, `listPlayerDungeons`: `ok` / `none` / `failed`) y `src/server/actions/dungeon-player.ts` (`fetchPlayerDungeon`: volver a pedir) |
| Pantallas | `src/app/w/[worldSlug]/mazmorras/page.tsx` y `…/[dungeonId]/page.tsx` (para un jugador o «Ver como…», la vista de jugador; para el GM, el editor); la entrada del menú en `src/components/shell/` |
| Componentes | `src/components/dungeons/`: `player-dungeon-view.tsx` (cliente: tiempo real + pantalla completa + zoom), `player-layout.tsx`, `player-grid.tsx`, `player-panel.tsx`, `player-floor-tabs.tsx`, `player-list.tsx`, `player-calc.ts`, `fullscreen-button.tsx`, `use-fullscreen.ts`, `use-element-size.ts`, `use-player-dungeon-live.ts` |
| Pruebas | Vitest junto al código; pgTAP `supabase/tests/dungeon_player_view.test.sql`; e2e `e2e/dungeons-player.spec.ts` (y ajustes en `dungeons*.spec.ts` y `canary.spec.ts`); el seed («Mazmorras, etapa 3», al final de `supabase/seed.sql`) lleva textos `CANARIO-mazmorra…` en lo que el jugador no ve |
| Textos | `src/i18n/dungeons.ts` (`player`) |

**Regla del proyecto que se cumplió acá:** cada pantalla con estado tiene una **vista pura** (`DungeonGridView`, `RoomSheetView`, `PinFormView`, `DungeonEmbedView`, `GenerateDialogView`, `PlayToolsView`, `PlayPanelView`…) que se prueba con `renderToStaticMarkup`, porque Vitest no trae una librería de DOM.

### 3.2 Simulador de combate (parte 1): dónde está cada cosa

Función pedida el 2026-11-18/19 (fuera del ROADMAP original; ver [guía](guias/SC-simulador-combate.md)). Solo el GM la ve.

| Qué | Dónde |
|---|---|
| Pantalla | `src/app/w/[worldSlug]/simulador/page.tsx` |
| Motor puro (sin React ni Supabase) | `src/engines/combat/`: `types.ts`, `rng.ts` (azar con semilla), `dice.ts`, `events.ts`, `odds.ts` (probabilidades exactas), `system.ts` (interfaz de «sistema» y `runFight`) y `rolleandou/` (`attack.ts`, `defenses.ts`, `fight.ts`, `ai.ts`), cada uno con su `*.test.ts` al lado |
| Lógica pura de la app | `src/lib/combat/`: `log-text.ts` (registro y resumen en español), `from-sheet.ts` (ficha → combatiente) y `stat-map.ts` (claves por defecto del mapa de stats) |
| Componentes | `src/components/combat/`: `simulator.tsx` (estado), `setup-view.tsx`, `quick-enemy-form.tsx`, `combatant-editor.tsx`, `run-view.tsx`, `log-view.tsx`, `setup-state.ts` y `run-state.ts`; y `src/components/settings/combat-settings.tsx` (Ajustes → Combate) |
| Servidor | `src/server/queries/combat.ts` (`getWorldCombatSettings`, `getCombatRoster`) y `src/server/actions/combat.ts` (`setCombatSettings`, `loadCombatant`) |
| Menú | la entrada «Simulador» en `src/components/shell/sidebar.tsx`, `app-shell.tsx` y `src/app/w/[worldSlug]/layout.tsx` (solo se muestra al GM sin «Ver como…» y con un sistema elegido) |
| Base | `supabase/migrations/20261125120000_combat_settings.sql` (`worlds.combat_system`, `worlds.combat_stat_map` y `set_world_combat_settings`); tipos en `src/lib/database.types.ts` |
| Pruebas | Vitest junto al código (los motores exigen cobertura ≥ 95 %); pgTAP `supabase/tests/combat_settings.test.sql`; e2e `e2e/combat.spec.ts` |
| Textos | `src/i18n/combat.ts`; `nav.simulator` en `es.ts` |

### 3.3 Bestiario por piezas: dónde está cada cosa

| Qué | Dónde |
|---|---|
| Pantalla | `src/app/w/[worldSlug]/bestiario/page.tsx` (solo GM; las partes van en `?v=`) |
| Lógica pura | `src/lib/bestiary/`: `calc.ts` (la cuenta y el nombre), `difficulty.ts`, `recipe.ts`, `read-text.ts` (leer «esqueleto gigante armadura de oro»), `search.ts`, `gallery.ts`, `form.ts`, `placement.ts` (criatura → mini-ficha), `combatant.ts` (criatura → Simulador), `trial.ts` y `trial-worker.ts` («Probar 10 peleas», en otro hilo), `schema.ts` (Zod), `factory.ts` y `factory-base.json` |
| Componentes | `src/components/bestiary/`: `store.tsx` (estado), `gallery-view`, `builder-view`, `result-panel`, `saved-view`, `pieces-view`, `piece-editor`, `dialogs` |
| Servidor | `src/server/queries/bestiary.ts` y `src/server/actions/bestiary.ts` |
| Al Simulador | `src/lib/combat/handoff.ts` (por `sessionStorage`) y `receiveCreatures` en `src/components/combat/setup-state.ts` |
| Base | `supabase/migrations/20261225120000_bestiary.sql` (DATA_MODEL §3.9g, PERMISSIONS §3.14) |

### 3.4 Combate en vivo: dónde está cada cosa

| Qué | Dónde |
|---|---|
| Pantalla | `src/app/w/[worldSlug]/combate/page.tsx`: el GM lleva la pelea; un jugador ve la suya. 404 sin el sistema Rolleandou |
| Lógica pura | `src/lib/live-combat/`: `types.ts`, `fight.ts` (turnos, vida, estados), `attack.ts` (ataque y defensa), `player-view.ts` (el recorte), `inputs.ts` (lo que mandan los jugadores), `sync.ts` (ida y vuelta con la ficha), `from-app.ts`, `schema.ts` (Zod), `same.ts` |
| Componentes | `src/components/live-combat/`: `gm-screen`, `fight-list`, `turn-panel`, `setup`, `catalog`, `row-menu`, `ending`, `player-screen`; `use-live-combat.ts` (guardado en orden y reintento) y `use-player-combat.ts` |
| Servidor | `src/server/queries/live-combat.ts` y `src/server/actions/live-combat.ts` |
| Base | `supabase/migrations/20261226120000_live_combat.sql` (DATA_MODEL §3.9h, PERMISSIONS §3.15) |

### 3.5 Ruleta: dónde está cada cosa

| Qué | Dónde |
|---|---|
| Pantalla | `src/app/w/[worldSlug]/ruleta/page.tsx`: el GM tira o da el turno; un jugador ve la suya |
| Lógica pura | `src/lib/roulette/`: `engine.ts` (sorteo, Pity, forja), `odds.ts`, `catalog.ts` (leer el archivo) y `desk.ts` (qué guarda cada acción y qué ve cada jugador) |
| Componentes | `src/components/roulette/`: `gm-screen`, `catalog-tab`, `player-screen`, `forge-sheet`, `odds-sheet`; `modes/` (ruleta, orbe, cartas, rodillos, plinko) y `roulette.css` |
| Servidor | `src/server/queries/roulette.ts` y `src/server/actions/roulette.ts` |
| Base | `supabase/migrations/20261227120000_roulette.sql` (DATA_MODEL §3.9i, PERMISSIONS §3.16) |

### 3.6 Usar sin internet (T4 y T6a a T6d): dónde está cada cosa

| Qué | Dónde |
|---|---|
| La app sin conexión | `src/sin-conexion/`: `main.tsx` (arranque), `data.ts` (lee lo guardado), `paths.ts` (qué abre cada dirección), `app.tsx`, `sheet-view.tsx`, `cards.tsx` (las tarjetas del inicio y qué imagen lleva cada una), `look.ts` (el tema del mundo: colores, letras y escena), `sheet-numbers.ts` (los números, con el mismo motor que la web), `blocks.tsx`, `writing.tsx` (escribir el diario), `changing.tsx`, `field-editor.tsx`, `item-editor.tsx`, `ability-editor.tsx` e `inputs.tsx` (cambiar la ficha), `rolling.tsx` y `dice-tray.tsx` (tirar los dados), `reconnect.ts` (al volver internet abre la página de verdad, y espera si se está escribiendo). No puede importar `es.ts` ni zod: pesaría de más |
| Cómo llega al celular | `scripts/sin-conexion/compilar.mjs` la une con `src/styles/theme-tokens.css` y la deja en `public/sin-conexion/<huella>.html` (generado, no se sube al repo) y `public/sw-offline.js` la guarda entera antes de reemplazar la anterior |
| Qué se guarda, topes y vencimiento | `src/lib/offline/`: `policy.ts` (reglas), `store.ts` (IndexedDB), `sync.ts` (bajar, comprobar y borrar), `load.ts` (lo trae solo si hay algo guardado), `copy-images.ts` (qué imágenes nombra cada copia y cuánto van a ocupar), `shrink-image.ts`, `look.ts` y `letters.ts` (los colores y las letras del tema que viajan con la ficha; las letras se copian de los archivos de la propia web) |
| Lo escrito y sin enviar | `src/lib/offline/`: `unsent.ts` (la lista, en una base aparte que ningún borrado de copias toca), `send.ts` (la envía, antes de bajar nada), `journal-text.ts` (de texto a bloques y al revés). Entra por `POST /sin-internet/enviar` → `src/server/queries/offline-send.ts` → `receive_journal_send` ([DATA_MODEL](DATA_MODEL.md)). El aviso al cerrar sesión, `src/components/offline/unsent-sign-out.tsx` |
| Los cambios de la ficha | `src/lib/offline/`: `sheet-changes.ts` (la lista, en su propia base: anota, junta, muestra la ficha con los cambios puestos y los cuenta), `sheet-send.ts` (los envía cuando el jugador confirma). Entra por `POST /sin-internet/cambios` → `src/server/queries/offline-send.ts` → `receive_sheet_sends` ([DATA_MODEL](DATA_MODEL.md)). La lista para confirmar, `src/components/offline/sheet-changes.tsx` |
| Las tiradas | `src/lib/offline/`: `rolls.ts` (tira con el motor de siempre y las guarda, en su propia base), `roll-send.ts` (las envía solas). Entra por `POST /sin-internet/tiradas` → `src/server/queries/offline-send.ts` → `receive_offline_roll` ([DATA_MODEL](DATA_MODEL.md)). Las que no se aceptan, `src/components/offline/refused-rolls.tsx` |
| Qué partes de la wiki se ofrecen | `src/lib/offline/wiki-sections.ts`: carpetas y páginas con subpáginas, las sueltas juntas y «Toda la wiki». No es `wikiSections`, la de la portada |
| Qué viaja | `src/lib/offline/reading-copy.ts` (páginas), `sheet-copy.ts` (ficha) y `own-copy.ts` (formas) |
| Servidor | `src/server/queries/offline.ts` y `offline-own.ts`; rutas `/w/<slug>/copia/<id>`, `/w/<slug>/copia/seccion/<id>`, `/sin-internet/ficha`, `/sin-internet/diario` y `/sin-internet/comprobar` |
| Pantalla para elegir | `src/app/sin-internet/page.tsx` y `src/components/offline/` |
| Pruebas | Vitest junto al código; e2e `e2e/offline.spec.ts`, `e2e/offline-journal.spec.ts`, `e2e/offline-sheet.spec.ts`, `e2e/offline-dice.spec.ts` y `e2e/offline-version.spec.ts`; pgTAP `journal_sends.test.sql`, `sheet_sends.test.sql` y `offline_rolls.test.sql` |
| Textos | `src/i18n/offline.ts`, `offline-menu.ts`, `sheet-changes.ts` y `sin-conexion.ts` |

### 3.7 Exportar y restaurar un mundo: dónde está cada cosa

El GM baja el ZIP en «Ajustes → Respaldo» (F12a) y lo restaura desde el panel (T9), siempre como un mundo nuevo. Los dos corren en el navegador; la base decide qué sale y qué entra ([PERMISSIONS §5.5](PERMISSIONS.md)).

| Qué | Dónde |
|---|---|
| Exportar | `src/lib/export/` (`tables.ts`: qué tablas salen; `build-zip.ts`, `markdown.ts`), `src/server/actions/export-world.ts` y `src/components/settings/export-world-section.tsx` |
| Pantalla de restaurar | `src/app/mundos/restaurar/page.tsx`, `src/components/restore/` (`restore-world.tsx`, con la lógica, y `restore-view.tsx`, solo vista) y el aviso «Restauración sin terminar» en `src/app/panel/page.tsx`. Textos en `src/i18n/restore.ts` |
| Lógica pura de restaurar | `src/lib/restore/`: `read-backup.ts` (abre y revisa el ZIP), `ids.ts` (identificadores nuevos), `clean.ts` (bloques y enlaces), `run-restore.ts` (tandas, archivos y pasos finales; sirve también para seguir una cortada) y `limits.ts`, con su `*.test.ts` |
| Servidor | `src/server/actions/restore-world.ts` y `src/server/queries/restore.ts` |
| Base | `supabase/migrations/20261231190000_restore_world.sql`; test `restore_world.test.sql` |

**Al agregar una tabla:** `tables.test.ts` obliga a decidir si se exporta y si se restaura (`restore_world_tables`, en la base).

### 3.8 Conectar la IA (T10): dónde está cada cosa

| Qué | Dónde |
|---|---|
| Pantallas | `src/app/conectar-ia/page.tsx` (dirección, pasos y lista) y `src/app/oauth/consent/page.tsx` (el permiso; Supabase manda ahí a la persona) |
| Lo que usa la IA | `src/app/api/mcp/route.ts` (servidor MCP) y `src/app/.well-known/oauth-protected-resource/` (dónde pedir permiso) |
| Lógica sin React | `src/lib/agents/`: `mcp.ts` (qué se contesta), `tools.ts` (las herramientas y cómo se escribe cada respuesta) y `oauth.ts` (direcciones y versión mínima de Auth) |
| Revisar propuestas | `src/app/w/[worldSlug]/propuestas/page.tsx` (la persona aprueba; el GM, además, ve lo aprobado en las fichas). Funciona sin JavaScript. Los carteles «Pendiente de revisión» y «Escrito por la IA» están en `src/components/agents/pending-proposals.tsx`; el antes y el después se arman en `src/lib/agents/proposals.ts` |
| Instrucciones para la IA | `public/instrucciones-ia.md`, genéricas y descargables desde «Mi IA». Un test falla si no nombran una herramienta |
| Chat «Mi IA» | `src/lib/assistant/` (cada IA, lectura de la wiki, lo guardado), `src/stores/assistant.ts` (la charla), `src/components/assistant/` y `src/server/actions/assistant.ts` (dar y cortar el permiso) |
| Guía «Mi IA» en PDF | `public/guia-mi-ia.pdf`. Se rehace con `scripts/guia-ia/hacer.mjs`; dice lo mismo que `/conectar-ia` |
| Servidor | `src/server/agent-authorization.ts` (leer y validar el pedido), `agents.ts` y `proposals.ts` en `src/server/queries/` y `src/server/actions/` |
| Textos | `src/i18n/agents.ts`, `agents-menu.ts`, `agent-tools.ts` y `proposals.ts` |
| Base | `supabase/migrations/20261231230000_agent_connections.sql`, `20261231231000_agent_reading.sql` (lo que se puede leer y los topes), `20261231232000_agent_proposals.sql` (proponer y aprobar) y `20261231233000_agent_wiki_proposals.sql` (la IA del GM en la wiki) (DATA_MODEL §3.12, PERMISSIONS §5.1) |
| Prueba de seguridad | `scripts/prueba-ia/probar.mjs` ([PRUEBA-IA](PRUEBA-IA.md)) |

---

## 4. Editor de bloques

### 4.1 Modelo
- Cada bloque = **una fila** en `blocks` (ver DATA_MODEL). El árbol se reconstruye con `parent_block_id` + `position`.
- Un **registro de tipos** (`src/lib/blocks/catalog.ts` y `schema.ts`) define para cada tipo: esquema Zod de `content`,
  si es contenedor, a qué tipos puede transformarse, componente de render, componente de edición, ícono y entrada del slash menu.
- Los bloques de texto contienen un documento TipTap (JSON) **de un solo párrafo/encabezado/item**, no un documento entero.

### 4.2 Guardado
- El editor emite **operaciones** por bloque: `insert`, `update(content)`, `move(parent, position)`, `delete`, `setVisibility`.
- Las operaciones se agrupan (debounce) y se envían a una Server Action `applyBlockOps(pageId, ops[])` que las ejecuta en una transacción.
- **Nunca** se reemplaza el documento completo: así, un usuario que no ve ciertos bloques no puede borrarlos al guardar (ver PERMISSIONS §5).
- Posiciones con **índices fraccionales** (strings ordenables) para mover sin reescribir hermanos.

### 4.3 Extracción de enlaces
- Al guardar un bloque o propiedad, un **trigger SQL** recorre el JSON buscando nodos `mention` y reescribe sus filas en `links`
  (`source_block_id`, `target_page_id`). Así backlinks y grafo nunca quedan desincronizados con el contenido.

### 4.4 Concurrencia (v1, E-01: como máximo 2 editores a la vez, normalmente GM + 1 jugador en un diario)
- Presencia por página (Realtime presence): se muestra quién está viendo/editando.
- Bloqueo suave: un bloque que otro usuario está editando se marca como ocupado.
- Conflicto: último en escribir gana a nivel de bloque, con `updated_at` como control optimista (si cambió, se avisa y se recarga el bloque).

---

## 5. Tiempo real

| Canal | Mecanismo | Contenido |
|---|---|---|
| Roll log | `postgres_changes` en `roll_log` (RLS filtra tiradas ocultas) | Nuevas tiradas |
| Fichas | `postgres_changes` en `sheet_events` de la ficha abierta (aviso sin datos; se vuelve a pedir lo visible) | Vida, stats, campos |
| Visibilidad | `broadcast` "invalidate" por mundo al cambiar visibilidad → el cliente re-pide datos | Revelaciones (no se envía el dato en el broadcast) |
| Presencia | `presence` por página | Quién está aquí |
| Niebla de guerra (F9b) | `postgres_changes` (INSERT) en `map_fog_events` filtrado por `map_id` (aviso **sin datos**, RLS como `roll_events`); el cliente vuelve a pedir su niebla (`fetchFog`) y además al recuperar el foco y al reconectar | «La niebla de este mapa y esta partida cambió» (nunca la máscara) |
| Audio sincronizado ❓ | `broadcast` con comando play/pause/seek | |

> Los mensajes `broadcast` **nunca** llevan contenido secreto: solo señales de "algo cambió, vuelve a pedirlo".
> El dato siempre se obtiene por una consulta sujeta a RLS.
>
> **Corrección (F9b):** el diseño inicial decía `broadcast` "fog-updated" para la niebla. Se hizo con una **tabla de avisos sin datos** (`map_fog_events`: un disparador de `map_fog` inserta una fila en cada alta, cambio o baja) y `postgres_changes`, igual que el roll log y las fichas: la RLS decide a quién le llega cada aviso (un jugador de otra partida no recibe ni el aviso), no depende de que el navegador del GM mande nada y ya estaba probado en el repo. Tampoco hay "imagen compuesta" en el servidor: la máscara es una grilla de bits en base64 y el navegador la dibuja.

---

## 6. Archivos (Supabase Storage)

- Bucket **privado** `world-assets` con rutas `/{world_id}/{asset_id}.{ext}`. Cada archivo tiene fila en `assets`.
- **Descarga:** el servidor genera URLs firmadas (caducidad corta) solo para assets referenciados por objetos que el usuario ve (comprobado con RLS). Ver PERMISSIONS §6.
- **Subida:** el navegador pide una URL firmada de subida a una Server Action y sube directo a Storage (no pasa por Vercel, que limita el tamaño de las peticiones).
- **Todo el acceso a archivos pasa por `src/server/storage/`**: si algún día el plan gratuito se queda corto, se cambia de proveedor tocando solo ese módulo (ADR-007). *Estado (F8a):* la carpeta existe y ya contiene lo del audio (`audio.ts`: permiso de subida, confirmación y URL firmada). El código de las imágenes (`src/server/upload-image.ts`, `src/server/queries/assets.ts`) se mueve ahí más adelante.
- **Mapas (F8b):** igual que el audio, la imagen se sube **directo** a Storage (`src/server/storage/map-images.ts`, acciones en `src/server/actions/map-images.ts`); el registro del asset va primero y después se comprueba el objeto. Rutas: `/w/<slug>/mapas` (lista), `/w/<slug>/mapas/<mapId>` (mapa) y `/w/<slug>/mapa/<assetId>` (archivo). Las consultas y acciones están en `src/server/queries/maps.ts` y `src/server/actions/maps.ts`. El service worker (`public/sw.js` + `public/sw-routes.js`) atiende `audio` y `mapa`.
- **Atlas (M1):** mapas que se acercan, uno adentro de otro. El motor es el de la herramienta (`scripts/mapas/kit/atlas/motor.js`, con sus tipos en `motor.d.ts`): la wiki lo importa de ahí, no hay copia. Sus dibujos pasan a `public/piezas-mapa/` antes de `dev` y `build` (`scripts/mapas/piezas-web.mjs`). Piezas: migración `20261231240000_atlas.sql` (`get_atlas`, `atlas_import_state`, `import_atlas`), `src/lib/atlas/` (`import.ts` lee el .zip, `engine-data.ts` arma los datos del motor, `view.ts` es la cámara y los gestos), `src/server/queries/atlas.ts`, `src/server/actions/atlas.ts` y `src/components/atlas/`. Usa la misma ruta que los mapas; `?vista=imagen` abre el visor de siempre. Descubrir y enlazar (M2): migraciones `20261231241000_atlas_discover.sql` y `20261231242000_atlas_islands_backup.sql` (islas, exportar y restaurar, aviso al ocultar un mapa), `src/components/atlas/gm-tools.tsx` (la ficha del GM), `src/lib/atlas/gm.ts` y `use-atlas-live.ts` (el aviso a los jugadores). Editar (M3): `?vista=editar`, migración `20261231244000_atlas_editor.sql`, `src/lib/atlas/edit.ts` (los cambios, sin pantalla), `edit-session.ts` (deshacer, guardado solo y conflictos), `edit-tool.ts` (lo que hace el mouse en el lienzo), `pieces.ts` (piezas, medidas y mezclas del pincel), `lines.ts` (caminos, calles, murallas y bordes de zonas) y `src/components/atlas/atlas-editor.tsx`. Plan: [PLAN-MAPAS](PLAN-MAPAS.md).
- **Imágenes editadas (F9a):** el resultado de «Aplicar» también usa la subida directa de las imágenes de mapa (`requestMapImageUpload` / `confirmMapImage`), que ahora reciben un `kind` (`image` para un bloque, `map` para la base o una capa; `map` por defecto). El archivo es WebP, de las mismas medidas que la original, y con miniatura de 480 px; nunca pisa un archivo. Ruta del editor: `/w/<slug>/imagen/<assetId>/editar?para=<destino>&volver=<ruta>`, con `para=bloque:<id>&pagina=<pageId>`, `para=mapa:<id>` o `para=capa:<id>` (solo GM; `volver` solo admite rutas relativas del mismo mundo). Piezas: `src/lib/image-edit/` (esquema, historial, filtros, formas, exportación, destinos, mensaje pendiente), `src/components/image-editor/`, `src/server/queries/image-edit.ts` (+ `image-edit-target.ts`, `edited-assets.ts`) y `src/server/actions/image-edit.ts`. La ruta `/w/<slug>/imagen/<assetId>` (sin `editar`) sigue siendo la del archivo de las imágenes de página.
- **Niebla de guerra (F9b):** no usa Storage: la máscara es una grilla de bits de ≤ 512 celdas por lado, en base64, en una columna de `map_fog` (≈ 44 KB como mucho). Piezas: `supabase/migrations/20261121120000_map_fog.sql` (`map_fog` y `map_fog_events`), `src/lib/fog/` (`mask.ts`, `history.ts`, `schema.ts`, `choose.ts`), `src/server/queries/map-fog.ts` (`getFogForViewer`), `src/server/actions/map-fog.ts` (`enableFog`, `saveFog`, `disableFog`, `fetchFog`) y, en `src/components/maps/`, la capa de Leaflet (`fog-layer.tsx`, plano propio con `z-index` 640), el aviso en vivo (`use-fog-live.ts`, `fog-state.ts`) y el modo «Niebla» del GM (`fog-painter.tsx`, `fog-tools.ts`, `fog-panel.tsx`, `use-fog-editor.ts`, `fog-sync.ts`). La pantalla del mapa (`map-screen.tsx`) y el bloque «Mapa» (`map-embed.tsx`, cuyo `loadMapEmbed` devuelve también la niebla) la integran. Tiempo real: ver §5.
- **Audios (F8a):** el navegador sube **directo** a Storage con una URL firmada de subida (Vercel corta las peticiones de ~4,5 MB) y después `confirmAudioUpload` registra el asset comprobando el tamaño y el tipo reales.

### 6.1 Cuidar el plan gratuito

El plan gratuito de Supabase tiene poco espacio de archivos (~1 GB) y un límite mensual de transferencia (~5 GB/mes; las cifras varían según la fuente, se confirman al crear el proyecto). Medidas:

| Medida | Efecto |
|---|---|
| Imágenes → **WebP** en el navegador antes de subir (máx. 2 560 px de lado, mapas hasta 8 000 px; el editor de imágenes solo abre hasta 4 096 px y cada «Aplicar» suma un archivo de ~0,3–1,5 MB) | Una imagen de 5 MB queda en ~300–600 KB |
| Audio: se recomienda **OGG/MP3 a 96–128 kbps** y se avisa si un archivo pesa > 10 MB | ~1 MB por minuto de música |
| **Caché en el navegador** (`Cache-Control` largo; los assets nunca cambian, uno nuevo = id nuevo) + service worker para audio y mapas | Una canción o un mapa se descarga una vez por dispositivo, no en cada sesión |
| **Miniaturas** generadas al subir para galerías (comprobado solo en el editor de imágenes: 480 px) | Las vistas de galería no descargan imágenes completas |
| Límites por archivo: imagen 10 MB, audio 20 MB, mapa 30 MB | Evita sustos |
| **Panel de uso** con aviso al 80 %, en el panel de entrada (A8a): cada DM ve lo suyo (`components/worlds/my-usage.tsx`) y el administrador el total (`world-creators.tsx`). La descarga del mes se mira en Supabase | Saber cuándo limpiar o pasar a un plan de pago |

## 7. Reproductor de audio persistente

- `<AudioPlayerHost/>` vive en `app/layout.tsx` (el layout raíz no se desmonta al navegar).
- Contiene el único `<audio>` global. Estado en `stores/audio.ts` (Zustand): pista actual, origen (página/bloque), tiempo, volumen, bucle.
- *Estado (F8a): implementado.* `AudioPlayerHost` (`src/components/audio/`), store en `src/stores/audio.ts`, service worker en `public/sw.js`.
- Un bloque de audio, al pulsar play, **no** reproduce localmente: llama a `audioStore.play(track, origin)`.
  Si la página de origen está visible, el bloque muestra los controles "conectados" al reproductor global;
  al salir de la página, aparece el mini-reproductor flotante.

---

## 8. Entornos

| Entorno | Web | Base de datos | Archivos |
|---|---|---|---|
| Local | `pnpm dev` | `supabase start` (Docker Desktop, A-10) + `seed.sql` | Storage local de Supabase |
| Producción | Vercel Hobby | Proyecto Supabase gratuito | Storage del mismo proyecto |

- Sin entorno de «preview» separado: el plan gratuito de Supabase permite 2 proyectos y el branching es de pago. Para probar se usa un Supabase local aparte (`pnpm verificar`, `scripts/rendimiento/`). **No comprobado:** a qué base apuntan las vistas previas de Vercel.
- **Anti-pausa:** Supabase gratuito pausa el proyecto tras 7 días sin actividad; el robot del respaldo diario lo evita (ADR-010).
- Variables: ver `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` y los interruptores de login). La app no usa claves secretas.

---

## 9. Decisiones de arquitectura (ADR)

### ADR-001 — Árbol de bloques propio + TipTap por bloque (en vez de un único documento)
- **Contexto:** la visibilidad es por bloque y debe aplicarse en el servidor (RLS). Un documento único (JSON) no puede filtrarse con RLS.
- **Decisión:** cada bloque es una fila. El editor gestiona el árbol (DnD, contenedores, transformaciones) y usa TipTap solo para el texto enriquecido dentro de cada bloque.
- **Alternativas descartadas:** BlockNote (columnas en paquete con licencia GPL/comercial; documento único), Lexical (mismo problema de documento único), Plate.
- **Consecuencia:** la selección de texto entre varios bloques es más limitada (se resuelve con selección de bloques, como Notion).

### ADR-002 — Visibilidad efectiva materializada
- **Decisión:** cada objeto guarda su visibilidad declarada **y** su visibilidad efectiva (intersección con la de sus ancestros), calculada por triggers. Las políticas RLS solo leen la efectiva → consultas rápidas y sin recursión. Detalle en PERMISSIONS §3.

### ADR-003 — Escrituras por operaciones, nunca por reemplazo de documento
- Ver §4.2. Evita que un cliente con vista parcial destruya datos que no ve.

### ADR-004 — Búsqueda en PostgreSQL
- **Decisión:** `tsvector` por bloque/propiedad/página, configuración `spanish` + `unaccent`, `pg_trgm` para títulos. Una RPC `search()` con `SECURITY INVOKER` → RLS se aplica sola.
- **Alternativa descartada (por ahora):** Meilisearch/Typesense (habría que replicar permisos en el índice, riesgo de fuga).

### ADR-005 — Fechas como día absoluto
- **Decisión:** toda fecha de mundo es un `bigint` (día absoluto respecto a la época del calendario). El calendario solo formatea/parsea. Permite ordenar y comparar con SQL y cambiar nombres de meses sin migrar datos.

### ADR-006 — Dados en el servidor (actualizado en F5.3)
- **Decisión:** la Server Action `rollDice()` resuelve las variables (`@fuerza` → 3) con la sesión del usuario (solo lo que él ve; 🔒 impide tirar),
  aplica los modificadores y valida la fórmula con `engines/dice`. Los **dados los tira PostgreSQL**: la RPC `roll_dice` (security definer) saca cada
  dado con `gen_random_bytes` (CSPRNG, sin sesgo) y guarda la tirada en `roll_log`. Los usuarios **no** tienen `INSERT` ni `SELECT` en `roll_log`
  (se lee con `get_roll_log`), así que no pueden inventar tiradas **con internet**. El total y el desglose se calculan al leer, reproduciendo los dados guardados
  con el mismo motor TS.
- **Las hechas sin internet (T6d)** las tira el celular: es lo único que no hace el servidor. Entran por `receive_offline_roll`, que comprueba la
  fórmula, los dados y la fecha, y les pone una marca que ven todos. Lo que no puede comprobar es que el resultado no sea inventado.
- **Por qué no una clave de servidor:** así no hay ninguna que guardar en local, en CI ni en Vercel.
- **Consecuencia:** un único parser TS; la base solo lee los términos `NdX` (`dice_terms`) para saber cuántos dados tirar.

### ADR-007 — Todo en Supabase, archivos incluidos (A-05, A-11)
- **Contexto:** uso personal con presupuesto cero y sin registrar tarjetas en otros servicios.
- **Decisión:** base de datos, login, tiempo real y **archivos** en Supabase gratuito; web en Vercel Hobby. Se cuida el espacio con las medidas de §6.1.
- **Consecuencias:** límite de ~1 GB de archivos y de transferencia mensual. El acceso a archivos queda aislado en `src/server/storage/` para poder migrar.
- **Si se queda corto (en este orden):** limpiar archivos sin uso desde el panel → Supabase Pro (25 USD/mes, 100 GB) → mover solo los archivos a otro proveedor (Cloudflare R2, Backblaze B2) cambiando ese módulo.

### ADR-008 — Preparados para agentes de IA (decidido; en construcción, ver ADR-011)
- **Decisión:** la lógica de lectura y escritura vive en `src/server/queries` y `src/server/actions`, que reciben el cliente Supabase **del usuario**. Un futuro servidor MCP y el exportador Markdown reutilizan esas funciones en vez de hablar directo con la base de datos.
- **Consecuencia:** el agente hereda los permisos (RLS) de quien lo conecta. Prohibido conectar agentes con la `service_role` o con el MCP oficial de Supabase en producción (acceso directo sin las reglas de la app).
- **Estado:** el servidor MCP existe desde la T10a lee la wiki desde la T10b, propone en la ficha y el diario desde la T10c y en la wiki (la del GM) desde la T10d, con funciones propias (`ai_…`) que corren con la RLS de la persona. El convertidor `blocks → Markdown` está en `src/lib/export/markdown.ts` y lo usan la IA y la exportación del mundo.

### ADR-009 — Auditoría en la base de datos
- **Decisión:** un trigger genérico registra toda escritura de contenido en `audit_log` con antes/después, agrupada en lotes (`change_batches`). Restaurar = aplicar las operaciones inversas de un lote o volver una fila a su `old_row`, como un lote nuevo (también deshacible).
- **Por qué en la BD y no en la app:** no se puede "olvidar" registrar nada, ni desde la web ni desde el MCP ni desde un script.
- **Coste:** la tabla crece. Para que no pese: los autoguardados se compactan por fila entre puntos de guardado (AUDIT-08), a los 180 días se quitan los valores (AUDIT-07) y se vigila el tamaño (límite gratuito de 500 MB). Estimación: unos pocos MB al mes para un grupo de juego normal.
- **Restaurar "últimos 5" (jugadores) y "cualquiera" (GM)** usan el mismo mecanismo; solo cambia el límite. No añade peso.

### ADR-010 — Respaldos propios con GitHub Actions
- **Contexto:** no nos apoyamos en las copias del plan gratuito de Supabase, que no incluye respaldos.
- **Decisión:** `.github/workflows/respaldo.yml` corre **cada día a las 03:17 (Argentina)** y a pedido (Run workflow): `supabase db dump` (roles, esquema y datos) contra producción, lo comprime, lo **cifra con `age`** y lo guarda 30 días como artefacto de Actions. Después vacía la papelera de más de 30 días. Al conectarse cada día, también evita que Supabase pause el proyecto.
- **Secretos de GitHub:** `SUPABASE_DB_URL` (Session pooler) y `AGE_RECIPIENT` (llave **pública**: puede cifrar, no abrir). La llave privada la guarda el GM fuera de GitHub. Si falta alguno, el robot **sale en rojo**.
- **Estado:** funciona desde 2026-12-19. Antes se saltaba la copia sin avisar. La restauración está probada con una llave de prueba ([guía F12c](guias/F12c-restaurar.md)); la copia diaria se abrió con la llave real el 2026-12-19 (solo abierta y comparada, no restaurada en una base).
- **Qué no cubre:** los **archivos de Storage** no entran; se bajan con el ZIP del mundo (Ajustes → Respaldo). No hay respaldo al terminar cada sesión ni botón «Respaldar ahora» dentro de la web.
- **Por qué no un respaldo por cada «Guardar»:** gasta minutos de Actions; el **historial** (ADR-009) ya guarda cada punto de guardado y es lo que sirve para deshacer. El respaldo completo es para catástrofes.

### ADR-011 — IA por propuestas y MCP remoto (decidido y construido, T10a a T10d)
- **Decisión:** un servidor MCP (transporte HTTP estándar, autorización por conexión) que reutiliza `src/server/queries` y `src/server/actions` con la identidad del usuario. Las herramientas de escritura solo crean propuestas. Lo nuevo se crea oculto y marcado recién cuando la persona lo aprueba (T10d): es más estricto que el AI-03, y así la IA no escribe en ninguna página.
- **Consecuencia:** cualquier cliente MCP sirve y ninguno puede hacer más que su usuario ni saltarse la revisión. Ojo: el permiso de Supabase para una IA aplica las reglas del usuario; para que «la IA solo propone» la base distingue esas conexiones y bloquea todo pedido directo (PERMISSIONS §5.1).
- **Entrada:** la OAuth de Supabase Auth, desde la versión 2.200.0. Con versiones anteriores la llave de una IA podía cambiar la cuenta de la persona, y la app no conecta ([PRUEBA-IA](PRUEBA-IA.md)).
- **Orden** (SPECS §7.2): primero un formato importable de fichas que llena cualquier IA, después este servidor.

### ADR-012 — Next.js 16 con Cache Components
- **Contexto:** Next.js 16 trae cambios grandes respecto a versiones anteriores (`middleware` pasa a llamarse `proxy`, APIs de petición asíncronas, Turbopack por defecto). La documentación de la versión instalada está en `node_modules/next/dist/docs/` y hay que leerla antes de escribir código (ver `AGENTS.md`).
- **Decisión:** se usa con `cacheComponents` activado. Todo es dinámico salvo que se marque con `"use cache"`. Leer la sesión (cookies) solo puede hacerse dentro de un `<Suspense>`.
- **Regla de seguridad (F-18):** prohibido `"use cache"` / `"use cache: remote"` con datos de un mundo; si hace falta caché por usuario, `"use cache: private"` (vive solo en el navegador de ese usuario).

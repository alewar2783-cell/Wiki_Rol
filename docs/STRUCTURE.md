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
| Componentes UI | **shadcn/ui** (Radix UI) | Accesibles, copiados al repo (personalizables), sin dependencia de un tema fijo. |
| Editor de texto | **TipTap** (ProseMirror) dentro de cada bloque de texto | Marcas, menciones y nodos inline (botón de tirada) personalizados. Ver ADR-001. |
| Drag & drop | **dnd-kit** | Árbol de bloques, árbol lateral, columnas de tabla. |
| Estado cliente | **Zustand** (estado de UI, editor, reproductor de audio) + **TanStack Query** (caché de datos del servidor) | |
| Validación | **Zod** | En toda frontera: Server Actions, Route Handlers, JSON de bloques. |
| Backend | **Supabase** (plan gratuito): PostgreSQL, Auth (Google), Realtime, **Storage** (archivos) | Pedido en la spec. Todo en un solo servicio (A-11). Ver ADR-007. |
| Tablas | **TanStack Table** + **TanStack Virtual** | Vista Tabla con miles de filas. |
| Grafo | **Cytoscape.js** `3.35.0` + **cytoscape-fcose** `2.2.0` (F10a, versiones exactas; alternativa: Sigma.js si > 5 000 nodos) | Etiquetas en aristas, posiciones fijas, layouts de fuerza. Solo se cargan en el navegador (`import()` dinámico) y el lienzo se remonta bajo `Activity`. |
| Mapas | **Leaflet** con `CRS.Simple` (react-leaflet) | Mapas de imagen con zoom, capas y marcadores. |
| Editor de imagen | **Konva** `10.9.1` + **react-konva** `19.3.2` (F9a, ya instalados, versiones exactas) | Anotaciones, filtros y exportar a WebP. La niebla de guerra (9b) **no** los usa: se dibuja como una imagen de Leaflet sobre el mapa. Solo se cargan en el navegador, con `next/dynamic` y `ssr: false`. |
| Línea de tiempo | **Componente propio** (SVG + virtualización) | Ninguna librería soporta calendarios ficticios. Ver ADR-005. |
| Búsqueda | **PostgreSQL Full-Text Search** (`tsvector`, `unaccent`, `pg_trgm`) | Respeta RLS de forma natural. Ver ADR-004. |
| Tests | **Vitest** (unit), **Playwright** (e2e), **pgTAP** (RLS y funciones SQL) | |
| Paquetes | **pnpm** | |
| Hosting | **Vercel Hobby** (gratuito, uso personal) | Despliegue automático desde GitHub. |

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
La `service_role` solo existe en tareas administrativas aisladas (migraciones, jobs) y está prohibida en `src/` salvo en
`src/server/admin/` (revisión obligatoria en PR).

---

## 3. Estructura de carpetas

```
wiki-rol/
├── .github/workflows/            # Robots de GitHub: CI, respaldo diario, anti-pausa
├── docs/                         # Esta documentación
├── supabase/
│   ├── config.toml
│   ├── migrations/               # SQL versionado (único modo de cambiar el esquema)
│   ├── seed.sql                  # Mundo demo: 2 campañas, 3 partidas, GM, 2 jugadores, secretos
│   └── tests/                    # pgTAP: rls_*.test.sql, functions_*.test.sql
├── src/
│   ├── app/                      # Rutas Next.js (App Router)
│   │   ├── layout.tsx            # Raíz: providers, <AudioPlayerHost/>
│   │   ├── (auth)/               # login, registro, callback
│   │   ├── join/[code]/          # Unirse por invitación
│   │   └── w/[worldSlug]/        # Todo lo de un mundo
│   │       ├── layout.tsx        # Shell: sidebar, topbar, tema, roll log
│   │       ├── page.tsx          # Portada del mundo
│   │       ├── p/[pageId]/       # Página (lienzo + infobox)
│   │       ├── db/[collectionId]/# Colección con sus vistas
│   │       ├── map/[mapId]/
│       ├── imagen/[assetId]/editar/       # Editor de imágenes (F9a, solo GM; Konva); ../ (sin editar) es el archivo de la imagen
│   │       ├── calendario/                    # Calendario del mundo (F11a): grilla del mes con las fases de las lunas, para todos
│   │       ├── ajustes/calendarios/           # Editor de calendarios (F11a, solo GM)
│   │       ├── linea/                         # Línea de tiempo del mundo (F11b): `?linea=` elige cuál
│   │       ├── misiones/                      # Misiones (F11d): el GM ve la biblioteca y el tablero (`?campana=` elige la campaña); un jugador (o el GM «viendo como») ve el diario de misiones
│   │       ├── grafo/                         # Grafo de conexiones (F10a): pantalla y filtros por la dirección
│   │       ├── mazmorras/[dungeonId]/         # Mazmorras (etapas 1 a 3): la lista y la pantalla de una mazmorra (el GM ve el editor; un jugador, la vista de jugador) (`?piso=` elige el piso; la página carga también el estado de la partida en curso y, para el GM, la lista de jugadores de la partida)
│   │       ├── simulador/                     # Simulador de combate (parte 1, solo GM): armar bandos, pelea única y paso a paso
│   │       ├── campaigns/[campaignId]/        # Campaña: descripción y sus partidas
│   │       ├── play/[playthroughId]/          # Partida: grupo, sesiones, roll log, notas
│   │       │   ├── sessions/[sessionId]/
│   │       │   └── journal/[participationId]/ # Diario de un personaje en esa partida
│   │       ├── characters/[characterId]/      # Identidad + sus fichas de partida
│   │       ├── catalogo/                      # Catálogo de objetos del mundo
│   │       ├── expansions/[expansionId]/      # Expansión (DLC): contenido y en qué partidas está activa
│   │       ├── templates/
│   │       └── settings/         # miembros, invitaciones, personajes, tema, calendarios
│   ├── components/
│   │   ├── ui/                   # shadcn/ui (primitivos genéricos)
│   │   ├── graph/                # Grafo (F10a): lienzo Cytoscape, barra de filtros, lista, avisos, vista previa y panel «Conexiones» (partes *View testeables)
│   │   ├── combat/               # Simulador de combate (parte 1): armado de bandos, enemigo rápido, editor «¿Y si…?», corrida y registro (partes *View puras) — lógica en lib/combat/ y engines/combat/
│   │   ├── dungeons/             # Mazmorras (etapas 1, 2a, 2b y 3, con la vista de jugadores en `player-*.tsx`): plano SVG, ficha, barra de herramientas, gestos, formularios, generador, bloque y modo «Dirigir» (barra, panel, pincel de niebla, fichas de jugadores, ganchos; partes *View puras y testeables) — lógica pura en lib/dungeons/
│   │   ├── timeline/             # Línea de tiempo (F11b): pantalla, lienzo, lista, formularios y «Agregar a la línea de tiempo»; F11c: filtro y marcas (inicio, «hoy»), «¿De qué partida es?», copiar/convertir y «En tu partida…» — cuentas en engines/timeline y lib/timeline
│   │   ├── quests/               # Misiones (F11d): pantalla, biblioteca, formulario, enlaces, tablero, evento propuesto, «Eventos predeterminados», diario del jugador y «Solicitar información» desde un «???» — lógica en lib/quests
│   │   ├── calendar/             # Calendarios (F11a): pantalla, mes, dibujo de la luna, editor y campos de una fecha — cuentas en engines/calendar y lib/calendar
│   │   └── shell/                # Sidebar, Topbar, Breadcrumbs, CommandPalette
│   ├── features/                 # Un directorio por dominio (vertical slices)
│   │   ├── editor/               # Árbol de bloques, registro de tipos, DnD, slash menu
│   │   │   ├── blocks/           # Un archivo/carpeta por tipo de bloque
│   │   │   └── inline/           # Marcas TipTap: mention, dice-button, …
│   │   ├── infobox/
│   │   ├── pages/                # Árbol, CRUD, breadcrumbs
│   │   ├── collections/          # Propiedades, vistas tabla/galería
│   │   ├── templates/
│   │   ├── theme/
│   │   ├── links/                # Menciones, backlinks
│   │   ├── search/
│   │   ├── graph/                # (reservado; el grafo de la F10a vive en components/graph y lib/graph)
│   │   ├── timeline/
│   │   ├── visibility/           # Selector de visibilidad, badges, "ver como"
│   │   ├── worlds/               # Mundo, miembros, participación activa
│   │   ├── campaigns/            # Campañas
│   │   ├── playthroughs/         # Partidas, invitaciones, participaciones, copiar ficha
│   │   ├── characters/           # Identidad de personajes
│   │   ├── expansions/           # Expansiones (DLC): crear, activar/desactivar por partida
│   │   ├── audit/                # Historial, panel de auditoría, restaurar, papelera
│   │   ├── proposals/            # Propuestas de IA: revisar, aprobar, rechazar
│   │   ├── agents/               # Conectar IAs, tokens, permisos
│   │   ├── requests/             # Solicitudes de conocimiento
│   │   ├── sessions/             # Sesiones de juego (iniciar/terminar, resumen)
│   │   ├── journal/
│   │   ├── sheets/               # Contadores, barras, estados
│   │   ├── character-sheet/      # Ficha modular: HUD, módulos, campos, pestañas, notas e inventory/
│   │   ├── catalog/              # Pantalla y lista del catálogo de objetos
│   │   ├── sheet-templates/      # Editor de moldes y aplicar a fichas
│   │   ├── dice/                 # Botón de tirada, panel de modificadores, bandeja, roll log
│   │   ├── maps/                 # Visor Leaflet, modo edición, bloque Mapa (F8b) y niebla de guerra (F9b: fog-layer, fog-painter, fog-panel, use-fog-live, use-fog-editor…) — lógica pura en lib/maps/ y lib/fog/
│   │   ├── image-editor/         # Editor de imágenes (F9a): pantalla, escenario Konva, barra, filtros, «Aplicar» — lógica pura en lib/image-edit/
│   │   └── audio/                # Bloque de audio + store + reproductor flotante
│   ├── engines/                  # Lógica PURA (sin React, sin Supabase) → 100% testeable
│   │   ├── dice/                 # parser + evaluador de notación de dados
│   │   ├── formula/              # parser + evaluador de fórmulas y grafo de dependencias
│   │   ├── timeline/             # Línea de tiempo (F11b): escala, marcas del eje, apilado y agrupado
│   │   ├── calendar/             # Calendarios (F11a): día absoluto ↔ fecha, eras, semanas, fases de luna, texto de la fecha y validación
│   │   ├── combat/               # Simulador de combate (parte 1): tipos, azar con semilla, eventos, probabilidades y las reglas de Rolleandou (`rolleandou/`) detrás de una interfaz de «sistema»
│   │   └── ordering/             # índices fraccionales para posiciones
│   ├── server/                   # Solo servidor ("server-only")
│   │   ├── supabase.ts           # createServerClient con cookies del usuario
│   │   ├── queries/              # Lecturas tipadas por dominio
│   │   ├── actions/              # Server Actions (escrituras) con Zod
│   │   ├── storage/              # Único módulo que habla con Supabase Storage (URLs firmadas)
│   │   └── admin/                # Único lugar con service_role (restringido)
│   ├── lib/                      # Utilidades compartidas (cliente y servidor)
│   │   ├── graph/                # Grafo (F10a), lógica pura: tipos y lectura de la respuesta, parámetros de la dirección, estilo (tamaños, colores con contraste, aristas, íconos) y elementos de Cytoscape
│   │   ├── timeline/             # F11b, lógica pura: lectura de list_timelines/get_timeline, borrador del evento y cómo se ve; F11c: `partidas.ts` (¿hay que preguntar la partida?, filtros y marcas)
│   │   ├── quests/               # F11d, lógica pura: tipos y lectura de la biblioteca y del diario, reglas del tablero (¿pide evento?, pendientes, «hoy»), borrador del evento propuesto y esquemas Zod
│   │   ├── calendar/             # F11a, lógica pura: borrador del editor, escritura y filtro de una fecha, lectura de get_calendars
│   │   ├── fog/                  # Niebla de guerra (F9b), lógica pura: máscara (grilla de bits), historial, esquema Zod, elección de partida
│   │   ├── combat/               # Simulador de combate (parte 1), lógica pura: registro en español, ficha → combatiente y mapa de stats
│   │   ├── dungeons/             # Mazmorras (etapa 1), lógica pura: tipos, límites, geometría, esquemas Zod, generador con semilla, generador de contenido de salas con sus tablas de frases (1b), gestos del editor, borrador del pin y estado por partida (2a: `play-types`, `play-schema`, `play-view`, `play-optimistic`) y niebla pintada y fichas (2b: `fog`, `fog-history`, `fog-edit`, `fog-gesture`, `fog-view`, `tokens`, `token-plan`, `token-view`)
│   │   ├── supabase-browser.ts
│   │   └── database.types.ts     # Generado: `supabase gen types`
│   ├── stores/                   # Zustand globales (audio, ui, rollLog)
│   └── styles/
│       ├── globals.css
│       └── theme-tokens.css      # Variables CSS por defecto (ver DESIGN.md)
├── tests/
│   └── e2e/                      # Playwright (incluye tests de fuga desde la UI)
├── .env.example
├── package.json
└── README.md
```

**Reglas de dependencia** (verificadas con `eslint-plugin-boundaries` o `dependency-cruiser`):

```
app  →  features  →  components/ui, engines, lib, stores
features  →  server   (solo vía Server Actions / queries importadas en Server Components)
engines   →  (nada del proyecto; solo TS puro)
features/X  ↛  features/Y internos  (solo a través de features/Y/index.ts)
```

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
| Textos | `src/i18n/es.ts` (sección `dungeons`, `nav.dungeons`, `blocks.types.dungeon_embed`) |

**Etapa 2a (estado por partida y «Dirigir»;** ver [guía](guias/mazmorras-2a-estado-y-dirigir.md)**):**

| Qué | Dónde |
|---|---|
| Lógica pura | `src/lib/dungeons/play-types.ts` (tipos: `PlayState`, `RoomState`, `DoorState`, `PinState`, `Party`, `PlayContext`, `PlayInfo`), `play-schema.ts` (zod de las acciones), `play-view.ts` (aspecto de las puertas, ciclo de estados, contadores, dónde cae un punto del plano) y `play-optimistic.ts` (cambios optimistas por id con vuelta atrás), cada uno con su `*.test.ts` |
| Componentes | `src/components/dungeons/`: `play-toolbar.tsx` (herramientas de Dirigir), `play-panel.tsx` (panel lateral), `use-play-run.ts` (acciones optimistas) y `use-play-tools.ts` (herramienta elegida y arrastre de la ficha), `grid-marks.tsx` (puertas, pines, marcas de estado y ficha del grupo, sacados del plano), `zoom-bar.tsx`, `edit-extras.tsx` y `pin-editor-panel.tsx` (extraídos de `dungeon-screen.tsx`); `dungeon-grid.tsx`, `dungeon-screen.tsx`, `tool-bar.tsx` y `pin-form.tsx` se ampliaron |
| Servidor | `src/server/queries/dungeon-play.ts` (`getPlayContext`: la partida en curso del GM, o `no-playthrough` / `view-as`; `getPlayState`: el estado de una mazmorra en esa partida) y `src/server/actions/dungeon-play.ts` (`setRoomState`, `setDoorState`, `setPinResolved`, `setParty`, `setFloorReveal`); `savePin` acepta `player_visible` |
| Base | `supabase/migrations/20261126120000_dungeon_play_state.sql` (cuatro tablas de estado, `dungeon_events`, `player_visible`, `dungeon_move_party`); tipos en `src/lib/database.types.ts` |
| Pruebas | Vitest junto al código; pgTAP `supabase/tests/dungeon_play_state.test.sql`; e2e `e2e/dungeons-play.spec.ts`; el seed («Mazmorras, etapa 2a», al final de `supabase/seed.sql`) trae estado de ejemplo |
| Textos | `src/i18n/es.ts` (`dungeons.play`, `dungeons.pinForm.playerVisible`) |

**Etapa 2b (pincel de niebla y fichas de jugadores;** ver [guía](guias/mazmorras-2b-pincel-y-fichas.md)**):**

| Qué | Dónde |
|---|---|
| Lógica pura | `src/lib/dungeons/fog.ts` (pintar con pincel o rectángulo, `visibleGrid`: la **única** definición de «casilla visible»), `fog-history.ts` (deshacer, hasta 20 pasos), `fog-edit.ts` (la niebla que se ve + cola de guardados con vuelta atrás), `fog-gesture.ts` (un trazo del puntero) y `fog-view.ts` (de casillas a tiras y bordes para dibujar poco), `tokens.ts` (tipo, color por orden y `nextFreeCell`), `token-plan.ts` (qué hace cada toque) y `token-view.ts` (iniciales, apilado, filas del panel, casilla de un punto); `play-types.ts` y `play-schema.ts` ganan `fog`, `tokens` y los esquemas de las acciones. Cada uno con su `*.test.ts` |
| Componentes | `src/components/dungeons/`: `fog-toolbar.tsx` (fila del pincel), `fog-layer-marks.tsx` (capa SVG de la niebla), `token-marks.tsx` (las fichas en el plano), `token-panel.tsx` (panel «Jugadores»), `direct-tools.tsx` (los botones de Dirigir y la fila del pincel), `use-fog-paint.ts` (puntero → casillas → guardado), `use-token-drag.ts` (arrastrar y tocar), `use-token-run.ts` (poner, mover y quitar fichas con vuelta atrás) y `use-direct-mode.ts` (junta todo lo de Dirigir para que `dungeon-screen.tsx` no pase de ~400 líneas) |
| Servidor | `src/server/actions/dungeon-tokens.ts` (`saveDungeonFog`, `clearDungeonFog`, `addToken`, `moveToken`, `removeToken`; las ayudas comunes con la 2a están en `dungeon-play-core.ts`) y `src/server/queries/dungeon-play.ts` (`getPlayState` trae también `fog` y `tokens`; `getPlaythroughRoster`: los jugadores activos de la partida, solo para la página del GM) |
| Base | `supabase/migrations/20261127120000_dungeon_fog_tokens.sql` (`dungeon_fog`, `dungeon_tokens`, disparadores, avisos, `dungeon_move_token`); tipos en `src/lib/database.types.ts` |
| Pruebas | Vitest junto al código; pgTAP `supabase/tests/dungeon_fog_tokens.test.sql`; e2e `e2e/dungeons-fog.spec.ts`; el seed («Mazmorras, etapa 2b», al final de `supabase/seed.sql`) trae niebla y fichas de ejemplo |
| Textos | `src/i18n/es.ts` (`dungeons.play.paint`, `dungeons.play.players`, `dungeons.play.tools`, `dungeons.play.toolHints`) |

**Etapa 3 (vista para jugadores;** ver [guía](guias/mazmorras-3-vista-jugadores.md)**):**

| Qué | Dónde |
|---|---|
| Base | `supabase/migrations/20261128120000_dungeon_player_view.sql` (`get_player_dungeon`, `list_player_dungeons` y dos ayudantes internos); tipos en `src/lib/database.types.ts` |
| Lógica pura | `src/lib/dungeons/player-types.ts` (el JSON de la vista), `player-parse.ts` (zod), `player-view.ts` (`fitCell`: zoom que ajusta el plano a un recuadro), `player-live.ts` (pasos puros del tiempo real) |
| Servidor | `src/server/queries/dungeon-player.ts` (`getPlayerPlaythrough`, `getPlayerDungeon`, `listPlayerDungeons`: `ok` / `none` / `failed`) y `src/server/actions/dungeon-player.ts` (`fetchPlayerDungeon`: volver a pedir) |
| Pantallas | `src/app/w/[worldSlug]/mazmorras/page.tsx` y `…/[dungeonId]/page.tsx` (para un jugador o «Ver como…», la vista de jugador; para el GM, el editor); la entrada del menú en `src/components/shell/` |
| Componentes | `src/components/dungeons/`: `player-dungeon-view.tsx` (cliente: tiempo real + pantalla completa + zoom), `player-layout.tsx`, `player-grid.tsx`, `player-panel.tsx`, `player-floor-tabs.tsx`, `player-list.tsx`, `player-calc.ts`, `fullscreen-button.tsx`, `use-fullscreen.ts`, `use-element-size.ts`, `use-player-dungeon-live.ts` |
| Pruebas | Vitest junto al código; pgTAP `supabase/tests/dungeon_player_view.test.sql`; e2e `e2e/dungeons-player.spec.ts` (y ajustes en `dungeons*.spec.ts` y `canary.spec.ts`); el seed («Mazmorras, etapa 3», al final de `supabase/seed.sql`) lleva textos `CANARIO-mazmorra…` en lo que el jugador no ve |
| Textos | `src/i18n/es.ts` (`dungeons.player`) |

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
| Textos | `src/i18n/es.ts` (sección `combat`, `nav.simulator`) |

---

## 4. Editor de bloques

### 4.1 Modelo
- Cada bloque = **una fila** en `blocks` (ver DATA_MODEL). El árbol se reconstruye con `parent_block_id` + `position`.
- Un **registro de tipos** (`features/editor/blocks/registry.ts`) define para cada tipo: esquema Zod de `content`,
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
| **Miniaturas** generadas al subir para galerías y árbol | Las vistas de galería no descargan imágenes completas |
| Límites por archivo: imagen 10 MB, audio 20 MB, mapa 30 MB | Evita sustos |
| **Panel de uso** en Ajustes con aviso al 80 % | Saber cuándo limpiar o pasar a un plan de pago |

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

- Sin entorno de "preview" separado: el plan gratuito de Supabase permite 2 proyectos y el branching es de pago. El segundo proyecto gratuito queda libre como respaldo de pruebas.
- **Anti-pausa:** Supabase gratuito pausa el proyecto tras 7 días sin actividad. Un workflow programado de GitHub Actions hace una consulta ligera cada 3 días.
- Variables: ver `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). Las claves sin `NEXT_PUBLIC_` solo existen en el servidor.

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
  (se lee con `get_roll_log`), así que no pueden inventar tiradas. El total y el desglose se calculan al leer, reproduciendo los dados guardados
  con el mismo motor TS.
- **Por qué no `src/server/admin/` con la clave secreta:** así no hay ninguna clave de servidor que guardar en local, en CI ni en Vercel.
- **Consecuencia:** un único parser TS; la base solo lee los términos `NdX` (`dice_terms`) para saber cuántos dados tirar.

### ADR-007 — Todo en Supabase, archivos incluidos (A-05, A-11)
- **Contexto:** uso personal con presupuesto cero y sin registrar tarjetas en otros servicios.
- **Decisión:** base de datos, login, tiempo real y **archivos** en Supabase gratuito; web en Vercel Hobby. Se cuida el espacio con las medidas de §6.1.
- **Consecuencias:** límite de ~1 GB de archivos y de transferencia mensual. El acceso a archivos queda aislado en `src/server/storage/` para poder migrar.
- **Si se queda corto (en este orden):** limpiar archivos sin uso desde el panel → Supabase Pro (25 USD/mes, 100 GB) → mover solo los archivos a otro proveedor (Cloudflare R2, Backblaze B2) cambiando ese módulo.

### ADR-008 — Preparados para agentes de IA (propuesta, SPECS §7.2)
- **Decisión:** la lógica de lectura/escritura vive en `src/server/queries` y `src/server/actions`, que reciben el cliente Supabase **del usuario**. Un futuro servidor MCP (`app/api/mcp/`, transporte HTTP) y el exportador Markdown reutilizan esas mismas funciones en vez de hablar directo con la base de datos.
- **Consecuencia:** el agente hereda los permisos (RLS) de quien lo conecta; ningún secreto le llega si no se lo daría la web. Prohibido conectar agentes con la `service_role` o con el MCP oficial de Supabase en producción (acceso directo a la BD sin las reglas de la app).
- **Pieza compartida:** un convertidor `blocks → Markdown` (en `src/engines/markdown/`) sirve para exportar, para el MCP y para el respaldo (NFR-07).

### ADR-009 — Auditoría en la base de datos
- **Decisión:** un trigger genérico registra toda escritura de contenido en `audit_log` con antes/después, agrupada en lotes (`change_batches`). Restaurar = aplicar las operaciones inversas de un lote o volver una fila a su `old_row`, como un lote nuevo (también deshacible).
- **Por qué en la BD y no en la app:** no se puede "olvidar" registrar nada, ni desde la web ni desde el MCP ni desde un script.
- **Coste:** la tabla crece. Para que no pese: los autoguardados se compactan por fila entre puntos de guardado (AUDIT-08), a los 180 días se quitan los valores (AUDIT-07) y se vigila el tamaño (límite gratuito de 500 MB). Estimación: unos pocos MB al mes para un grupo de juego normal.
- **Restaurar "últimos 5" (jugadores) y "cualquiera" (GM)** usan el mismo mecanismo; solo cambia el límite. No añade peso.

### ADR-010 — Respaldos propios con GitHub Actions
- **Contexto:** no nos apoyamos en las copias del plan gratuito de Supabase.
- **Decisión:** un workflow (`.github/workflows/backup.yml`) ejecuta `supabase db dump` contra producción, comprime, **cifra con `age`** y lo guarda como artefacto del repositorio privado durante 30 días. Registra el resultado en `backup_runs`. El mismo robot hace el ping anti-pausa.
- **Cuándo** (B-01): cada día a las 05:00; **al terminar una sesión de juego**, también si es una sesión automática que se cierra sola (B-05) (la Server Action o el job que cierra la sesión dispara el workflow con `repository_dispatch` usando un token de GitHub que solo vive en el servidor); y con el botón "Respaldar ahora". Si se piden varios seguidos, se agrupan (máximo uno cada 15 min).
- **Por qué no un respaldo por cada "Guardar":** un respaldo completo tarda un minuto y gasta minutos gratuitos de GitHub; el **historial** (ADR-009) ya guarda cada punto de guardado al instante, que es lo que sirve para deshacer un error. El respaldo completo es para catástrofes.
- **Cifrado con par de llaves:** GitHub solo guarda la llave **pública** (secreto `BACKUP_AGE_RECIPIENT`): puede cifrar pero no descifrar. La llave **privada** la guarda el GM fuera de GitHub (gestor de contraseñas + papel).
- **Archivos:** inmutables + papelera de 30 días; respaldo completo manual mensual desde la web (BAK-02).
- **Prueba:** restaurar un respaldo en el Supabase local forma parte del DoD de F1.

### ADR-011 — IA por propuestas y MCP remoto
- **Decisión:** servidor MCP en `app/api/mcp/` (transporte HTTP estándar, autorización por conexión/token) que reutiliza `src/server/queries` y `src/server/actions` con la identidad del usuario. Las herramientas de escritura solo crean `proposals` o contenido oculto marcado "🤖 Pendiente de revisión".
- **Consecuencia:** cualquier cliente MCP sirve (Claude, ChatGPT, Codex, Antigravity…) y ninguno puede hacer más que su usuario ni saltarse la revisión.

### ADR-012 — Next.js 16 con Cache Components
- **Contexto:** Next.js 16 trae cambios grandes respecto a versiones anteriores (`middleware` pasa a llamarse `proxy`, APIs de petición asíncronas, Turbopack por defecto). La documentación de la versión instalada está en `node_modules/next/dist/docs/` y hay que leerla antes de escribir código (ver `AGENTS.md`).
- **Decisión:** se usa con `cacheComponents` activado. Todo es dinámico salvo que se marque con `"use cache"`. Leer la sesión (cookies) solo puede hacerse dentro de un `<Suspense>`.
- **Regla de seguridad (F-18):** prohibido `"use cache"` / `"use cache: remote"` con datos de un mundo; si hace falta caché por usuario, `"use cache: private"` (vive solo en el navegador de ese usuario).

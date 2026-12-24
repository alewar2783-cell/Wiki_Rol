# DATA_MODEL — Modelo de datos (PostgreSQL / Supabase)

> Esquema conceptual. La fuente de verdad ejecutable son las migraciones en `supabase/migrations/`.
> Convenciones SQL en [CODESTYLE.md](CODESTYLE.md#sql). Reglas de acceso en [PERMISSIONS.md](PERMISSIONS.md).

---

## 1. Convenciones

- PK `id uuid default gen_random_uuid()`.
- Toda tabla de contenido tiene `world_id uuid not null` (aunque sea deducible) → RLS simple e índices por tenant.
- `created_at`, `updated_at timestamptz` (trigger `set_updated_at`), `created_by uuid`.
- Borrado lógico con `deleted_at timestamptz` en `pages`, `blocks`, `worlds`, `campaigns` y `playthroughs` (papelera 30 días; FP.3); el resto, borrado físico en cascada.
- Orden de hermanos: `position text` (índice fraccional, `collate "C"`).
- Columnas de visibilidad (en todo objeto "ocultable"):

| Columna | Tipo | Descripción |
|---|---|---|
| `visibility` | `visibility_level` enum: `gm`, `all`, `custom`, `private` | Declarada. **Por defecto `gm`** (R-06). |
| `visible_to` | `uuid[]` | Solo si `custom`. **Audiencias** declaradas: ids de `campaigns`, `playthroughs`, `characters` y/o `participations` (W-05). |
| `eff_visibility` | `visibility_level` | **Efectiva** (intersección con ancestros). Calculada por trigger. |
| `eff_visible_to` | `uuid[]` | Efectiva y **expandida a ids de `participations`**. Calculada por trigger. Índice GIN. |
| `owner_user_id` | `uuid` | Autor, para `private` (diarios) |

- `expansion_id → expansions` (nullable) en todo objeto que pueda pertenecer a una **expansión (DLC)**: `pages`, `blocks`, `property_definitions`, `templates`, `maps`, `map_layers`, `map_pins`, `timeline_events`. Si no es nulo, el objeto solo existe para las partidas que tienen la expansión activa (PERMISSIONS §3.9).

Ver PERMISSIONS §3 para la expansión de audiencias.

---

## 2. Jerarquía y diagrama

```
                         worlds  (raíz, tenant; dueño = único GM)
          ┌────────────────┼──────────────────────────────────────────────┐
          │                │                                              │
     campaigns        characters (identidad: nombre, retrato,     Lore común del mundo:
          │            trasfondo; player_user_id)                  pages, blocks, collections,
     playthroughs ──┐      │                                       templates, maps, dungeons, calendars,
          │         └──< participations >──┘                       timelines, themes, expansions
          │              (personaje en partida:
          │               ficha de partida, diario,
          │               conocimientos)
          ├──< game_sessions
          ├──< roll_log
          ├──< map_fog          (niebla por partida)
          ├──< timeline_events  (eventos posteriores al inicio de la campaña)
          ├──< playthrough_expansions >── expansions (DLC)
          └──< playthrough_invites

profiles ──< world_members (role: gm | player, active_participation_id)
```

Contenido del mundo (detalle):

```
pages (árbol: parent_id) ──< blocks (árbol: parent_block_id)
   │  │  └──< page_property_values >── property_definitions ──< collections ──< collection_views
   │  └─────< infobox_images
   ├──< links (source: block | property | manual) >── pages
   ├──< graph_positions
   ├──< map_pins >── map_layers ──< maps
   ├──< timeline_events >── timelines ── calendars
   └──< dungeon_pins >── dungeon_rooms >── dungeon_floors >── dungeons   (+ dungeon_doors por piso; solo GM)
        (estado por partida: dungeon_room_states / dungeon_door_states / dungeon_pin_states / dungeon_parties → playthroughs; solo GM)
        (2b: dungeon_fog por (partida, piso) y dungeon_tokens por (partida, mazmorra, participación); solo GM)
        (3: los jugadores leen solo por las funciones get_player_dungeon / list_player_dungeons; ninguna tabla nueva)
assets (Supabase Storage) ◄── referenciado por blocks, infobox, maps, …
```

---

## 3. Tablas

### 3.1 Identidad, mundos y miembros

**`profiles`** — 1:1 con `auth.users`
`id (pk = auth.users.id)`, `display_name`, `avatar_url`, `created_at`.

**`worlds`** — raíz de una historia (W-01)
`id`, `name`, `slug (unique)`, `description`, `cover_asset_id`, `owner_id → profiles`, `settings jsonb`, `created_at`.
El dueño es el **único GM** (R-01).
`deleted_at` (FP.3): en la papelera. Mientras tanto nadie lo ve (`my_world_ids` / `my_gm_world_ids` lo dejan fuera); solo su dueño lo recupera (`restore_world`) desde su panel.
`combat_system` (`text`, `'none'` por defecto, `check` en `'none'` o `'rolleandou'`): el sistema de combate del simulador (parte 1 del Simulador de combate); con `'none'` el simulador no aparece. `combat_stat_map` (`jsonb`, objeto, `{}` por defecto): qué campo de la ficha es cada stat; claves `v`, `precision`, `f`, `dmg`, `dmgD`, `dmgM`, `hp` y `mana`, con valores de la forma `[a-z0-9_]{1,40}`; lo que falta se rellena con las claves del molde Rolleandou (`velocidad`, `precision`, `fuerza`, `dano`, `dano_distancia`, `dano_magico`, `vida`, `mana`). Se escriben solo con el RPC `set_world_combat_settings(p_world_id, p_system, p_stat_map)` (`security definer`, `search_path` vacío): exige ser GM del mundo (`42501`) y valida el sistema y cada clave y valor del mapa (`22023`); `anon` no puede ejecutarla. Migración `20261125120000_combat_settings.sql`.

**`world_members`**
`world_id`, `user_id`, `role member_role` (`gm` | `player`), `active_participation_id → participations` (R-02), `joined_at`.
PK `(world_id, user_id)`. Índice único parcial `(world_id) where role = 'gm'` → un solo GM.
Un jugador se vuelve miembro del mundo al entrar a su primera partida. Check (trigger): `active_participation_id` debe ser una participación de ese jugador en ese mundo.

### 3.2 Campañas, partidas y personajes

**`campaigns`** — un arco de la historia del mundo
`id`, `world_id`, `name`, `description`, `page_id → pages` (página de la campaña en la wiki, opcional), `position`, `status` (`planned` | `active` | `finished`),
`calendar_id → calendars`, `start_day bigint` (**inicio de la campaña** en la línea de tiempo, W-02; **sin lectura directa desde F11c**: se lee con `get_timeline`, ver abajo), `created_at`.
Su tema visual está en `themes` (W-09).
`deleted_at` (FP.3): en la papelera junto con sus partidas y las páginas de su ámbito, todas con la misma hora (así vuelven juntas con `restore_campaign`). Invisible para todos mientras tanto.

**`playthroughs`** — partida: un grupo jugando una campaña
| Columna | Notas |
|---|---|
| `id`, `world_id`, `campaign_id` | |
| `name` | "Los Lobos", "Solo de Ana" |
| `status` | `active` \| `paused` \| `finished` |
| `current_day bigint` | fecha actual del mundo **para esta partida** (TL-08; F11c: **sin lectura directa**, se lee con `get_timeline`) |
| `calendar_id → calendars` | calendario con el que se muestra la fecha |
| `notes_page_id → pages` | carpeta "Notas de la partida" (resúmenes de sesión, notas del GM) |
| `deleted_at` | FP.3: en la papelera con las páginas de su ámbito (misma hora). Sus participaciones dejan de verse y nadie la tiene ya como activa o en curso. |
| `created_at` | |

**`characters`** — identidad del personaje, común a todas sus partidas (W-03)
`id`, `world_id`, `name`, `player_user_id → profiles`, `identity_page_id → pages` (nombre, retrato, trasfondo), `status` (`active` | `retired` | `dead`), `created_at`.

**`participations`** — personaje en una partida
| Columna | Notas |
|---|---|
| `id`, `world_id`, `playthrough_id`, `character_id` | unique `(playthrough_id, character_id)` |
| `sheet_page_id → pages` | **ficha de partida** (stats, vida, inventario, estados) |
| `journal_page_id → pages` | diario de esta participación (R-10) |
| `copied_from_participation_id` | si la ficha se creó copiando otra (informativo) |
| `status` | `active` \| `left` \| `dead` |
| `joined_at` | |

Al crear una participación (trigger), se re-expanden las audiencias de los objetos cuyo `visible_to` contenga su partida, su campaña o su personaje (PERMISSIONS §3.4).

**`playthrough_invites`**
`id`, `world_id`, `playthrough_id`, `code text unique` (8–10 chars sin 0/O/1/I), `expires_at`, `max_uses`, `uses`, `revoked_at`, `created_by`.
Unirse solo vía RPC `join_playthrough(code)` (`SECURITY DEFINER`, valida y suma uso de forma atómica); el GM luego asigna o crea el personaje (❓ R-03).

### 3.2b Expansiones (DLC, W-03)

**`expansions`**
`id`, `world_id`, `name`, `description`, `cover_asset_id`, `created_at`. Solo GM.

**`campaign_expansions`** — en qué campañas está habilitada (X-04: una por una)
`campaign_id`, `expansion_id`, `enabled_at`. PK `(campaign_id, expansion_id)`.

**`playthrough_expansions`** — qué expansiones tiene activas cada partida
`playthrough_id`, `expansion_id`, `active bool`, `activated_at`, `activated_session_id → game_sessions` (en qué sesión se activó), `deactivated_at`.
PK `(playthrough_id, expansion_id)`. Check (trigger): la expansión debe estar habilitada en la campaña de la partida. Al activar/desactivar, un trigger recalcula la visibilidad efectiva de los objetos con ese `expansion_id` (PERMISSIONS §3.9).

### 3.3 Páginas y bloques

**`pages`**

| Columna | Notas |
|---|---|
| `id`, `world_id` | |
| `campaign_id → campaigns` | página de **lore de campaña** (común a las partidas de esa campaña, HIER-10) |
| `playthrough_id → playthroughs` | página **de partida** (notas, resúmenes, diario, ficha de partida) |
| `expansion_id → expansions` | si pertenece a una expansión (DLC) |
| `parent_id → pages` | null = raíz. Se escribe, pero no se lee por la API (F-22) |
| `kind` | `page` \| `folder` |
| `role` | `lore` \| `character_identity` \| `character_sheet` \| `journal` \| `journal_entry` \| `session_summary` \| `playthrough_notes` |
| `participation_id` | para `character_sheet`, `journal`, `journal_entry` |
| `title`, `aliases text[]` | |
| `icon` | uno de la galería (`icon:<clave>`, claves en `src/lib/theme/page-icon-gallery.ts`), un emoji (hasta 16 letras) o `asset:<uuid>` de una imagen del mismo mundo (THEME-05); lo comprueba `pages_icon_check`. Se pide la imagen por `/w/<slug>/imagen/<id>` |
| `cover_asset_id` | |
| `collection_id → collections` | null si no es entrada de colección |
| `template_id → templates` | origen (informativo). No se puede leer por la API: diría a un jugador que existe una plantilla |
| `draft_template_id → templates` | la página es el **borrador** de esa plantilla: siempre `kind = 'item'` y solo GM, uno por plantilla, se borra con ella |
| `session_id → game_sessions` | sesión en la que se escribió (diario, resúmenes) |
| `position` | orden entre hermanos |
| `search_tsv tsvector` | título + alias (generada) |
| visibilidad (§1) | |
| `deleted_at`, timestamps | |

Índices: `(world_id, parent_id, position)`, `(campaign_id)`, `(playthrough_id)`, `(expansion_id)`, GIN `eff_visible_to`, GIN `search_tsv`, trigram en `title`.
Ámbito de una página: mundo (ambos nulos), campaña (`campaign_id`) o partida (`playthrough_id`). Check: como máximo uno de los dos.

Las páginas **no heredan** visibilidad de su padre (S-01). Para jugadores, el árbol se sirve con una RPC que devuelve `visible_parent_id` (ancestro visible más cercano) en lugar de `parent_id`.

**`blocks`**

| Columna | Notas |
|---|---|
| `id`, `world_id`, `page_id` | |
| `parent_block_id → blocks` | null = nivel raíz del lienzo |
| `type text` | ver catálogo §4 |
| `content jsonb` | según tipo (validado con Zod en app + `jsonb` check básico) |
| `props jsonb` | estilo/configuración (color de callout, nº de columnas, ancho…) |
| `position` | |
| `search_text text`, `search_tsv tsvector` | texto plano extraído (trigger) |
| visibilidad (§1) | |
| `updated_by`, `deleted_at`, timestamps | |

Índices: `(page_id, parent_block_id, position)`, GIN `search_tsv`, GIN `eff_visible_to`.

### 3.4 Propiedades, Infobox y colecciones

**`collections`**
`id`, `world_id`, `name`, `icon`, `root_page_id → pages` (carpeta donde viven las entradas), `default_template_id` (no se lee por la API: el GM la pide con `get_default_template_id`).

**`property_definitions`** — definición de una propiedad/columna

| Columna | Notas |
|---|---|
| `id`, `world_id` | |
| `collection_id` | si pertenece a una colección (columna) |
| `page_id` | si es propiedad ad-hoc de una sola página |
| `key` | identificador para fórmulas (`fuerza`), único por colección/página |
| `label` | nombre visible |
| `type` | `text`, `number`, `select`, `multi_select`, `relation`, `formula`, `image`, `audio`, `checkbox`, `date` (F11a), `roll` |
| `config jsonb` | opciones de select, colección destino de relación, expresión de fórmula, formato numérico… |
| `section` | subtítulo de grupo en la Infobox |
| `position` | |
| visibilidad (§1) | **Nivel columna** |

Check: exactamente uno de `collection_id` / `page_id` no nulo.

**`page_property_values`** — valor de una propiedad en una página

`id`, `world_id`, `page_id`, `property_id`, `value jsonb`, visibilidad (§1, **nivel celda/fila de Infobox**; su efectiva = intersección con la de la página y la de la definición).
Unique `(page_id, property_id)`.
Formato de `value` por tipo: `{ "text": TipTapJSON }`, `{ "number": 16 }`, `{ "option_ids": [...] }`, `{ "page_ids": [...] }`,
`{ "asset_id": "..." }`, `{ "checked": true }`, `{ "day": -12034, "precision": "month" }` (`date`), `{ "formula": "1d20+@fuerza" }`.
Las fórmulas no guardan valor (se calculan).

**`infobox_images`**
`id`, `world_id`, `page_id`, `label` ("Fase 1"), `asset_id`, `caption`, `position`, visibilidad (§1).

**`collection_views`**
`id`, `collection_id`, `name`, `kind` (`table` | `gallery` | `timeline`), `config jsonb` (columnas visibles y anchos, filtros, orden, agrupación, propiedades en tarjeta, tamaño de tarjeta), `position`.
Las vistas no tienen visibilidad propia: un jugador ve las vistas pero solo con las filas/columnas que puede ver.

### 3.5 Enlaces y grafo

**`links`**

| Columna | Notas |
|---|---|
| `id`, `world_id` | |
| `kind` | `mention` \| `relation` \| `manual` |
| `source_page_id` | siempre |
| `source_block_id` | si `mention` en bloque |
| `source_property_value_id` | si `mention`/`relation` en propiedad |
| `target_page_id` | |
| `label`, `color`, `directed` | solo `manual` (obligatorias ahí): etiqueta de hasta 60 caracteres, puede ir vacía; color entre `gold`, `red`, `green`, `blue`, `purple`, `white`, `black`, `gray` |
| `created_by`, `visibility`, `visible_to` | solo `manual`: visibilidad propia (`gm`, `all` o `custom`; nace `gm`) |
| visibilidad efectiva | `mention`/`relation`: copiada de la fuente (trigger). `manual`: `eff_*` guarda la propia (expandida a participaciones) y `get_graph` exige además ver origen y destino. |

Las filas `mention`/`relation` las mantienen **triggers** (nunca la app). Las `manual` (F10b) las escribe solo el GM con `create_manual_link`, `update_manual_link` (con `p_swap` para invertir) y `delete_manual_link`: origen distinto del destino, ambas `page` o `folder` del mundo, fuera de la papelera y sin diario; hasta **1 000** por mundo; se permiten varias entre el mismo par. Quedan auditadas y se borran en cascada con sus páginas. No salen en los backlinks.

**`graph_positions`** (F10b) — `world_id`, `campaign_id` (opcional, hoy siempre nulo: deja abierta una disposición por campaña, p. ej. una campaña 30 años antes que otra), `page_id`, `x`, `y` (±100 000), `pinned` (hoy siempre verdadero), `updated_at`. Única por `(world_id, campaign_id, page_id)` con `nulls not distinct`. RLS sin políticas ni permisos directos: se escribe con `pin_graph_nodes` (hasta 500 por llamada) y `unpin_graph_nodes` (lista, o todas), solo GM, y se lee con `get_graph`. «Soltar» **borra** la fila. Sin auditoría.

**Qué hizo la F10a (solo lectura):** no agrega tablas ni columnas. Las migraciones `20261122120000_graph.sql` y `20261122120100_graph_local.sql` suman:
- Índice **`links_world_idx`** sobre `links (world_id)` (para leer el grafo del mundo entero).
- Función **`get_graph(p_world_id, p_center_page_id default null, p_hops default 1, p_collection_ids default null, p_include_orphans default false, p_as_participation default null) returns jsonb`**, `security definer` con `search_path = ''`, sin permiso para `public` ni `anon` y con `execute` para `authenticated` (la tabla `links` no tiene políticas: nadie la lee directo). Devuelve `{nodes, edges, collections, truncated, trimmed, total_nodes}`, o **`null` si quien llama no es miembro del mundo**.
  - **`nodes`** — `id`, `title`, `icon`, `kind` (`page` o `folder`), `collection_id`, `degree`. Son páginas del mundo no borradas, visibles para quien mira (`can_see` sobre la visibilidad efectiva), que no sean de diario (`journal_participation_id` nulo). **Nunca** entran las `item` ni las `ability`, ni la papelera, y los títulos no se enmascaran con «???». Sin conexiones visibles (huérfanas) no salen salvo `p_include_orphans`.
  - **`edges`** — `id` estable, `kind` (`mention` o `relation`), `source`, `target`, `label` (nombre de la propiedad en las relaciones). Mismas reglas que `get_page_backlinks`: en una mención se ven la página origen, el **bloque** y la página destino; en una relación, la origen, la **definición de propiedad**, el **valor** y la destino. Origen distinto del destino; varias menciones entre dos páginas son una sola arista; en las relaciones el id incluye la propiedad. Solo salen aristas con **ambos extremos** entre los nodos devueltos.
  - **`collections`** — `id`, `name`, `count`, solo las que quien mira ve. Un nodo cuya colección no se ve sale **sin colección**. `degree`, `count` y `total_nodes` cuentan solo lo visible.
  - **Tope:** sin página central, si los nodos visibles pasan de **1 500** devuelve `truncated: true`, sin nodos ni aristas, con el total y la lista de colecciones. Con página central devuelve hasta **500** nodos recortados por (distancia, título, id) y marca `trimmed`.
  - **Grafo local:** `p_center_page_id` + `p_hops` (se acota a 1–3). El recorrido es una consulta recursiva **solo sobre aristas visibles**: un camino por una página oculta no cuenta como salto. Un centro oculto, borrado, de otro mundo o inexistente da **la misma respuesta vacía**.
  - **Ver como…:** `p_as_participation` solo lo respeta si quien llama es GM del mundo (reusa `apply_view_as`); un jugador que lo mande no cambia nada.

**Qué cambió la F10b** (migraciones `20261130120000` a `20261130120300`), con la misma firma de `get_graph`:
- **Rendimiento (G-05):** `can_see` de bloques, definiciones y valores se evalúa solo en enlaces con ambos extremos visibles y una vez por elemento distinto; la salida no cambió.
- **Aristas:** se suma `kind: manual` (`id` = `m` + id de la fila). Toda arista trae `color` y `directed` (mención: `null`/`false`; relación: `null`/`true`). Una manual oculta no cuenta para `degree`, huérfanas, tope, `total_nodes` ni saltos.
- **`manage`** (`linkId`, `visibility`, `visibleTo`): solo en las manuales, solo para el GM sin «Ver como…».
- **`positions`** (`id`, `x`, `y`): solo de nodos devueltos; `[]` si `truncated`; ausente en la respuesta vacía de un centro que no se ve.

### 3.6 Plantillas y tema

**`templates`**
`id`, `world_id`, `name`, `description`, `icon`, `collection_id (opcional)`, `role` (para qué tipo de página sirve: lore, ficha de partida, identidad…),
`blocks jsonb` (árbol con tipos, contenido, props y visibilidad relativa), `infobox jsonb` (propiedades, pestañas de imagen),
`created_by`. Solo GM.
- **Tipo y habitual:** `kind` (`character` · `place` · `item` · `knowledge` · `mechanic` · `creature` · `event` · `faction` · `session` · `other`) e `is_default` (una por tipo y mundo; `other` no tiene). El menú «Tarjeta» busca por tipo: la habitual y, si no hay, la primera. `base_key`: de qué plantilla de fábrica salió. Tope: 200 por mundo.
- **Funciones** (todas comprueban que seas el GM; a los demás, la misma respuesta que con un id que no existe): `get_page_templates`, `create_page_template` (desde contenido validado), `save_page_as_new_template`, `save_page_over_template`, `duplicate_page_template`, `set_default_page_template`; el borrador, con `open_template_draft`, `get_template_draft` y `discard_template_draft`.
- **Agregar lo que falta a las páginas que ya existen** (excepción pedida de TPL-03): `preview_template_missing` dice qué datos de la Infobox le faltan a cada página; `apply_template_missing` (o `save_page_over_template_filling`, que guarda y agrega, todo o nada) los suma a las elegidas, **siempre solo GM**, sin tocar textos, bloques ni valores. Queda en un lote (`change_batches.template_id`) que `undo_template_missing` deshace: se queda lo que el GM ya completó o reveló. `get_template_fills` da el último que se puede deshacer.

**`themes`** (W-09)
`id`, `world_id`, `campaign_id` (null = tema base del mundo), `colors jsonb` (14 colores `#rrggbb`), `fonts jsonb` (`display`, `body`: ids de la lista curada), `shape jsonb` (`radius`, `borderWidth`, `shadow`), `background jsonb` (`assetId`, `fit`, `veil`, `fixed`), `preset`, `updated_by`, `updated_at`. Sin CSS libre: se escribe solo con `save_theme` (valida todo) y `reset_campaign_theme`. Además `profiles.use_world_themes` (interruptor personal, `set_use_world_themes`).
Unique `(world_id, campaign_id)`. El tema de una campaña guarda **solo lo que cambia**; se mezcla encima del tema del mundo. El tema mostrado depende de la campaña del contexto (participación activa del jugador o partida en curso del GM).

### 3.7 Fichas, dados y sesiones

**Fichas modulares** (guía FM): la ficha de partida guarda sus datos exactos en tablas propias, no en bloques.

| Tabla | Qué guarda |
|---|---|
| `sheet_templates` | Moldes por mundo: `name`, `preset` (`dnd_simplificado` \| `rolleandou` \| `blank`), `definition` (módulos y campos en JSON), `version`. `worlds.default_sheet_template_id` dice cuál reciben las fichas nuevas. |
| `character_sheets` | Una por participación (`participation_id` único): `page_id` (la página de sus Notas), `template_id`, `applied_version`. |
| `sheet_modules` | Módulos de cada ficha: `key`, `group` (`hud` \| `trasfondo` \| `stats` \| `inventario`), `is_public`, archivado. El módulo `objetos` representa la tabla de objetos: no tiene campos, y su `is_public` decide si un compañero la ve. |
| `sheet_fields` | Campos de cada módulo: `key`, `label`, `kind`, `value` (con la corrección manual dentro, `override`), `formula`, `origin` (molde o jugador), `is_hidden`, archivado. Las monedas son campos `number` con `config.coin_value`, y los espacios son `kind = slot` con `{capacity}`. |
| `sheet_items` | Objetos de una ficha: `name`, `quantity`, `uses`, `types`, `rarity`, `equipped`, `slot_key`, `slot_cost`, `description`, `page_id` opcional, `pending_to_sheet_id` mientras se ofrece a otra ficha, y borrado suave. `catalog_item_id` (de cuál del catálogo salió) no se lee por la API. |
| `sheet_todos` | Pendientes de una ficha, arriba del Diario: `group_name` (puede ir vacío), `body`, `done`. Hasta 200 por ficha. Sin acceso directo: `get_sheet_todos`, `save_sheet_todo`, `set_sheet_todo_done` y `delete_sheet_todo`. |
| `sheet_gm_notes` | Notas secretas del GM sobre una ficha: `title`, `body`. Hasta 100 por ficha. Sin acceso directo: `get_sheet_gm_notes`, `save_sheet_gm_note` y `delete_sheet_gm_note`. Escribirlas no manda `sheet_events` ni abre sesión de juego. |
| `sheet_field_changes` | Campos movidos (`move`), convertidos (`convert`) o pasados a Notas (`note`), con el campo antes y después (`before`, `after`) y `undone_at`. Sirve para deshacer. Se va con el campo si se borra. Sin acceso directo: `get_sheet_field_changes` y `undo_sheet_field_change`. Un campo pasado a Notas queda en `sheet_fields` con `archived_at`. |
| `world_items` | Catálogo del mundo: los mismos datos, más `is_public`. Lo que se toma es una copia independiente. |
| `effect_lines` | Renglones de efecto `{target, step, value}` de un objeto (`sheet_items`), de un objeto del catálogo (`world_items`) o de un estado, con `is_hidden` (lo decide el GM). Sin acceso directo. |
| `sheet_temp_effects` | Efectos temporales de una ficha: nombre, renglones, `rounds` o «hasta descansar», `active`. Sin acceso directo. |
| `sheet_abilities` | Habilidades de una ficha: `name`, `category`, `level`, `range_text`, `description`, `costs` (hasta 5: recurso u objeto), `uses_max`/`uses_current`/`recovery`, `is_active` (pasivas), `starred`, `is_hidden`, `notify`, efecto al usar (`use_name`, `use_kind`, `use_rounds`, `use_mode`), `catalog_ability_id`, `combat` (`jsonb`, nulo si no tiene datos de combate; ver abajo), `page_id` opcional y borrado suave. Sin acceso directo. |
| `sheet_ability_uses` | Cada uso, con lo que cambió (`deltas`: recursos, objetos, usos y efecto) para poder deshacer el último. Sin acceso directo. |
| `world_abilities` | Catálogo de habilidades del mundo: los mismos datos sin los usos que quedan, más `is_public`, su página y `combat` (igual que en `sheet_abilities`). Sin acceso directo. |
| `character_sheets` (mini-fichas) | La misma tabla de las fichas, con `kind` (`character`, `mini` o `model`), `playthrough_id`, `owner_participation_id` (nulo si está suelta), `name`, `portrait_asset_id`, `duration_kind` (`rounds` o `rest`) y `rounds_left`, `starred`, `position`, `dismissed_at` (despedida), `is_public` (solo un modelo) y `source_model_id`. `participation_id` es nulo salvo en un personaje. |

Se leen con `get_sheet` (sin lo oculto para el jugador) y `get_sheet_locked_variables` (solo los nombres que necesita el 🔒).
El inventario se lee y se escribe solo con funciones: objetos (`create_sheet_item`, `set_sheet_item_equipped`…), monedas
(`convert_sheet_currency`), catálogo y entregas (`send_sheet_item`, `accept_sheet_item`, `reject_sheet_item`,
`cancel_sheet_item`). La página de un objeto es `pages.kind = 'item'`, nace cuando alguien va a escribir, y queda fuera de
las listas de la wiki. `definition.itemOptions` guarda las listas de tipos y rarezas del molde, y en `graded` los tipos cuyos
objetos llevan además una categoría: `sheet_items.grade` y `world_items.grade`, de 1 a 10 con un decimal (3,5).
Los efectos van por funciones: `set_effect_lines`, `set_effect_line_hidden`, `get_sheet_effects`, `get_catalog_effect_lines`,
`add_temp_effect`, `update_temp_effect`, `remove_temp_effect`, `advance_sheet_round` y `rest_sheet`. La receta de cálculo
(pasos `{key, label, join, formula}`) está en `worlds.effect_recipe` (`get_world_effect_recipe` / `set_world_effect_recipe`) y,
si la ficha tiene la suya, en `character_sheets.effect_recipe` (`set_sheet_effect_recipe`). Los efectos de un estado viven en
`config.effects` de su campo. El cálculo (`resolveSheetEffects`) es código puro y no guarda nada.
**Datos de combate de una habilidad (simulador, parte 2a):** `sheet_abilities.combat` y `world_abilities.combat` (`jsonb`, nulos por
defecto) guardan la parte de combate: un objeto con `type` (`attack` o `buff`), objetivo, modificadores, efectos al golpear y
concentración. La base solo exige la forma mínima (`combat_ability_is_valid`: nulo, o un objeto con `type` de ataque o de
beneficio y poco texto, con una restricción `check` en cada tabla); el esquema estricto vive en la app (zod,
`src/lib/combat/ability-schema.ts`). Se escriben solo con `set_sheet_ability_combat` (quien edita esa ficha) y
`set_world_ability_combat` (solo el GM); un dato inválido da `22023`. **Un compañero de partida no recibe `combat`**
(`sheet_ability_json` lo omite para `p_viewer = 'mate'`). **Todos los caminos que copian habilidades conservan `combat`:**
`take_world_ability` (tomar del catálogo), `save_sheet_ability_to_catalog`, `build_participation_sheet` (ficha de otra
partida) y `sheet_copy_content` (copiar una mini-ficha e invocar un modelo). Migración `20261129120000_combat_abilities.sql`.
Las habilidades también van por funciones: `get_sheet_abilities`, `create_sheet_ability`, `update_sheet_ability`,
`set_sheet_ability_hidden`, `delete_sheet_ability` y `restore_sheet_ability`, `use_sheet_ability` y `undo_sheet_ability_use` (un
uso es atómico), y para el catálogo `get_world_abilities`, `create_world_ability`, `update_world_ability`,
`set_world_ability_public`, `delete_world_ability`, `take_world_ability` y `save_sheet_ability_to_catalog`. `effect_lines` suma
`ability_id`, `catalog_ability_id` y `ability_part` (`passive` o `use`): los renglones pasivos entran en `get_sheet_effects` con
origen «habilidad»; los de «al usar» viven en el efecto temporal que se crea (`sheet_temp_effects.ability_id`).
`advance_sheet_round` y `rest_sheet` también recuperan usos. El aviso de un uso es una entrada de `roll_log` con
`kind = 'use'`. En el mundo, `worlds.ability_use_policy` (`warn` o `block`); en la ficha,
`character_sheets.extra_ability_categories`; en el molde, `definition.abilityOptions.categories`. Un recurso con
`config.negative` baja hasta `1 − su máximo` (`sheet_resource_floor`).
Las mini-fichas van por funciones: `create_mini_sheet`, `update_mini_sheet`, `dismiss_mini_sheet`, `restore_mini_sheet`,
`release_mini_sheet`, `assign_mini_sheet` (solo GM), `delete_mini_sheet`, `set_mini_portrait`, `get_owned_minis` y
`get_playthrough_minis` (tarjetas ya filtradas por quien mira, con `mini_card`), y para el catálogo `get_world_minis`,
`create_world_mini`, `set_world_mini_public`, `delete_world_mini`, `take_world_mini` y `save_mini_as_model`. Los moldes
tienen `sheet_templates.kind` (`character` o `mini`) y cuatro de fábrica (`mini_invocacion`, `mini_companero`, `mini_objeto`,
`mini_aliado`); `worlds.mini_models_folder_id` guarda la carpeta oculta de los modelos. Los límites son 40 mini-fichas vivas
por partida, 20 por personaje y 100 modelos por mundo (error `mini_limit`). `advance_sheet_round` y `rest_sheet` también
descuentan la duración de las mini-fichas del personaje y devuelven cuáles se despidieron (`minisEnded`).
Se escriben con `change_sheet_field`, `add_sheet_field`, `update_sheet_field`, `delete_sheet_field`, `set_sheet_field_hidden` y
`set_sheet_module_public`. Los moldes se editan con `save_sheet_template` y se aplican con `preview_sheet_template_apply` y
`apply_sheet_template`. El retrato es del personaje: `set_character_portrait`.

Los bloques `counter`, `progress`, `status_list` y fórmula siguen disponibles en cualquier página, con su valor en `content`.
Se exponen como variables por su `content.key`.

**Crear una ficha de partida** (HIER-05, F5.5): RPC del GM `create_participation_sheet(participation, template?, copy_from?)`.
Crea la página (de la partida, revelada a esa participación) dentro de la carpeta `playthroughs.sheets_folder_id` y la
enlaza en `participations.sheet_page_id`: en blanco, desde una plantilla o **copiando** la ficha de otra participación del
mismo personaje (bloques, propiedades e imágenes; las imágenes se **referencian**, no se duplican los archivos; audiencias
re-mapeadas según F-25). Es una copia única: después cada ficha evoluciona por separado.

**Ficha automática al unirse** (FP.4): `join_playthrough` crea la ficha de la participación (si no tiene una viva) con
`campaigns.sheet_template_id`. La parte que hace la página es interna (`build_participation_sheet`, `instantiate_template`,
sin permiso para `authenticated`); `create_participation_sheet` y `create_page_from_template` comprueban que seas GM y la llaman.

**Direcciones de página** (FP.4): `/w/<mundo>/p/<título>-<8 últimos caracteres del id>`. El título es decorativo; la página
se busca con `resolve_page_short_id(world_slug, short_id)` (security invoker: respeta RLS; índice `pages_short_id_idx`).
Las direcciones con el id completo siguen funcionando.

**Direcciones lindas** (T11, [PLAN-ENLACES](PLAN-ENLACES.md); migración `20261231150000`): `/fichas/<partida>/<nombre>`, `/p/<título>` y `/p/<campaña o partida>/<título>`.
No se guarda ninguna dirección: se calculan con `address_slug(texto)` (igual que `slugify`; índice `pages_address_idx`), así que cambiar un nombre la cambia.
`resolve_sheet_address` / `resolve_page_address` devuelven lo que ve quien pregunta (0, 1 o varias, hasta 20) y `get_sheet_address` / `get_page_address`, la dirección linda de algo o `null` si le queda el código: hay otra igual a la vista, el nombre es solo de símbolos, el título termina como un código o el personaje se llama «Importar».
`page_title_taken(world, title)`: ¿ya hay una página con ese título entre las que ve?

**Diario de viaje** (F6.1, DIA-01/02; cuaderno privado desde FP.5): una carpeta por participación
(`participations.journal_page_id`) dentro de la carpeta "Diarios" del mundo (`worlds.journals_folder_id`); sus secciones
son páginas con `journal_participation_id`, `owner_user_id` del jugador, `visibility` `private` (autor + GM) o `custom`
(compartida: `visible_to` = la participación del autor + compañeros de su partida; el check
`pages_journal_entry_not_public` impide `all`), y `session_id` (sesión en curso al crearla, SES-02). Se crean y cambian con
`open_journal`, `create_journal_entry` (al final, siempre privada), `rename_journal_entry`, `share_journal_entry(página,
participaciones[])` (vacío = privada), `add_journal_note(participación, texto, título)` (nota rápida: a la sección de la
sesión en curso o de las últimas 12 h, o a una nueva) y `trash_journal_entry`. El cuaderno se lee con
`journal_notebook(carpeta)` (secciones visibles en orden, con su última escritura y, solo para el autor y el GM, con quién
se comparten); `journal_companions(participación)` da los compañeros y `journal_page_info(página)` si una página es un
cuaderno o una sección. El jugador escribe sus bloques con `apply_block_ops` gracias a la regla `blocks_write_journal`.

**`journal_sends`** (T6b, NFR-04c): qué se recibió de lo escrito en el diario sin internet. `user_id` + `id` (clave: el id lo
elige el dispositivo), `world_id`, `asked_page_id` (el capítulo donde se escribió), `page_id` (donde quedó), `clash` (en la web
decía otra cosa) y `received_at`. No guarda el texto, nadie la lee ni la escribe directamente y no se exporta. La llena
`receive_journal_send(id, participación, escrito el, título, marca, bloques[], capítulo?, párrafo?, versión vista?)`, una cosa
por llamada y entera o nada: repetir un id responde lo mismo y no escribe. Sin capítulo ni párrafo es una nota nueva, que va al
capítulo de cuando se escribió (el de esa sesión o el de las 12 h de antes) o abre uno con esa fecha. Con capítulo, va al final.
Con párrafo, lo cambia si su `updated_at` es el que se vio; si no, deja el de la web y agrega el otro debajo, con la marca. Si
el capítulo ya no está, va a uno nuevo. Todo lo que agrega nace `private`. Solo texto, títulos y listas, sin menciones.

**`sheet_sends`** (T6c, NFR-04c): qué cambios de la ficha hechos sin internet ya se aplicaron. `user_id` + `id` (clave: el id lo
elige el dispositivo), `world_id`, `made_id` (el objeto o la habilidad que creó, para que lo que se le cambió después lo nombre
por el id del envío) y `received_at`. No guarda el cambio, nadie la lee ni la escribe directamente y no se exporta. La llena
`receive_sheet_sends(ficha, cambios[])`, que recibe la lista en orden y responde por cada uno `applied`, `changed` (en la web
dice otra cosa), `confirm` (usar esa habilidad dejaría algo bajo 0) o `failed`. No tiene reglas propias: cada cambio llama a la
función que usa la web (`change_sheet_field`, `update_sheet_item`, `use_sheet_ability`…). Los números traen
`delta` y se suman a lo que haya; lo demás trae `value` y `seen`. Uno que falla no frena a los demás, y uno repetido no se
aplica de nuevo. En la auditoría todo queda en un lote con `via = 'offline'`.

**Usar la ficha** (F5.5): el jugador cambia valores con `use_sheet_block(block, change)` (contador/barra `{value}`, casillas
`{index, on}`), solo en la ficha de **su** participación y en bloques que ve. Un trigger en `blocks` deja un aviso en
**`sheet_events`** (`world_id`, `page_id`, sin datos; en `supabase_realtime`; lo lee quien puede ver la página) cada vez que
cambia el valor de un contador, barra o casillas.

**`game_sessions`** (D-07)
`id`, `world_id`, `playthrough_id`, `number int` (automático, único por partida), `title`, `started_at`, `ended_at` (null = en curso),
`world_day bigint` (fecha del mundo en esa sesión, opcional), `summary_page_id → pages` (no se lee por la API: `get_session_summaries` da los que quien mira puede abrir).
`auto_created bool` (sesión automática, AUDIT-05: la abre `touch_game_session` al tirar dados o al mover un jugador su ficha sin sesión; se cierra sola tras 3 h sin actividad) y `last_activity_at`. El GM las ordena con `rename_game_session` y `merge_game_session`; el informe sale de `get_session_report` y el panel de auditoría de `get_audit_log` (los dos solo GM).
Índice único parcial `(playthrough_id) where ended_at is null` → una sola sesión activa por partida. Lectura: todos los miembros del mundo (W-06);
escritura: solo con las RPC del GM `start_game_session` (número automático, crea la página de resumen oculta dentro de la carpeta
`playthroughs.sessions_folder_id`, que se crea la primera vez) y `end_game_session`.

**`playthrough_session_templates`**: `world_id`, `playthrough_id`, `template_id → templates`; clave `(world_id, playthrough_id)`. Con qué plantilla
crea `start_game_session` la página de resumen. Sin fila, o si la plantilla es de una expansión que esa partida no tiene activa, nace en
blanco. Se borra con la partida o con la plantilla. Solo GM.

**`roll_log`**

| Columna | Notas |
|---|---|
| `id`, `world_id`, `playthrough_id`, `created_at` | las tiradas son **de una partida** |
| `user_id`, `participation_id` | quién (null en `participation_id` si tira el GM; null en `user_id` si la persona borró su cuenta o si la tirada vino de un ZIP, A8b) |
| `session_id → game_sessions` | sesión activa al tirar |
| `source_label` | "Ataque con Espada" |
| `source_page_id`, `source_block_id` | desde dónde (nullable si bandeja libre) |
| `expression` | fórmula ya resuelta (`3d20kh1 + 3`) |
| `original_formula` | tal como estaba en la ficha (`3d20kh1 + @fuerza`) |
| `modifiers jsonb` | `[{ "op": "+", "value": 3, "label": "ventaja táctica" }, { "op": "*", "value": 2, "label": "crítico" }]` |
| `dice jsonb` | los dados que salieron, por término y en orden: `[[17, 4, 9], [3]]` (el total y el desglose se calculan al leer, ADR-006) |
| `visibility` | `all` (la partida) \| `gm` (oculta) \| `private` (autor + GM) |
| `offline_id` | null, o el id que le puso el celular si se tiró sin internet (T6d). Único por persona y mundo: repetir el envío no crea otra. No sale por la API: `get_roll_log` y `get_session_report` devuelven solo `offline` |

Sin `INSERT` ni `SELECT` para `authenticated`: se escribe con la RPC `roll_dice` (que tira los dados) y se lee con `get_roll_log` (ADR-006).
Las hechas sin internet entran con `receive_offline_roll` (T6d), de a una y solo para el personaje propio: comprueba con `is_valid_roll` que
la fórmula se lea y que los dados sean los que pide (mismas reglas que `engines/formula`), que la fecha no sea futura (perdona 5 minutos)
ni de hace más de 30 días, y la guarda con su hora real en la sesión que había entonces, sin abrir ninguna. Una privada no deja aviso en
`roll_events`. La marca también la lee la IA de cada uno (`ai_rolls`).
`roll_dice` apunta la tirada en la sesión en curso de la partida (`session_id`). `get_roll_log` devuelve el número y el título de la
sesión de cada tirada y se pide por páginas (`p_before`). El GM borra tiradas con `clear_roll_log` (todo, una sesión o las de fuera
de sesión; LOG-05).

**`roll_events`** — aviso de tiempo real "el registro de la partida cambió" (tirada nueva, sesión iniciada o terminada, tiradas borradas) (`world_id`, `playthrough_id`, `created_at`), sin datos de la
tirada; está en la publicación `supabase_realtime` y lo leen los participantes de la partida y el GM.

### 3.8 Archivos

**`assets`** — metadatos; el archivo vive en **Supabase Storage** (ADR-007)
`id`, `world_id`, `storage_path` (`{world_id}/{asset_id}.{ext}`), `kind` (`image` | `audio` | `map` | `other`), `mime`, `size_bytes`,
`width`, `height`, `duration_s` (audio, F8a: segundos, > 0 o nulo), `uploaded_by`, `created_at`, `deleted_at` (papelera 30 días, ROLL-02).
Un audio (`kind = 'audio'`) no tiene miniatura (`thumb_path` nulo) y vive en `{world_id}/{asset_id}.{mp3|ogg|wav|m4a}`. El bucket `world-assets` acepta WebP y los formatos de audio, hasta 30 MiB (F8b; el audio sigue limitado a 20 MB en la app).
Un mapa (`kind = 'map'`) guarda `width` y `height` reales y, opcionalmente, `thumb_path` (miniatura de 480 px).
Una imagen **resultado de una edición** (F9a) es un asset nuevo con su propia fila: `kind = 'image'` si la usa un bloque de imagen y `kind = 'map'` si es la base o una capa de un mapa (la subida directa de F8b recibe el `kind`); mismas medidas que la original, WebP y miniatura de 480 px.
Vista `world_storage_usage` (suma de `size_bytes` por mundo) para el panel de uso.

**`image_edits`** (F9a, no destructivo) — una fila por cada imagen **resultante** de una edición; solo el GM la lee y la escribe.
`asset_id` (pk, el archivo nuevo que salió de «Aplicar»), `world_id`, `source_asset_id` (la **original** sobre la que se aplican las ediciones), `annotations jsonb` (arreglo de formas), `filters jsonb` (objeto de parámetros), `width`, `height`, `created_by` (por defecto `auth.uid()`), `created_at`. No hay `update`: una edición nueva es otra fila con otro `asset_id`.
- Claves foráneas compuestas `(asset_id, world_id)` y `(source_asset_id, world_id)` a `assets (id, world_id)`: ambos archivos del mismo mundo. Borrar el asset resultado borra la fila (`on delete cascade`); borrar la original no.
- Checks: `source_asset_id <> asset_id`; `annotations` es un arreglo de **≤ 400** elementos y pesa **< 262 144** bytes (`jsonb::text`); `filters` es un objeto de **< 4 096** bytes; `width` y `height` entre 1 y **4 096**. Las comparaciones usan `case jsonb_typeof(...)` para dar siempre `false` y no un error si el tipo está mal.
- Disparador `BEFORE INSERT` (`security definer`): primero comprueba que quien escribe sea GM del mundo (`42501`; el servidor sin sesión pasa); la **raíz** es simétrica (la `source` no puede ser a su vez el resultado de otra edición y el `asset_id` no puede ser ya la `source` de otra); `width` y `height` deben coincidir con los de `assets` (un asset sin medidas se rechaza). Las búsquedas en `assets` se limitan al mismo mundo para que los mensajes de error no filtren datos de otro.
- Formas (validadas con Zod en el navegador y en el servidor, coordenadas recortadas a la imagen y redondeadas a 1 decimal): `pencil` (`points`, ≤ 2 000 números), `line` y `arrow` (4 números), `rect`, `ellipse` y `text` (≤ 200 caracteres); todas con `id`, `color` (`#rrggbb` en minúsculas) y grosor (1–40) o `fontSize` (8–200); hasta **400** formas y **240 000 bytes** en total (`jsonb::text`, medido en el servidor antes de subir).
- Filtros: `brightness` (−1…1), `contrast` (−100…100), `saturation` (−1…1), `hue` (−180…180), `sepia` y `grayscale` (sí/no), `pixelate` (0 o 2…40), `posterize` (0 o 2…32) y `tint` (`null` o `{ color, amount 0…1 }`).
- El apuntador es el del destino: `blocks.content.asset_id` (bloque de imagen, conservando el pie), `maps.base_asset_id` (con el mismo `width`/`height`) o `map_layers.asset_id`. «Volver a la original» reapunta a `source_asset_id` sin borrar nada.
- Auditoría con `audit_row('asset_id')` (la tabla no tiene `id`).

### 3.9 Mapas

**`maps`** (F8b) — `id`, `world_id`, `name` (1–120), `page_id` (opcional, `on delete set null`), `base_asset_id`, `width`, `height` (1–8 000, en píxeles de la imagen), `expansion_id` (opcional: **solo el mapa** puede ser de una expansión; sus capas y pines la heredan), `visibility` (por defecto `gm`; nunca `private`), `visible_to`, `eff_visibility`, `eff_visible_to`, `eff_owner_user_id` (calculadas por disparadores), `created_at`, `updated_at`. Límites: 12 capas y 300 pines por mapa.
**`map_layers`** (F8b) — `id`, `world_id`, `map_id`, `name` (1–60), `kind` (`image`; `annotations` queda reservado: las capas de anotaciones vivas no se hicieron en la F9a), `asset_id`, `position` (clave fraccionaria de texto, orden de apilado), `opacity` (0–1), visibilidad como el mapa. Borrar un mapa borra sus capas y pines; borrar una capa borra sus pines.
**`map_fog`** (F9b) — la niebla de guerra de **un mapa para una partida**; sin fila, no hay niebla y el mapa se ve entero. **Una niebla por partida**: cada grupo ha explorado zonas distintas. Solo visual (S-05).
`map_id` y `playthrough_id` (**clave primaria** compuesta), `world_id`, `cols`, `rows` (1–512 celdas), `cell` (1–8 000, píxeles de la imagen del mapa que mide cada celda), `mask` (**texto base64**), `updated_at`, `updated_by` (por defecto `auth.uid()`, `on delete set null`).
- **La máscara es una grilla de bits:** un bit por celda (`1` = revelada, `0` = oculta), empaquetada en bytes y escrita en base64. El lado mayor tiene como máximo 512 celdas: `cell = ceil(max(ancho, alto) / 512)`, `cols = ceil(ancho / cell)`, `rows = ceil(alto / cell)`. Pesa como mucho 32 KB (≈ 44 KB en base64), tantos trazos como haga el GM; no usa Storage.
- Claves foráneas compuestas `(map_id, world_id)` → `maps (id, world_id)` y `(playthrough_id, world_id)` → `playthroughs (id, world_id)`, ambas `on delete cascade`: borrar el mapa o la partida borra su niebla. Índices por partida y por mundo.
- Checks: `cols` y `rows` entre 1 y 512; `cell` entre 1 y 8 000; `mask` solo con caracteres base64 (`^[A-Za-z0-9+/]*={0,2}$`) y de **longitud exacta** `4 × ceil(ceil(cols × rows / 8) / 3)`.
- Disparador `BEFORE INSERT OR UPDATE` (`security definer`): primero comprueba que quien escribe sea GM del mundo (`42501`; el servidor sin sesión pasa) y después que la grilla corresponda al mapa (`cols = ceil(width / cell)` y `rows = ceil(height / cell)`; si no, `23514`). En un `UPDATE` pone `updated_by` (el cliente no tiene permiso sobre la columna). Otro disparador mantiene `updated_at`.
- **Disparador de aviso** (`AFTER INSERT OR UPDATE OR DELETE`, `security definer`): inserta una fila en `map_fog_events` por cada alta, cambio o baja, y de paso borra los avisos de más de una hora.
- **Disparador en `maps`** (`AFTER UPDATE OF width, height`, solo si alguna de las dos cambia): **borra todas las nieblas de ese mapa**, porque la grilla ya no corresponde a la imagen. El disparador de baja avisa a los jugadores para que vuelvan a pedirla; el GM la activa de nuevo.
- Auditoría con `audit_row('map_id', 'playthrough_id')`: cada versión guarda la máscara completa (hasta ≈ 88 KB entre el valor viejo y el nuevo), sin retención propia (QUESTIONS, M-25).
- Permisos por columna: el cliente solo inserta `map_id`, `playthrough_id`, `world_id`, `cols`, `rows`, `cell` y `mask`, y solo actualiza `cols`, `rows`, `cell` y `mask` (mapa, partida y mundo no se cambian: se borra y se crea otra). Ver PERMISSIONS §3.6.
**`map_fog_events`** (F9b) — aviso de tiempo real «la niebla de este mapa y esta partida cambió»: `id` (bigint), `world_id`, `map_id`, `playthrough_id`, `created_at`. **Sin datos de la niebla** (nunca la máscara) y **sin claves foráneas a propósito**, para que el disparador de baja no falle cuando el borrado viene en cascada de un mapa, una partida o un mundo. Nadie escribe directo: solo el disparador de `map_fog`. Está en la publicación `supabase_realtime` y lo leen los jugadores de esa partida y el GM, como `roll_events`; cada cliente vuelve a pedir su niebla con sus permisos.
**`map_pins`** (F8b) — `id`, `world_id`, `map_id`, `layer_id` (opcional, de ese mismo mapa: clave foránea compuesta `(layer_id, map_id)`), `x`, `y` (píxeles de la imagen base: `x` hacia la derecha, `y` hacia abajo; un disparador exige que caigan dentro de `width`×`height`), `label` (≤ 80), `icon` (22 íconos de una lista fija + `page` = «ícono de la página»), `color` (8 colores fijos), `target_page_id` o `target_map_id` (como mucho uno), visibilidad como el mapa (se puede revelar a una partida concreta). Un pin sin capa hereda del mapa.
Las columnas de visibilidad (`visibility`, `visible_to`, `eff_*`) **no son legibles** para `authenticated`: el GM las lee con la función `map_visibility_info(p_map_id)`.

### 3.9b Misiones / eventos predeterminados (T-04, hecho en F11d)

Migraciones `20261204120000_quests.sql` y `20261204120100_requests_from_quests.sql`. Las tres tablas tienen RLS (solo GM) y auditoría.

**`quests`** — biblioteca de la campaña
`id`, `world_id`, `campaign_id` (no cambia), `title` (1–120), `page_id → pages` (la descripción; `on delete set null`; una página existente, no se crea desde la misión), `requirements text` y `rewards text` (≤ 1000), `suggested_start_day`, `suggested_end_day` (ventana opcional: el fin necesita inicio y no puede ser anterior), `expansion_id`, `position`, `created_at`, `updated_at`. Máximo **200 por campaña** (`23514`). Una misión no deja rastro en el historial de su página.

**`quest_links`** — `from_quest_id`, `to_quest_id`, `kind` (`unlocks` | `requires`). Solo ayuda visual. Las dos misiones son de la **misma campaña**; únicos por `(from, to, kind)`; máximo **400 por campaña** (`23514`).

**`playthrough_quests`** — estado de cada misión en cada partida
`playthrough_id`, `quest_id`, `status` (`hidden` | `available` | `active` | `completed` | `failed` | `discarded`), `timeline_event_id → timeline_events` (el evento propuesto; `on delete set null`), `updated_at`. PK `(playthrough_id, quest_id)`. **Sin fila = oculta**: no se crean filas solas al crear una misión ni una partida (se crean al cambiar un estado). Solo hay fila para partidas de la campaña de la misión. La página de una misión **no se revela sola**.

- **Funciones:** `set_quest_status(playthrough, quest, status, event_id default null)` (solo GM, `42501`; el estado se escribe solo así: no hay `insert`/`update` directo sobre `playthrough_quests`; un `event_id` nulo conserva el evento ya guardado) y `get_quest_diary(world, p_as_participation default null)` (lo que leen los jugadores: ver PERMISSIONS §3.10; el GM sin «Ver como…» recibe `[]`).
- **`get_quest_diary`** devuelve `[{playthroughId, playthroughName, campaignName, quests: [{id, title, status, requirements, rewards, page, links}]}]` con `page` = `{id, title, icon}` | `{hidden: true}` | `null`, y `links` = `[{kind, otherId, otherTitle, direction}]`.
- **Pedir desde un «???»:** `knowledge_requests.source_quest_id → quests` (`on delete set null`) y las funciones `player_quest(partida, misión)` y `request_from_quest(partida, misión, mensaje, pruebas)` (§3.13).
- Las columnas con `grant insert/update` de estas tablas son una **foto** (como en §3.10): si se agrega una columna a `quests`, hay que darle también el grant.

### 3.9c Mazmorras (etapa 1, editor del GM)

Cinco tablas que **solo lee y escribe el GM del mundo** (sin columnas de visibilidad: la visibilidad en cadena llegará en la etapa 3). Todas llevan `world_id` (con clave foránea al mundo, `on delete cascade`), claves foráneas **compuestas** `(…, world_id)` hacia su padre, `unique (id, world_id)`, `created_at`/`updated_at` y auditoría (`audit_row()`). Migración: `supabase/migrations/20261123120000_dungeons.sql`.

**`dungeons`** — `id`, `world_id`, `name` (1–120, sin contar espacios de los bordes), `description` (≤ 2000, por defecto vacía), `page_id` (opcional: página asociada; clave `(page_id, world_id)` → `pages`, `on delete set null (page_id)`).
**`dungeon_floors`** — `id`, `world_id`, `dungeon_id` (`on delete cascade`), `name` (1–60), `position` (clave fraccionaria de texto, `collate "C"`, por defecto `a0`: orden de los pisos), `cols`, `rows` (1–60 casillas). También `unique (id, dungeon_id)`.
**`dungeon_rooms`** — `id`, `world_id`, `floor_id` (`on delete cascade`), `x`, `y` (≥ 0), `w`, `h` (≥ 1), todos en casillas: `x` hacia la derecha, `y` hacia abajo, origen arriba a la izquierda; una sala ocupa `[x, x+w) × [y, y+h)`. `name` (≤ 80; **puede ir vacío** y la pantalla muestra «Sala»), `room_type`, `danger`, `light`, `length_text`, `width_text`, `height_text` (≤ 20 cada uno, texto libre como «6 m»), `read_aloud`, `description`, `gm_notes` (≤ 4000 cada uno). Un pasillo es una sala con `room_type = 'corridor'`.
**`dungeon_doors`** — `id`, `world_id`, `floor_id` (`on delete cascade`), `x`, `y` (≥ 0), `side` y `kind`. **`(x, y, 'n')` es el borde entre las casillas `(x, y-1)` y `(x, y)`; `(x, y, 'w')` es el borde entre `(x-1, y)` y `(x, y)`**: así cada borde tiene una sola forma de escribirse. Única por `(floor_id, x, y, side)`.
**`dungeon_pins`** — `id`, `world_id`, `room_id` (`on delete cascade`), `dx`, `dy` (≥ 0: posición **relativa a la esquina de su sala**; los dos o ninguno, `null` = «sin lugar fijo»), `kind`, `label` (≤ 80), `quantity` (1–999, por defecto 1), `notes` (≤ 2000), `target_page_id` (opcional, `on delete set null (target_page_id)`), `target_floor_id` (opcional, **solo si `kind = 'stairs'`**, `on delete set null (target_floor_id)`). Una escalera lleva a una página **o** a un piso; el formulario no deja guardar las dos (la base solo exige que el piso sea de la misma mazmorra).

**Valores cerrados** (`check` en la base, listas en `src/lib/dungeons/types.ts`):

| Columna | Valores |
|---|---|
| `room_type` (por defecto `chamber`) | `entrance`, `corridor`, `chamber`, `treasure`, `boss`, `rest`, `other` |
| `danger` (por defecto `safe`) | `safe`, `low`, `medium`, `high`, `deadly` |
| `light` (por defecto `dim`) | `dark`, `dim`, `lit` |
| puerta `side` | `n`, `w` |
| puerta `kind` (por defecto `normal`) | `normal`, `locked`, `secret` |
| pin `kind` | `enemy`, `loot`, `trap`, `puzzle`, `npc`, `object`, `note`, `stairs` |

**Límites por conteo** (disparadores `BEFORE INSERT`, que bloquean la fila padre con `for update` para que dos altas a la vez no se cuelen): **20 pisos** por mazmorra, **200 salas** y **400 puertas** por piso, **40 pines** por sala. Todos fallan con `23514`.

**Reglas que hace cumplir la base** (aunque el navegador mande otra cosa; los disparadores y ayudantes (`dungeon_door_is_valid`, `dungeon_*_check_*`, `dungeon_rooms_cleanup_doors`, `dungeon_rooms_reset_pins_outside`) son `security definer` con `search_path` vacío y sin permiso de ejecución para clientes; `dungeon_forbid_column_change` es un disparador común (no `definer`, con `search_path` vacío) y `replace_floor_content` es `security invoker`, descrita abajo):
- **Superposición:** restricción de exclusión `dungeon_rooms_no_overlap` (`exclude using gist` sobre `floor_id` con `=`, `int4range(x, x+w)` con `&&` e `int4range(y, y+h)` con `&&`). Necesita la extensión **`btree_gist`** (se crea `with schema extensions`). Dos salas pegadas sí pueden estar. Error `23P01`.
- **Sala dentro de la grilla:** `x + w ≤ cols` e `y + h ≤ rows` (`dungeon_rooms_check_inside`, antes de insertar o de cambiar `x`, `y`, `w`, `h`, `floor_id`).
- **Achicar la grilla de un piso** (`cols` o `rows`) falla si deja salas afuera.
- **Puerta válida:** sus dos casillas pertenecen a **dos salas distintas** del mismo piso (función `dungeon_door_is_valid`); se comprueba al insertar o cambiar la puerta.
- **Limpieza de puertas:** al mover, redimensionar o borrar una sala se borran **todas** las puertas del piso que dejaron de ser válidas (las que siguen siéndolo no se tocan). Crear una sala no invalida nada, por eso no hay disparador de alta.
- **Pin dentro de su sala:** `dx < w` y `dy < h`. Si la sala se achica, los pines que quedan afuera pasan a `dx = dy = null` (no se borran).
- **Escalera en la misma mazmorra:** el piso destino pertenece a la misma mazmorra que la sala del pin.
- **Columnas inmutables** (disparador `dungeon_forbid_column_change`, error `23514`): `world_id` en las cinco tablas, `dungeon_id` de un piso, `floor_id` de una sala o puerta y `room_id` de un pin. Sin esto, mover una fila a otro padre esquivaría la regla de la escalera y los límites por conteo. Para pasar algo a otro padre se borra y se crea de nuevo.

**`replace_floor_content(p_floor_id uuid, p_rooms jsonb, p_doors jsonb)`** — `security invoker`: borra las puertas, las salas (y, en cascada, sus pines) del piso e inserta las nuevas **en una sola transacción**, bloqueando antes la fila del piso. `p_rooms = [{x, y, w, h, name, room_type}]` y `p_doors = [{x, y, side, kind}]` (`name`, `room_type` y `kind` tienen valor por defecto). Lo usa solo el generador. **Desde Mazmorras 1b** cada sala acepta además claves opcionales: `danger`, `light`, `length_text`, `width_text`, `height_text`, `read_aloud`, `description` y `pins` (arreglo de `{dx, dy, kind, label, quantity, notes}`); sin ellas se comporta como antes. Reemplaza lo que había, así que **descarta los textos y los pines viejos** del piso. Un jugador, `anon` o un piso inexistente o de otro mundo reciben `42501`; si algo falla (también un valor fuera de rango: `23514`), no cambia nada.

**`replace_room_content(p_room_id uuid, p_content jsonb)`** (Mazmorras 1b) — `security invoker`: cambia el contenido de **una** sala y reemplaza sus pines **en una sola transacción**, bloqueando antes la fila de la sala. `p_content` lleva las mismas claves opcionales de arriba, salvo el nombre, el tipo, las notas del GM y el rectángulo, que nunca toca. Un campo que no viene se queda como estaba; con `pins` ausente los pines no se tocan y con `pins: []` se borran todos. Un jugador, `anon`, una sala inexistente o de otro mundo reciben `42501`; un valor inválido (peligro `x`, 41 pines, cantidad 0, pin fuera de la sala) falla con `23514` y no cambia nada. Migración `20261124120000_dungeon_generated_content.sql`.

**Permisos (RLS):** una política `*_gm` por tabla (`for all to authenticated`, `using` y `with check` con `world_id = any (my_gm_world_ids())`) y `revoke all … from anon, authenticated` seguido de `grant select, insert, update, delete` a `authenticated`. Un jugador o alguien de afuera no lee ninguna fila y, al escribir, obtiene `42501` (insertar) o 0 filas (actualizar o borrar). Ver PERMISSIONS §3.10.

**Errores de la base que la app traduce:** `23P01` (se superpone), `23514` (valor o geometría inválidos, límite superado, columna inmutable), `23503` (página de otro mundo), `42501` (sin permiso).

### 3.9d Mazmorras (etapa 2a, estado por partida)

Cuatro tablas de **estado por partida**, más los avisos de tiempo real, más una columna y una función. Siguen siendo **solo del GM**. Migración `supabase/migrations/20261126120000_dungeon_play_state.sql`; pruebas `supabase/tests/dungeon_play_state.test.sql`. No toca `maps`, `map_fog` ni `map_fog_events`.

Todas llevan `world_id`, `created_at`/`updated_at` (disparador `set_updated_at`) y auditoría (`audit_row()`), y claves foráneas **compuestas** `(…, world_id)` hacia la partida (`playthroughs`) y hacia la sala, puerta, pin o mazmorra: una fila de estado no puede mezclar mundos (`23503`). Todas con `on delete cascade`, salvo `room_id` del grupo (`set null`). Un `playthrough_id`, un `room_id`/`door_id`/`pin_id`/`dungeon_id` y el `world_id` **no se pueden cambiar** después de crear la fila (`dungeon_forbid_column_change`, `23514`); el `room_id` del grupo sí.

**`dungeon_room_states`** — `(playthrough_id, room_id)` es la clave. `revealed boolean not null default false`, `visited boolean not null default false`. «Visitada» no exige «revelada».
**`dungeon_door_states`** — clave `(playthrough_id, door_id)`. `state` ∈ `revealed` | `open` (`check`). **Sin fila** = el estado de fábrica (una puerta normal está cerrada y visible; una secreta, oculta); «ocultar» una puerta borra la fila.
**`dungeon_pin_states`** — clave `(playthrough_id, pin_id)`. `resolved boolean not null default false`.
**`dungeon_parties`** — clave `(playthrough_id, dungeon_id)`: una fila por mazmorra y partida. `room_id` puede ser nulo («el grupo está en la mazmorra sin sala marcada») y se pone en `null` si se borra la sala (`on delete set null (room_id)`). El disparador `dungeon_parties_check_room` (`security definer`, `search_path` vacío) exige primero ser GM del mundo (`42501`) y después que la sala sea de esa mazmorra (`23514`).

**`dungeon_pins.player_visible boolean not null default false`** — el GM decide qué pines verán los jugadores (etapa 3). La política de la tabla ya hace que solo el GM lo cambie. Además se agregó `unique (id, world_id)` a `dungeon_doors` y `dungeon_pins` (no existía y las claves compuestas del estado lo necesitan).

**`dungeon_events`** (avisos para el tiempo real, como `map_fog_events`) — `id bigint generated always as identity`, `world_id`, `dungeon_id` (admite nulo por los avisos de antes de `20261231130000`; hoy siempre viene), `playthrough_id`, `created_at`. **Sin claves foráneas** (un aviso sobrevive al borrado de lo que avisa) y **sin datos de la partida**. Los crea `dungeon_state_notify()` (`security definer`) con disparadores **por instrucción** en las tablas de estado, y **solo si cambió algo que los jugadores ven** (migración `20261231130000_dungeon_quiet_events.sql`): `dungeon_player_marks` guarda por partida y mazmorra una huella md5 de su vista, sin acceso para nadie, y si después del cambio la huella es la misma no hay aviso. Un cambio de N salas crea un solo aviso. Cada aviso nuevo barre los de más de una hora. Solo `select` para `authenticated`; nadie inserta ni borra. Está en la publicación `supabase_realtime` (solo esta tabla). RLS `dungeon_events_select`: el GM del mundo y quien participa **hoy** de esa partida (`my_active_playthrough_ids()`).

**`dungeon_move_party(p_playthrough_id uuid, p_dungeon_id uuid, p_room_id uuid, p_reveal boolean) returns void`** — `security invoker`, `search_path = ''`. Falla con `42501` si la mazmorra no existe o no es de un mundo del que se es GM. Hace `upsert` del grupo (`on conflict (playthrough_id, dungeon_id) do update set room_id`) y, si `p_reveal` y la sala no es nula, `upsert` del estado de la sala con `revealed = true, visited = true`, **todo en una operación**. `execute` revocado a `public` y `anon`, concedido a `authenticated`.

**Permisos (RLS):** una política `*_gm` por tabla de estado (`for all to authenticated`, `using` y `with check` con `world_id = any (my_gm_world_ids())`) y `revoke all` seguido de `grant select, insert, update, delete` a `authenticated`. Un jugador, `anon` o el GM de otro mundo no leen ninguna fila; al escribir reciben `42501` (insertar) o 0 filas (actualizar o borrar). Ver PERMISSIONS §3.10.

**Regla al regenerar (R1):** `replace_floor_content` y `replace_room_content` borran las salas o los pines, y **por la cascada se pierde el estado de todas las partidas** de lo reemplazado; `replace_room_content` además deja `player_visible` de esos pines en su valor por defecto. La pantalla lo avisa antes.

### 3.9e Mazmorras (etapa 2b, niebla pintada y fichas de jugadores)

Dos tablas más, y una función. Siguen siendo **solo del GM**. Migración `supabase/migrations/20261127120000_dungeon_fog_tokens.sql`; pruebas `supabase/tests/dungeon_fog_tokens.test.sql`. No toca `maps`, `map_fog` ni `map_fog_events`, ni cambia las tablas de las etapas 1 y 2a (solo se reemplaza la función de avisos `dungeon_state_notify()` para que también conozca estas dos).

Las dos llevan `world_id`, `created_at`/`updated_at` (`set_updated_at`) y auditoría (`audit_row()`), claves foráneas **compuestas** `(…, world_id)` hacia la partida, el piso y (la ficha) la participación, y `on delete cascade` en todas: borrar la partida, el piso, la mazmorra, la participación o el mundo borra lo suyo. Una fila de otro mundo no encaja (`23503`). `world_id`, `playthrough_id`, `dungeon_id` (y `floor_id` en la niebla, `participation_id` en la ficha) **no se pueden cambiar** (`dungeon_forbid_column_change`, `23514`); la ficha **sí** puede cambiar de piso (queda en la misma mazmorra por la clave compuesta).

**`dungeon_fog`** — clave `(playthrough_id, floor_id)`: una fila por partida y piso. `cols` y `rows` (1 a 60) y `cells text`, un símbolo por casilla, **fila mayor primero** (índice `row * cols + col`): `0` = sin pincelar (sigue a su sala), `1` = **mostrada** a la fuerza, `2` = **tapada** a la fuerza (`check`: `cells ~ '^[012]+$'` y largo exacto `cols * rows`). **Sin fila = todo `0`.** Un disparador (`dungeon_fog_check_valid`, `security definer`, `search_path` vacío) exige primero ser GM del mundo (`42501`) y después que `cols` y `rows` sean los del piso (`23514`). **Si el ancho o el alto del piso cambia, otro disparador (`dungeon_floors_after_resize`) la recorta o la completa con `0`, en todas las partidas** (hasta `20261231170000` la borraba): cada casilla conserva lo pintado y solo se pierde la parte que se saca.

**«Casilla visible para los jugadores»** (una sola definición, `visibleGrid` en `src/lib/dungeons/fog.ts`; la etapa 3 la reproduce en SQL y se prueban con los mismos casos): `cells[i] = '1'` **o** (`cells[i] = '0'` **y** la casilla está dentro de una sala con `revealed = true` en esa partida). Una casilla `2` nunca se ve.

**`dungeon_tokens`** — `id uuid` (clave), `world_id`, `playthrough_id`, `dungeon_id`, `floor_id`, `participation_id` (**nulo = ficha suelta**, para un monstruo o un aliado), `label` (1 a 40 caracteres), `col` y `row` (≥ 0). **`unique (playthrough_id, participation_id)`**: una ficha por participación **en toda la partida** (los nulos no chocan entre sí). Un disparador (`dungeon_tokens_check_valid`, mismo orden: GM primero) exige que la casilla caiga **dentro del piso** (`23514`), que la participación sea de esa partida (`23503`) y, al insertar, que no se pase el **tope de 40 fichas por (partida, mazmorra)** (`23514`; serializa con un bloqueo de la fila de la mazmorra, como los límites de la etapa 1). Si el piso se achica, **se borran las fichas que quedan fuera** de la grilla nueva.

**`dungeon_move_token(p_token_id uuid, p_floor_id uuid, p_col integer, p_row integer, p_reveal boolean) returns void`** — `security invoker`, `search_path = ''`. Falla con `42501` si la ficha no existe o no es de un mundo del que se es GM. Mueve la ficha (y la pasa de piso, dentro de la misma mazmorra) y, si `p_reveal` y la casilla está dentro de una sala, hace `upsert` del estado de esa sala con `revealed = true, visited = true`, **todo en una operación**. Una casilla sin sala solo mueve la ficha; fuera del piso falla (`23514`) y un piso de otra mazmorra u otro mundo también (`23503`), sin revelar nada. `execute` revocado a `public` y `anon`, concedido a `authenticated`. Las funciones de disparador no tienen `execute` para nadie.

**Avisos:** `dungeon_state_notify()` (la de la 2a) ahora también lee `dungeon_fog` y `dungeon_tokens` (ambas llevan su `dungeon_id`), con la misma regla: avisa solo lo que se ve, sin datos.

**Permisos (RLS):** una política `*_gm` por tabla (`for all to authenticated`, `world_id = any (my_gm_world_ids())`) y `revoke all` seguido de `grant select, insert, update, delete` a `authenticated`. Un jugador, `anon` o el GM de otro mundo no leen ninguna fila. Ver PERMISSIONS §3.10.

**Lo que cuesta:** achicar un piso pierde, en todas las partidas, la niebla y las fichas de la parte que se saca (el editor pregunta antes), y como una ficha es de una participación en toda la partida, poner a un jugador en otra mazmorra de la misma partida falla si ya tiene una en la primera.

### 3.9g Mazmorras (T5: pines por partida, trampas y turnos)

Migración `supabase/migrations/20261231170000_dungeon_stage_two.sql`; pruebas `supabase/tests/dungeon_stage_two.test.sql`. No toca `maps`, `map_fog` ni `map_fog_events`.

**`dungeon_pin_states.revealed boolean`** — si los jugadores de esa partida ven el pin. **Nulo = lo que diga `dungeon_pins.player_visible`**; con valor, manda. La vista de los jugadores usa `coalesce(revealed, player_visible)` y además pide, como siempre, que se vea la casilla.

**`dungeon_pins.check_target`** (1 a 999 o nulo), **`check_dice`** y **`damage_dice`** (hasta 60 letras, por defecto vacíos) — la tirada de una trampa: el total que hay que alcanzar, con qué se tira (vacío = 1d20) y el daño. Solo con `kind = 'trap'` (`dungeon_pins_trap_only`, `23514`). Que los dados se entiendan lo comprueba el servidor (`src/lib/dungeons/trap.ts`), no la base.

**`dungeon_clocks`** — clave `(playthrough_id, dungeon_id)`; sin fila = turno 0. `turn` (0 a 9999), `light_left` (0 a 999; nulo = no se cuenta), `encounter_every` (0 a 99; 0 = nunca se tira), `encounter_die` (1 a 100: hay encuentro con un 1), `encounters` (uno por renglón, hasta 2000 letras), `last_roll` y `last_encounter` (lo del último turno). Solo del GM, sin avisos en vivo.

**`dungeon_advance_turn(p_playthrough_id uuid, p_dungeon_id uuid) returns void`** — `security invoker`. Suma un turno, gasta uno de luz y, si toca, tira el dado y elige un renglón al azar. `42501` si la mazmorra no existe o no es de un mundo del que se es GM.

### 3.9f Mazmorras (etapa 3, vista para jugadores)

Ninguna tabla nueva ni columna nueva: dos funciones de lectura. Migración `supabase/migrations/20261128120000_dungeon_player_view.sql`; pruebas `supabase/tests/dungeon_player_view.test.sql`. No toca `maps`, `map_fog` ni `map_fog_events`.

**`get_player_dungeon(p_dungeon_id uuid, p_playthrough_id uuid, p_floor_id uuid default null) returns jsonb`** — `security definer`, `search_path = ''`, `execute` solo para `authenticated`. Devuelve (claves en camelCase) `dungeon {id, name}`, `playthroughId`, `floors [{id, name, cols, rows, position}]` (solo pisos con casillas visibles o con una ficha o el grupo; `position` es el índice fraccional **en texto**, «a0»), `floorId` (el pedido, o el del grupo, o el primero con algo visible), `cols`, `rows`, `visible` (texto de `cols × rows` símbolos `0`/`1`, fila mayor primero), `rooms` (solo salas reveladas con alguna casilla visible: `id, x, y, w, h, name, roomType, light, readAloud`; las de jefe y tesoro llegan con `roomType` `chamber`), `doors` (`id, x, y, side, kind` normal o con llave —una secreta revelada va como normal—, `open`), `pins` (los que se muestran en esa partida, §3.9g, sobre una casilla visible, o sin lugar fijo con su sala revelada: `id, x, y, pinType, label, quantity, resolved`), `tokens` (`id, label, col, row, colorIndex`, el orden por `joined_at` de las participaciones activas) y `partyRoomId` (solo si esa sala está revelada). **«Casilla visible»** es la misma fórmula que `visibleGrid` (§3.9e), reproducida en SQL. **Nunca** devuelve descripciones, notas del GM, peligro, medidas, notas ni destinos de pines, ni salas ocultas. Responde `null` si la mazmorra no existe, es de otro mundo o no tiene nada visible (igual en los tres casos); `42501` si quien llama no juega en esa partida ni es el GM del mundo; `22023` si `p_floor_id` no es de esa mazmorra.

**`list_player_dungeons(p_playthrough_id uuid) returns table (id uuid, name text)`** — mismas reglas de permiso; las mazmorras del mundo de la partida con alguna casilla visible.

Ayudantes internos (`dungeon_player_access`, `dungeon_floor_visible`) sin `execute` para nadie desde afuera. La vista de un piso la arma `dungeon_floor_player_view`, también interna: de ahí salen la respuesta y la huella de los avisos (`dungeon_events`), que no traen datos. Una sala revelada y tapada en parte con el pincel manda su rectángulo, nombre y texto completos mientras tenga una casilla visible. Tipos en `src/lib/database.types.ts`; la forma del JSON se comprueba además con zod en `src/lib/dungeons/player-parse.ts`.

### 3.9g Bestiario por piezas (solo del GM)

Migración `supabase/migrations/20261225120000_bestiary.sql`; pruebas `supabase/tests/bestiary.test.sql`. Una criatura armada **nunca se guarda**: se guarda la receta (qué piezas usa) y se calcula al mostrarla, así cambiar una pieza actualiza todo lo que la usa.

| Tabla | Para qué |
|---|---|
| `bestiary_pieces` | Las siete clases de pieza en una sola tabla: `kind` (`species`, `modifier`, `gear`, `material`, `ability`, `type`, `group`), `name`, `data` (jsonb, hasta 12 000 bytes; su forma por clase está en `src/lib/bestiary/schema.ts`), `origin` (`base` u `own`) y `base_key` (cuál es de la base de fábrica: cargarla otra vez no la repite), `starred`, `hidden` (fuera del armador; **no** es visibilidad de jugadores), `position` y `deleted_at`. |
| `bestiary_recipes` | Lo guardado en «Mis combinaciones»: `kind` `combo` (una receta) o `group` (hasta 20 renglones con cantidad), `name` (vacío en una combinación: el nombre se arma solo), `data` (hasta 24 000 bytes) y `deleted_at`. |

- **Límites por mundo** (disparador `bestiary_check_limit`, error `54000`), para cuidar el plan gratuito.
- **Referencias blandas:** los ids dentro de `data` no tienen clave foránea. Borrar una pieza no toca nada más: lo que la nombraba la saltea y la app avisa antes dónde se usa. «Deshacer» la trae de vuelta con todo en su lugar.
- **La cuenta** (`src/lib/bestiary/calc.ts`): especie, después multiplicar, sumar y fijar; se redondea una sola vez al final. El material multiplica lo bueno del equipo y deja igual lo malo.
- **La dificultad** (`src/lib/bestiary/difficulty.ts`) tampoco se guarda: es una fórmula ajustada al motor de combate, y `difficulty.test.ts` avisa si deja de ordenar igual que él. En la galería compara contra un personaje; en el armador, contra el grupo.
- **Base de fábrica:** `src/lib/bestiary/factory-base.json`, en el repo; la carga el GM con «Empezar con la base». No viaja con la migración.
- **Exportación:** las dos tablas salen en el `.zip` del mundo.
- **Poner en la partida** (`20261228120000_place_beasts.sql`): `place_beasts(p_playthrough_id, p_beasts)` crea una mini-ficha suelta por criatura, con los números ya calculados: cambiar una pieza después no la toca. Todas o ninguna, dentro de las 40 vivas por partida. Usa el molde «Criatura» (`preset = 'mini_criatura'`), que aparece en el mundo la primera vez. Pruebas: `supabase/tests/place_beasts.test.sql`.
- **Volver atrás la migración:** `drop table public.bestiary_recipes, public.bestiary_pieces; drop function public.bestiary_check_limit();` (se pierde lo cargado en el bestiario y nada más: ninguna otra tabla las nombra).

### 3.9h Combate en vivo

Migración `supabase/migrations/20261226120000_live_combat.sql`; pruebas `supabase/tests/live_combat.test.sql`. Permisos: PERMISSIONS §3.15.

| Tabla | Qué guarda |
|---|---|
| `live_combats` | La pelea de una partida: `status` (`active`, `finished`, `closed`), `version` (sube con cada guardado) y `state` (jsonb, hasta 600 000 bytes; su forma está en `src/lib/live-combat/schema.ts`). |
| `live_combat_undos` | Los últimos 40 estados con su `label`, para «Deshacer». |
| `live_combat_views` | Lo que ve cada jugador, ya recortado: una fila por participación. Solo se toca si cambió. |
| `live_combat_inputs` | El buzón: `kind` (`defend`, `tie`, `attack`, `again`, `hp`, `mana`) y `payload`. Se borra al aplicarlo; hasta 20 por personaje. |

- **Quién hace la cuenta:** el navegador del GM, con las reglas de `src/engines/combat`. El servidor valida la forma, arma las vistas recortadas y guarda todo junto.
- **La vida y el maná** de los personajes viven en su ficha. La pelea los copia, y si la ficha cambia por otro lado, la pantalla del GM lo toma.
- **Estados «hasta quitarlo»:** pasan a la próxima pelea de la misma partida; no se escriben en la ficha.
- **Exportación:** sale `live_combats`; las otras tres son de paso y no se exportan.
- **Volver atrás la migración:** los `drop` están al principio del archivo. Se pierden las peleas guardadas y nada más.

### 3.9i Ruleta

Migración `supabase/migrations/20261227120000_roulette.sql`; pruebas `supabase/tests/roulette.test.sql`. Permisos: PERMISSIONS §3.16.

| Tabla | Qué guarda |
|---|---|
| `roulette_skills` | El catálogo del mundo: `key` (el id del archivo: volver a cargarlo actualiza), `game`, `name`, `rank` (F a SS) y `data` con el resto. |
| `roulette_states` | Por partida: `version` (sube con cada guardado) y `state` (jsonb: bolsa, Pity, historial, dueños, probabilidades y turno; su forma está en `src/lib/roulette/desk.ts`). |
| `roulette_views` | Lo que ve cada jugador, ya recortado: una fila por participación. Solo se toca si cambió. |

El catálogo es aparte de `world_abilities` porque de ese un jugador recibe las habilidades públicas.

### 3.10 Calendarios y líneas de tiempo

**`calendars`** (T-01, hecho en F11a) — `id`, `world_id`, `name` (1–60), `epoch_day bigint` (número de día del primer día del año interno 1), `config jsonb` (hasta 20 000 caracteres), `is_default` (uno solo por mundo), `created_at`, `updated_at`. Con auditoría.
```json
{
  "months": [{ "name": "Albor", "days": 30 }, { "name": "Brumal", "days": 30 }],
  "weekdays": ["Lunadía", "Fuegodía"],
  "weekStyle": "continuous",
  "eras": [{ "name": "Era de Hierro", "abbr": "E.H.", "startYear": 1 }],
  "beforeEra": { "name": "Antes del Cataclismo", "abbr": "A.C." }
}
```
**`calendar_moons`** (F11a) — `id`, `world_id`, `calendar_id`, `name` (1–60), `cycle_days` (2–1000), `offset_days`, `color` (`plata`|`rojo`|`azul`|`verde`|`violeta`|`dorado`), `secret`, `position` (0–5: máximo 6 por calendario). Con auditoría. **Las lunas iban dentro de `config` y pasaron a tabla propia**: las reglas de la base filtran filas, no partes de un JSON, y una luna secreta no puede viajar a un jugador.

- Meses: de 1 a 40, de 1 a 200 días cada uno. Sin años bisiestos. Años de ±1 000 000.
- Semana (T-03): ninguna, o de 2 a 20 nombres; `weekStyle` es `continuous` o `monthly` (cada mes arranca en el primer día).
- Eras: cada una vuelve a contar desde 1; `beforeEra` cuenta hacia atrás (el año interno 0 es su año 1).
- Fase de una luna en el día `d` = `((d - offset_days) mod cycle_days) / cycle_days` (0 = luna nueva, 0,5 = llena).
- **Propiedad «Fecha»** (`property_type = 'date'`): `config.calendar_id` se guarda siempre al crear la propiedad o columna; el valor es `{ "day": entero | null, "precision": "year" | "month" | "day" }` (lo comprueba el disparador de `page_property_values`). Un calendario usado por una propiedad, columna o plantilla no se puede borrar (`23503`); purgar un mundo sí lo borra. Si se borra el predeterminado, pasa a serlo el más antiguo.
- Funciones: `get_calendars(world, p_as_participation)` (lo que usa la app; respeta «Ver como…»), `save_calendar` (calendario y lunas, todo o nada) y `set_default_calendar`.
- La «fecha actual» no está aquí: es `playthroughs.current_day` (F11c; cada partida va por su momento).

Hecho en F11b (migraciones `20261202*`). Todas con auditoría.

**`timelines`** — `id`, `world_id`, `calendar_id` (obligatorio; un calendario usado por una línea no se puede borrar), `name` (1–80), `description` (≤ 500), `position` (índice fraccional), visibilidad (nace `all`; nunca `private`), `eff_*`, `created_at`, `updated_at`. Máximo 20 por mundo.
**`timeline_lanes`** — `id`, `world_id`, `timeline_id`, `name` (1–60), `color` (`plata`|`rojo`|`azul`|`verde`|`violeta`|`dorado`), `position`. Sin visibilidad propia. Tabla aparte (no JSON) para poder filtrar filas. Máximo 30 por línea.
**`timeline_events`** — `id`, `world_id`, `timeline_id`, `lane_id` (opcional; al borrar el carril queda sin carril), `title` (1–120), `summary` (≤ 500), `page_id` (opcional), `start_day bigint`, `end_day bigint null` (≥ inicio), `precision` (`year`|`month`|`day`), `expansion_id`, visibilidad (nace `gm`), `eff_*`. Máximo 2000 por línea.

- Los jugadores **no leen estas tablas**: leen con `list_timelines(world, p_as_participation)` y `get_timeline(id, p_as_participation)` (respetan «Ver como…»). Una línea o un carril solo llegan si se ve algún evento suyo; una página que no se ve llega como `{"hidden": true}`, sin id ni título.
- La vista de colección «Línea de tiempo» guarda `config.dateColumn`; llega a un jugador solo si ve esa columna.

Reglas (W-02):
- Un evento **posterior al `start_day` de una campaña** que el GM crea en el contexto de esa campaña debe tener `playthrough_id` (pertenece a una partida). La UI lo pide al crearlo.
- Vista del jugador: eventos comunes con `start_day < campaigns.start_day` de su campaña + eventos de su partida.
- "Convertir en historia del mundo" (❓ T-05) pone `playthrough_id = null`.
- La sección "En tu partida…" de una página (PG-08) lista los eventos de **todas las partidas del jugador** cuyo `page_id` apunta a esa página (solo `page_id`: no se miran las menciones).

Hecho en F11c (migración `20261203120000_timeline_playthroughs.sql`):

- **`timeline_events.playthrough_id`** (→ `playthroughs`, `on delete cascade`): nulo = historia común; con valor, el evento es de **esa** partida. **`copy_group uuid`**: los eventos copiados entre partidas lo comparten (lo escriben solo las funciones; cambiar la partida de un evento lo vacía). Al borrar una partida para siempre se borran sus eventos; los eventos de una partida o campaña **en la papelera** no se entregan (ni al GM). El GM puede escribir `playthrough_id` (grant de columna); `copy_group`, no.
- **Alcance:** `timeline_event_in_scope(playthrough_id, participaciones, es_gm)` es la regla que usan `list_timelines`, `get_timeline` y `get_page_playthrough_events`, **encima** de la visibilidad de siempre: común = siempre; de partida = la partida está viva y el jugador participa (el GM, todas). Un evento común posterior al inicio de una campaña sigue visible según su visibilidad.
- **Funciones (solo GM, `42501` si no):** `set_campaign_start(campaña, día)` y `set_playthrough_today(partida, día)` (día nulo = quitar la marca); `copy_event_to_playthroughs(evento, partidas[])` (una copia por partida, todo o nada) y `make_event_common(evento)` (convierte **solo ese** evento y avisa cuántas copias quedan). Lectura: `get_page_playthrough_events(página, p_as_participation)` para «En tu partida…» (nada si la página enlazada no se ve, ni de otras partidas); `get_timeline` suma `campaigns` (cada una con su `startDay` y sus partidas con `currentDay`; un jugador solo recibe **sus** campañas y partidas). `player_event` trata un evento de otra partida como inexistente.
- **Columnas sin lectura directa:** `campaigns.start_day` y `playthroughs.current_day` ya no se pueden leer con `select` (nadie, ni el GM): solo a través de `get_timeline`. La lista de columnas con `grant select` es una **foto**: si en el futuro se agrega una columna a `campaigns` o `playthroughs` (`alter table … add column`), hay que darle también `grant select (columna)`, o la app no la va a ver.
- La regla de «hay que elegir partida» (evento posterior al inicio de la campaña) la aplica la **interfaz** (`mustChoosePlaythrough`); la base no la exige.

### 3.11 Auditoría y recuperación

**`change_batches`** — un lote de cambios que se deshace junto (AUDIT-02)
`id`, `world_id`, `actor_user_id`, `via` (`web` | `ai` | `system` | `restore`), `agent_connection_id`, `kind` (`checkpoint` = punto de guardado · `proposal` · `ai_conversation` · `restore` · `system`), `label` ("Antes del combate", "Conversación de Claude de Ana"), `page_id` (página principal afectada), `snapshot jsonb` (foto de la página en un punto de guardado: bloques, Infobox y título; solo la leen las funciones del GM), `playthrough_id`, `session_id`, `created_at`, `reverted_by_batch_id`, `template_id` (lote de datos agregados desde una plantilla, §3.6; no se lee por la API).
Los autoguardados entre dos puntos de guardado pertenecen a un lote abierto que se cierra al pulsar "Guardar" (o tras 30 min sin cambios); sus entradas de `audit_log` se compactan por fila (AUDIT-08).

**`audit_log`** — solo se añade, nunca se modifica ni se borra (salvo la compactación de AUDIT-07)
| Columna | Notas |
|---|---|
| `id bigint` (identity), `world_id`, `at` | |
| `batch_id → change_batches` | |
| `page_id` | página de la fila (para el historial de cada página); lo llena el trigger |
| `actor_user_id`, `via`, `agent_connection_id` | quién y por dónde |
| `table_name`, `row_id`, `op` (`insert` \| `update` \| `delete`) | qué |
| `old_row jsonb`, `new_row jsonb` | antes y después (null tras compactar) |
| `playthrough_id`, `session_id` | contexto |

Lo escribe un trigger genérico `audit_row()` en **todas** las tablas de contenido. El lote llega a la transacción con `set_config('app.batch_id', …)` desde la Server Action. Índices: `(world_id, at)`, `(table_name, row_id, at)`, `(batch_id)`. Al borrar un mundo del todo no anota nada de sus filas: ni las borradas ni las que la cascada cambia (`20261231238000`).

**`backup_runs`** — `id`, `trigger` (`daily` | `session_end` | `manual`), `started_at`, `finished_at`, `status` (`ok` | `failed`), `size_bytes`, `location`, `error`. Lo escribe el robot de respaldo (BAK-04).

**`world_restores`** (T9a) — un mundo a medio restaurar: `world_id` (PK), `user_id` (único: una a la vez por persona), `source` (huella del ZIP), `expected` y `loaded` (`{tabla: filas}`), `step` (0 = recibiendo filas; 1 a 4 = pasos de la comprobación ya hechos), `report`. Sin políticas ni permisos: solo la tocan sus funciones. Mientras existe la fila, el mundo tiene `deleted_at`. Al terminar se borra.

**`world_creators`** — quién puede crear mundos: `id`, `user_id` (solo un administrador), `email` (solo un invitado), `is_admin`, `created_at`, y desde A8a su tope (`max_worlds`, 2; `max_bytes`, 200 MB), `last_seen_at` (la última vez que entró; la anota el robot nocturno) y `absence_noticed_at` (cuándo se avisó que no entra). La lee y la cambia solo el administrador.

**`world_leftovers`** (A8a) — un mundo borrado del todo: `folder` (su número, que es el nombre de su carpeta de archivos), `owner_id` y `deleted_at`. No guarda el nombre. La escribe un disparador al borrar el mundo, y sirve para saber de quién son los archivos que quedaron y para limpiarlos (A8b). La fila no se borra: un archivo que ya tenía permiso puede llegar después, y ese número no se vuelve a usar. Sin políticas ni permisos.

`notifications.creator_id` apunta a la fila de `world_creators` en los avisos `dm_absent`. Reglas en [PERMISSIONS §3.17](PERMISSIONS.md).

### 3.12 Agentes de IA y propuestas

**`agent_connections`**
`id`, `world_id`, `user_id`, `client_id` (el programa registrado en Supabase Auth; es la marca que trae su llave), `name` ("Claude de Ana"), `scopes text[]` (`read` siempre; `propose_sheet`, `propose_journal`, `propose_wiki`), `created_at`, `expires_at` (hasta 90 días), `last_used_at`, `revoked_at`, y la cuenta de pedidos: `minute_started_at`, `minute_requests` y `conversation_requests` (T10b).
- **No guarda la llave ni su hash:** la emite y la guarda Supabase Auth. Sin una fila activa acá, la llave no sirve para nada.
- Una sola conexión activa por persona y programa: conectar de nuevo corta la anterior. Hasta 10 activas por persona. Salir del mundo la corta, y volver a entrar no la revive.
- Nadie lee ni escribe la tabla directo. Funciones: `connect_agent`, `my_agent_connections`, `disconnect_agent` (la persona) y las de la IA: `ai_connection_status`, `ai_search`, `ai_list_pages`, `ai_read_page`, `ai_collections`, `ai_timelines`, `ai_quests`, `ai_rolls`, `ai_my_sheet` y `ai_my_journal`.
- No se exporta ni se restaura: es un permiso, no contenido.
- Migraciones `20261231230000_agent_connections.sql` y `20261231231000_agent_reading.sql`; pruebas `agent_connections.test.sql` y `agent_reading.test.sql`. Reglas en [PERMISSIONS §5.1](PERMISSIONS.md).

**`proposals`** — cambios que propuso una IA y esperan revisión (AI-03, T10c y T10d)
`id`, `world_id`, `author_user_id` (de quién es la IA: la única persona que la ve y la decide), `agent_connection_id`, `connection_name`, `target` (`sheet` | `journal` | `wiki`), `sheet_id`, `participation_id`, `page_id` (el capítulo del diario o la página de la wiki; vacío = una nueva, y al aprobarla queda la que se creó), `summary` (lo escribió la IA), `ops jsonb` (los cambios), `seen jsonb` (lo que había al proponerlos), `status` (`pending` | `approved` | `partially_approved` | `rejected`), `created_at`, `reviewed_at`, `applied_batch_id → change_batches`, `gm_verified_by`, `gm_verified_at` (P-01).
- **Una propuesta no cambia nada.** `approve_proposal` aplica lo elegido con los permisos de la persona. En la ficha usa el mismo motor de «Importar desde mi IA» (`import_sheet`), con sus mismas reglas.
- Si algo cambió desde que se propuso, esa parte no se puede aprobar. Si cambia mientras se aprueba, no se aplica nada.
- Al decidirla se vacían `ops` y `seen`: no quedan copias de más.
- Hasta 20 pendientes por persona. Las de una ficha o un capítulo borrados no cuentan ni se muestran.
- Nadie lee ni escribe la tabla directo. La IA: `ai_propose_sheet`, `ai_propose_journal` y `ai_propose_wiki`. La persona: `my_proposals`, `my_pending_proposals`, `approve_proposal`, `reject_proposal` y `undo_ai_change`. El GM: `ai_sheet_changes`, `verify_ai_change` y `undo_ai_change`; en sus páginas, `ai_page_state` y `review_ai_page`.
- No se exporta ni se restaura: es un pedido de paso. Lo aprobado ya está en la ficha o el diario.
- **En la wiki (T10d)** propone solo la IA de un GM: una página nueva, texto al final de una que ya está o cambios en sus párrafos. La página se crea recién al aprobar, con `visibility = 'gm'`.
- **La marca «Escrito por la IA» no es una columna de `pages`:** un jugador podría leerla. Es una propuesta de la wiki aprobada, con texto nuevo y sin `gm_verified_at`; «Ya lo revisé» la completa.
- **Volver atrás:** antes de cambiar una página se guarda el punto «Antes de lo que propuso la IA», y el cambio queda como un punto más, con el nombre de la conexión.
- Migraciones `20261231232000_agent_proposals.sql` y `20261231233000_agent_wiki_proposals.sql`; pruebas `agent_proposals.test.sql` y `agent_wiki_proposals.test.sql`.

### 3.13 Solicitudes de conocimiento (REQ)

**`knowledge_requests`**
`id`, `world_id`, `participation_id`, `requester_user_id` (el jugador, para el máximo de 5 pendientes, K-03), `page_id`, `target_block_id` (si la mención apuntaba a un bloque concreto), `source_block_id` (bloque desde donde se pidió: la mención `???` o la parte seleccionada), `source_event_id → timeline_events` (F11b: pedido desde el «???» de un evento, con `request_from_event`; si el evento se borra queda en null), `source_quest_id → quests` (F11d: pedido desde el «???» de la página de una misión del diario, con `request_from_quest`; si la misión se borra queda en null), `message`, `evidence_page_ids uuid[]` (entradas de diario), `drafted_by_agent_id` (si la redactó una IA), `status` (`pending` | `approved` | `partially_approved` | `rejected`), `gm_message`, `revealed jsonb` (qué se reveló), `resolved_by`, `resolved_at`, `created_at`. Desde un `???` (F6.5): `create_knowledge_request_from_mention` con la firma del `???`. Sin acceso directo (F6.3): se usa con `create_knowledge_request`, `withdraw_knowledge_request` y `my_knowledge_requests`.

### 3.14 Notificaciones

**`notifications`** — `id`, `world_id`, `user_id` (destinatario), `kind` (F6.6: `knowledge_request` | `request_resolved` | `revealed`; T10c: `ai_proposal`, `ai_sheet_change`, `ai_change_undone`; más adelante `self_undo`, `backup_failed`), `request_id`, `proposal_id`, `page_id` (solo ids: el texto se arma al leer con lo que el destinatario ve, NOTIF-04), `read_at`, `created_at`. Sin acceso directo: `my_notifications`, `my_unread_notifications`, `mark_notifications_read`. `worlds.notify_reveals` apaga los avisos de revelación (S-04).

---

## 4. Catálogo de tipos de bloque (`blocks.type`)

| Tipo | Contenedor | `content` |
|---|---|---|
| `paragraph`, `heading_1..3`, `quote` | no | `{ rich: TipTapJSON }` |
| `bulleted_item`, `numbered_item`, `todo_item` | sí (sub-items) | `{ rich, checked? }` |
| `callout` | sí | `{ icon, variant }` |
| `code` | no | `{ code, language }` |
| `divider` | no | `{}` |
| `image` | no | `{ asset_id, caption, width }` (F9a: solo el GM lo inserta o le cambia el `asset_id`; un jugador solo puede editar el pie de una copia; «Aplicar» del editor reescribe `asset_id` conservando el pie) |
| `audio` | no | `{ asset_id, title, cover_asset_id, loop }` |
| `columns` → `column` | sí | `{ widths: [0.5, 0.5] }` |
| `panel` | sí | `{ title, variant }` |
| `grid` → `grid_cell` | sí | `{ columns: 3 }` |
| `toggle` | sí | `{ rich }` |
| `tabs` → `tab` | sí | `{ label }` |
| `table` | no | `{ header: bool, rows: string[][] }` (tabla simple de texto plano: hasta 50 filas × 12 columnas, 2 000 caracteres por celda; las bases de datos son colecciones) |
| `collection_view` | no | `{ collection_id, view_id }` |
| `counter` | no | `{ key, label, value, min, max, step }` |
| `progress` | no | `{ key, label, value, max, max_formula?, color }` |
| `status_list` | no | `{ items: [{ key, label, on }] }` |
| `formula` | no | `{ key?, label, expression }` |
| `math` | no | `{ latex }` |
| `map_embed` | no | `{ map_id }` |
| `dungeon_embed` | no | `{ dungeon_id }` (mazmorras, etapa 1: solo el GM lo inserta o le cambia el `dungeon_id`, con el mismo disparador que `audio`, `map_embed` e `image`; dibuja el primer piso en solo lectura) |

Marcas del texto dentro de `TipTapJSON`: `bold`, `italic`, `underline`, `strike`, `code`, `link`, y tres que guardan un **nombre** del tema y nunca un valor suelto: `textColor { color }`, `highlight { color }` (`accent`, `link`, `success`, `warning`, `danger`, `muted`) y `textSize { size }` (`small`, `large`, `huge`). Se dibujan con clases `fmt-*` de `globals.css`, que leen las variables del tema (`src/lib/blocks/format-marks.ts`).

Nodos **inline** dentro de `TipTapJSON`: `mention { page_id, block_id?, alias? }` (NAV-09), `dice_button { label, formula }`, `variable { key }`.
El nodo `mention` **no guarda texto**: el título se resuelve al leer, o se muestra `???` si la página destino está oculta (S-02). El **alias** (`[[Página|texto]]`, 1 a 120 letras) tampoco queda en `blocks.content`, que un jugador puede leer: el trigger de los bloques lo saca y lo guarda en **`mention_aliases`** (`block_id`, `target` = página o `página#bloque`, `occurrence`, `alias`), sin políticas ni permisos, y `get_page_blocks` lo entrega solo a quien ve el destino. Una mención que llega sin la clave `alias` conserva el que tenía.

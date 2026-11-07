# Fichas modulares — Mini-fichas: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que una partida lleve fichas compactas (invocaciones, compañeros, objetos con stats y aliados) que existen solas, se asignan a un personaje y reutilizan todo el motor de fichas de las partes 1 a 4.

**Architecture:** `character_sheets` se generaliza con un tipo (`character`, `mini`, `model`), la partida y un dueño opcional; `sheet_viewer` y las ~18 funciones que hoy asumen «el personaje de la ficha» pasan a mirar el dueño y la partida. Las mini-fichas usan las mismas tablas de campos, objetos, efectos y habilidades. El catálogo guarda **modelos** como fichas `model` y «invocar» es una copia completa (`sheet_copy_content`, sacada de `build_participation_sheet`).

**Tech Stack:** Next.js 16.4 (Cache Components), React 19, TypeScript estricto, Tailwind 4, Supabase/PostgreSQL, pgTAP, Vitest, Playwright, Zod 4.

**Spec:** `docs/superpowers/specs/2026-11-07-fichas-modulares-minifichas-design.md`

## Global Constraints

- Antes de tocar Next, leer la guía pertinente en `node_modules/next/dist/docs/`. Las lecturas de sesión van dentro de `Suspense`.
- Todo texto visible va en `src/i18n/es.ts`, sección nueva `minis`, en español.
- Funciones SQL: `security definer` y `set search_path = ''`. Revocar de `public, anon` y dar `execute` a `authenticated` solo a lo que llama la app; lo interno, revocado de todos. Las tablas nuevas (si las hay): RLS prendida y `revoke all`.
- Migraciones nuevas, en este orden y con estos nombres: `20261116120000_mini_schema`, `…130000_mini_viewer`, `…140000_mini_sheet_functions`, `…150000_mini_presets`, `…160000_mini_lifecycle`, `…170000_mini_reads`, `…180000_mini_rounds`, `…190000_mini_use_notices`, `…200000_mini_catalog`.
- **Nunca `pnpm db:reset`**: borraría la base local del usuario. Aplicar con `pnpm.cmd exec supabase migration up --local`, luego `pnpm.cmd db:types` y prettier sobre `src/lib/database.types.ts`. Lo nuevo del seed se carga a mano en la base local (`docker exec -i supabase_db_wiki-rol psql -U postgres`). `pnpm db:test` es seguro (corre y deshace). Un `pgTAP` suelto: `pnpm.cmd exec supabase test db supabase/tests/<archivo>.test.sql`. **Docker Desktop debe estar encendido** (hoy está apagado): iniciarlo antes de la Tarea 2.
- Para cambiar una función ya definida: tomar su **última versión** (recorrer las migraciones en orden, p. ej. con un script que guarde la última `create function public.<nombre>` de cada una) y reemplazarla con `create or replace` en la migración nueva (o `drop` + `create` si cambia la firma). Tocar solo lo que dice la tarea.
- Errores que ve el usuario: `errcode = 'P0001'` con el texto en `hint`. Permisos `42501`, valor inválido `22023`.
- En pgTAP, copiar el arranque de `supabase/tests/ability_review.test.sql` (`pg_temp.act_as`, `as_ana`, `as_gm`, mundo, campaña, partida «Los Lobos», Lyra de Ana, `build_participation_sheet`); sumar a Bruno con Tork cuando haga falta (como `effect_review.test.sql`).
- Límites de la spec, textuales: 40 mini-fichas **vivas** por partida, 20 por personaje y 100 modelos por mundo; nombre de 1 a 80 letras; duración `rounds` de 0 a 9.999.
- **Nunca** commitear `supabase/config.toml` ni datos de Lunaria. Tests y seed usan personajes inventados.
- Reutilizar lo existente: `audit_row`, `sheet_events`, `sheet_notify`, `sheet_touch_session`, `sheet_position`, `sheet_add_from_definition`, `useSheetEvents`, `useItemSaver`, `SheetOutcome`.
- Scripts largos: crearlos con la herramienta Write; los heredocs largos fallan en Bash.
- Sin costos: nada que requiera una tarjeta o un servicio pago.
- Al terminar cada tarea: `pnpm.cmd check`, `pnpm.cmd format:check` y, si tocó SQL, `pnpm.cmd db:test`. Un commit por tarea, que termina con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Comunicar el avance al usuario en español simple: es principiante. Un aviso al terminar cada tramo (tareas 5, 9, 12, 14, 16 y 18).

## Decisiones que toma este plan (la spec las dejó abiertas)

1. **Moldes de fábrica antes:** la spec los lista en el último tramo, pero crear mini-fichas (tramo 2) los necesita. Pasan a la Tarea 5.
2. **Despedida en la base:** la base **no** bloquea escrituras sobre una mini-ficha despedida (el dueño ya la maneja: no hay riesgo). `sheet_viewer` solo la oculta al compañero. La pantalla la muestra de solo lectura con **Traer de vuelta**.
3. **Aviso de un uso:** `Lobo usó Mordisco` (sin dueño), como dice la spec; la **tirada** lleva la etiqueta `Lobo (de Lyra)`, que arma la app en `source_label` (la función `roll_dice` no cambia).
4. **Copia de contenido:** `sheet_copy_content(origen, destino)` se extrae de la rama de copia de `build_participation_sheet` (campos, objetos, habilidades, renglones, temporales y categorías, con los costos de objeto re-apuntados). `build_participation_sheet` pasa a llamarla; sus pruebas actuales protegen el refactor. Lo oculto (campos, habilidades, renglones) **conserva** `is_hidden` en la copia: quien invoca un modelo no recibe lo que el GM ocultó.
5. **Borrar** una mini-ficha es un `delete` en cascada (módulos, campos, objetos, habilidades, usos, renglones, temporales) más su página de notas; sin papelera.
6. **Retrato de una mini-ficha:** reutiliza la subida de retratos (`is_my_portrait_path`); `set_mini_portrait(sheet, asset)` lo guarda en `character_sheets.portrait_asset_id`, y `can_read_asset` (Tarea 3) deja leerlo a quien ve esa mini-ficha.
7. **Despedida automática por duración:** la hace la función de ronda/descanso del dueño (Tarea 13); una mini-ficha suelta o su propia pantalla avanza sola con sus botones.

## Review Focus

1. **Los personajes no cambian:** `sheet_viewer`, `get_sheet`, las páginas de notas, objetos y habilidades, y el aviso de uso de un personaje devuelven lo mismo que antes; la migración rellena `playthrough_id` y `owner_participation_id` de todas las fichas existentes. → Tareas 2 a 4.
2. **Filtraciones:** una mini-ficha suelta, un modelo sin publicar, un campo o una habilidad oculta, una mini-ficha de otra partida, el dueño anterior tras reasignar (al instante) y un compañero ante una despedida. → Tareas 3, 7, 8, 15 y 17.
3. **Carreras:** dos creaciones simultáneas no pasan de 40 / 20, dos reasignaciones, y una ronda que termina a una mini-ficha mientras otro la despide. → Tareas 6, 7 y 13.
4. **Borrados en cascada:** borrar la participación deja suelta a la mini-ficha (no la borra); borrar una mini-ficha no deja filas huérfanas; borrar la partida o el mundo se lleva todo. → Tareas 2 y 7.
5. **Copia fiel:** un modelo con objetos con costo, habilidades que gastan esos objetos, temporales y un campo oculto se copia con las referencias bien re-apuntadas y lo oculto sigue oculto para el invocador. → Tareas 4 y 15.

---

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `supabase/migrations/20261116120000_mini_schema.sql` | Columnas nuevas de `character_sheets`, checks, relleno de las existentes, índices |
| `…130000_mini_viewer.sql` | `sheet_viewer`, `get_sheet`, `sheet_touch_session`, páginas de notas, `can_read_asset`, `set_mini_portrait` |
| `…140000_mini_sheet_functions.sql` | Funciones de objetos y habilidades que asumían un personaje; `sheet_copy_content` |
| `…150000_mini_presets.sql` | `sheet_templates.kind`, moldes `mini` de fábrica, módulo `minifichas` en los moldes de personaje |
| `…160000_mini_lifecycle.sql` | Crear, asignar, soltar, despedir, traer de vuelta, borrar, actualizar |
| `…170000_mini_reads.sql` | Tarjetas: `get_owned_minis`, `get_playthrough_minis` |
| `…180000_mini_rounds.sql` | Ronda y descanso en cascada, duración |
| `…190000_mini_use_notices.sql` | Nombre de la mini-ficha en los avisos de uso |
| `…200000_mini_catalog.sql` | Modelos, invocar, guardar como modelo |
| `src/lib/sheets/minis.ts` (+test) | Tipos, constantes y lógica pura de tarjetas y duración |
| `src/server/queries/minis.ts`, `src/server/actions/minis.ts` (+test) | Lecturas y acciones |
| `src/components/character-sheet/minis/*` | Pestaña, tarjetas, formularios, cabecera de la mini-ficha |
| `src/components/catalog/catalog-minis.tsx` | Pestaña del catálogo |
| `e2e/minis.spec.ts` | Recorrido completo y canario |

---

## Tramo 1 — Datos y permisos

### Task 1: Lógica pura y esquema del molde

**Files:**
- Create: `src/lib/sheets/minis.ts`, `src/lib/sheets/minis.test.ts`
- Modify: `src/lib/sheets/definition.ts` (+ `definition.test.ts`)

**Interfaces:**
- Produces: constantes `MAX_MINIS_PER_PLAYTHROUGH = 40`, `MAX_MINIS_PER_OWNER = 20`, `MAX_MODELS_PER_WORLD = 100`, `MINI_NAME_MAX = 80`; `MINIS_MODULE = "minifichas"`; el `group` del esquema de módulo suma `"minifichas"`; tipos `MiniKind = "character" | "mini" | "model"`, `MiniCard = { id, name, portraitAssetId, templateName, starred, dismissed, durationKind: "rounds" | "rest" | null, roundsLeft: number | null, ownerParticipationId: string | null, ownerName: string | null, primaryResource: { label: string; current: number; max: number | null } | null, statuses: string[] }`; `durationText(kind, roundsLeft): string` («3 rondas», «1 ronda», «Hasta descansar», «») y `groupMinis(cards): { alive: MiniCard[]; dismissed: MiniCard[] }`, ordenadas por estrella y después por `position`.

- [ ] **Step 1: Tests:** `durationText("rounds", 1)` → «1 ronda»; `("rounds", 0)` → «0 rondas»; `("rest", null)` → «Hasta descansar»; `(null, null)` → «»; `groupMinis` separa vivas y despedidas y pone las de estrella primero; el esquema de módulo acepta `group: "minifichas"` y rechaza uno desconocido.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (sin tocar los esquemas de personaje). **Step 4:** `pnpm.cmd check` → PASS.
- [ ] **Step 5: Commit** `feat(minis): pure logic and module group`.

### Task 2: El esquema de las fichas

**Files:**
- Create: `supabase/migrations/20261116120000_mini_schema.sql`, `supabase/tests/mini_schema.test.sql`

**Interfaces:**
- Produces (todas en `character_sheets`): `kind text not null default 'character' check (kind in ('character','mini','model'))`; `playthrough_id uuid` (FK a `playthroughs`, `on delete cascade`); `participation_id` pasa a **nullable** (sigue `unique`); `owner_participation_id uuid` (FK compuesta a `participations (id, world_id)`, `on delete set null`); `name text check (name is null or char_length(name) between 1 and 80)`; `portrait_asset_id uuid` (FK a `assets`, `on delete set null`); `duration_kind text check (in ('rounds','rest'))`, `rounds_left integer check (between 0 and 9999)`; `starred boolean not null default false`; `position text not null default 'a0'`; `dismissed_at timestamptz`; `is_public boolean not null default false`; `source_model_id uuid`. Checks de coherencia: `character` ⇔ `participation_id is not null` y `owner_participation_id = participation_id` y `playthrough_id is not null`; `mini` exige `name`, `playthrough_id` y sin `participation_id`; `model` exige `name` y no tiene `playthrough_id`, `participation_id` ni dueño; `duration_kind`/`rounds_left`/`dismissed_at` solo en `mini`; `is_public` solo en `model`. Índices en `(playthrough_id) where kind='mini'`, `(owner_participation_id) where kind='mini'`, `(world_id) where kind='model'`. La migración rellena `playthrough_id` y `owner_participation_id` de todas las fichas existentes.

- [ ] **Step 1: pgTAP** (`plan` a medida): una ficha de personaje recién creada tiene `kind = 'character'`, `playthrough_id` y `owner_participation_id` de su participación; la migración dejó **ninguna** ficha sin esos valores (consulta como administrador); insertar una `mini` sin nombre falla (`23514`); una `mini` con `participation_id` falla; un `model` con partida falla; una `mini` con dueño de otro mundo falla (FK compuesta); borrar la participación del dueño deja la `mini` suelta (`owner_participation_id` nulo) y sigue existiendo; borrar el personaje (`participation_id`) borra su ficha como hoy; `duration_kind` en un `character` falla; `rounds_left` 10.000 falla; borrar la partida borra sus `mini`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar en este orden: agregar columnas nullable, rellenar las existentes, recién después poner los checks. **Step 4:** `migration up --local`, `db:types`, `db:test` completo → PASS (ninguna prueba vieja cambia).
- [ ] **Step 5: Commit** `feat(minis): sheet kind, playthrough and owner columns`.

### Task 3: Quién ve una ficha, lectura y páginas de notas

**Files:**
- Create: `supabase/migrations/20261116130000_mini_viewer.sql`, `supabase/tests/mini_viewer.test.sql`

**Interfaces:**
- Consumes: columnas de la Tarea 2.
- Produces (reemplazos): `sheet_viewer(p_sheet_id, p_as_participation)` según la tabla de la spec: `character` igual que hoy pero con `playthrough_id` y `owner_participation_id` de la ficha (ya no une `participations`); `mini` → `gm`; `owner` si `owner_participation_id` está entre las participaciones de quien mira (o la de «Ver como…»); `mate` si es de la misma partida (**nunca** si está suelta o despedida); sin nada para los demás; `model` → `gm` o nulo. `get_sheet` devuelve además `kind` y `mini` (`{ name, ownerParticipationId, ownerCharacterName, durationKind, roundsLeft, dismissed, starred, templateName }`, nulo en un personaje) y, en una mini, `character` = `{ name: <nombre de la mini>, playerName: <jugador del dueño o null>, portraitAssetId: <el de la mini> }` para que la pantalla no cambie. `sheet_touch_session` usa `playthrough_id` de la ficha (nada en un `model`). `is_my_sheet_page` es verdadera para el dueño de una mini; el GM sigue por sus permisos. `can_read_asset` suma el retrato de una mini que `sheet_viewer` deja ver (con el módulo `identidad` público si es `mate`). `set_mini_portrait(p_sheet_id uuid, p_asset_id uuid) returns void` (dueño o GM; el activo debe ser del mundo).

- [ ] **Step 1: pgTAP:** matriz de la spec con Ana (dueña de Lyra), Bruno (otro jugador de la partida) y el GM: mini suelta → GM `gm`, Ana y Bruno nulo; asignada a Lyra → Ana `owner`, Bruno `mate`, y con ningún módulo público `get_sheet` de Bruno es nulo; despedida → Bruno nulo, Ana `owner`; un `model` → Ana y Bruno nulo; mini de otra partida del mismo mundo → `mate` solo si Bruno juega esa partida; reasignarla a Tork deja a Ana en nulo/`mate` **sin recargar** (la misma llamada); «Ver como…» Bruno desde el GM da `mate`; los **personajes** dan lo mismo que antes (`gm`/`owner`/`mate`/nulo); `get_sheet` de una mini devuelve `character.name` igual al de la mini y no `null`; `get_sheet` de un personaje no cambió sus claves; `is_my_sheet_page` verdadera para Ana solo mientras es dueña; `set_mini_portrait` por Bruno falla (`42501`).
- [ ] **Step 2:** FAIL. **Step 3:** implementar (reemplazos, `create or replace`). **Step 4:** `migration up`, `db:types`, `db:test` completo → PASS.
- [ ] **Step 5: Commit** `feat(minis): viewer, sheet read, notes access and portrait`.

### Task 4: Objetos y habilidades en una mini-ficha, y copia de contenido

**Files:**
- Create: `supabase/migrations/20261116140000_mini_sheet_functions.sql`, `supabase/tests/mini_sheet_functions.test.sql`

**Interfaces:**
- Produces (reemplazos que hoy unen `participations`): `get_sheet_items`, `ensure_item_page`, `ensure_ability_page`, `is_my_item_page`, `is_my_ability_page`, `take_catalog_item`, `take_world_ability`, `set_sheet_ability_hidden`, `accept_sheet_item` (no cambia salvo lo que rompa por el cambio de columna). `send_sheet_item` **rechaza** (`22023`, «Dar es solo entre personajes») cuando origen o destino no son `character`. `set_character_portrait` rechaza una ficha que no es de personaje. `sheet_copy_content(p_source uuid, p_target uuid) returns void` (interna): copia módulos, campos, objetos, habilidades, renglones, temporales, usos de habilidad y `extra_ability_categories` de la ficha origen a la destino **ya creada y vacía** (la rama de copia de `build_participation_sheet`, con el mapa de objetos y habilidades para re-apuntar costos); conserva `is_hidden`. `build_participation_sheet` la llama y además pone `kind`, `playthrough_id`, `owner_participation_id`.

- [ ] **Step 1: pgTAP:** Ana (dueña de una mini asignada) crea un objeto y una habilidad en ella y los ve; Bruno no; el GM sí; `take_catalog_item` y `take_world_ability` funcionan hacia una mini; `send_sheet_item` de Lyra a una mini falla y de una mini a Lyra también; `sheet_copy_content` sobre una ficha vacía copia un objeto con cantidad 3, una habilidad cuyo costo apunta a ese objeto (el costo apunta al objeto **nuevo**), un campo oculto (sigue oculto), un renglón de efecto y un temporal; el origen no cambia; copiar de personaje a personaje de otra partida (`build_participation_sheet … p_copy_from`) conserva el comportamiento de `sheet_copy.test.sql`/pruebas actuales.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up`, `db:types`, `db:test` completo → PASS.
- [ ] **Step 5: Commit** `feat(minis): sheet functions work for minis and extract sheet_copy_content`.

### Task 5: Moldes de fábrica y módulo `minifichas`

**Files:**
- Create: `supabase/migrations/20261116150000_mini_presets.sql`, `supabase/tests/mini_presets.test.sql`
- Modify: `src/lib/sheets/definition.test.ts` (los bloques JSON de los presets se unen y se validan con Zod, como en `ability_presets`), `src/components/sheet-templates/template-editor.tsx` y `template-draft.ts` (+ test) para que los moldes `mini` no ofrezcan `minifichas`

**Interfaces:**
- Produces: `sheet_templates.kind text not null default 'character' check (in ('character','mini'))`; `worlds.default_sheet_template_id` solo apunta a uno `character` (check por trigger o función). `sheet_mini_preset_definition(p_preset text) returns jsonb` (interna, `immutable`) con `mini_invocacion`, `mini_companero`, `mini_objeto` y `mini_aliado`; todos con identidad (nombre, nivel/tipo), recursos (`vida` con barra, `energia`), estados, stats (`ataque`, `defensa`, `velocidad` según el molde), habilidades (`abilityOptions`), objetos donde corresponda (Compañero y Aliado) y `identidad` pública. Un trigger al crear un mundo y una migración para los existentes crean los cuatro en `sheet_templates`. El módulo `minifichas` (`group: "minifichas"`, sin campos, `enabled: true`, `hud: false`, `public: false`) se suma a D&D Simplificado y Rolleandou con la mezcla de `sheet_merge_abilities` (no pisa uno propio, ni deja el molde inválido); `sheet_definition_is_valid` acepta el grupo `minifichas`. Los moldes `mini` **no** llevan el módulo.

- [ ] **Step 1: pgTAP:** el mundo del test tiene los cuatro moldes `mini` con `kind = 'mini'` y válidos; D&D y Rolleandou tienen el módulo `minifichas`; En blanco no; el predeterminado sigue siendo de personaje; asignar uno `mini` como predeterminado falla; un molde del GM con su propio módulo `minifichas` en otro grupo se queda como estaba. **Vitest:** los cuatro JSON validan con el esquema; el editor no ofrece `minifichas` en un molde `mini`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up`, `db:types`, `db:test`, `pnpm.cmd check` → PASS.
- [ ] **Step 5: Commit** `feat(minis): mini templates and the minifichas module`.
- [ ] **Step 6: Aviso al usuario:** tramo 1 listo (la base entiende mini-fichas, sin pantalla todavía); que sus fichas de personaje siguen igual (pruebas) y que el siguiente tramo permite crear, asignar y despedir.

---

## Tramo 2 — Ciclo de vida

### Task 6: Crear una mini-ficha

**Files:**
- Create: `supabase/migrations/20261116160000_mini_lifecycle.sql`, `supabase/tests/mini_create.test.sql`

**Interfaces:**
- Consumes: `sheet_add_from_definition`, `sheet_copy_content`, `sheet_position`, columnas y viewer de las tareas 2 a 4.
- Produces: `create_mini_sheet(p_playthrough_id uuid, p_name text, p_template_id uuid default null, p_owner_participation_id uuid default null) returns uuid`. Jugador: debe jugar esa partida, el dueño es **su** participación (si manda otra o ninguna, `42501`); GM: dueño opcional, que debe ser de esa partida (`22023` si no). Valida el molde (`kind = 'mini'`, del mundo), el nombre (1–80), los límites con `pg_advisory_xact_lock` por partida (40 vivas, `mini_limit` con `hint` «La partida ya tiene 40 mini-fichas»; 20 por dueño). Crea la página de notas en la carpeta oculta `Fichas · <partida>` (como `build_participation_sheet`), la ficha con `kind = 'mini'`, módulos y campos del molde, `position` al final. Registra `sheet_touch_session`.

- [ ] **Step 1: pgTAP:** Ana crea «Lobo gris» con el molde Compañero → existe, es suya, tiene los módulos del molde y su página; Ana intentando dárselo a la participación de Bruno → `42501`; Bruno (otro jugador) no la ve; el GM la crea suelta y solo él la ve; el GM la crea para Bruno; un molde de personaje como molde falla; nombre vacío o de 81 letras falla; la 41.ª viva de la partida falla y una **despedida** no cuenta; la 21.ª de un dueño falla; Ana sin ser de la partida → `42501`; la carpeta oculta se reutiliza (no se crea otra por mini-ficha).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up`, `db:types`, `db:test` → PASS.
- [ ] **Step 5: Commit** `feat(minis): create_mini_sheet with limits`.

### Task 7: Asignar, soltar, despedir, traer de vuelta, borrar y editar

**Files:**
- Modify: `supabase/migrations/20261116160000_mini_lifecycle.sql`
- Create: `supabase/tests/mini_lifecycle.test.sql`

**Interfaces:**
- Produces (todas `returns void`, reciben `p_sheet_id uuid` y bloquean la ficha con `for update`): `assign_mini_sheet(p_sheet_id, p_owner_participation_id)` (solo GM; el dueño debe ser de la misma partida; respeta los 20 por dueño); `release_mini_sheet(p_sheet_id)` (dueño o GM; queda suelta); `dismiss_mini_sheet` y `restore_mini_sheet` (dueño o GM; traer de vuelta respeta el límite de 40 y de 20); `delete_mini_sheet` (dueño o GM; borra en cascada las filas de la ficha y su página de notas); `update_mini_sheet(p_sheet_id, p_patch jsonb)` con `name`, `starred`, `durationKind` (`rounds`/`rest`/null) y `roundsLeft` (patch estricto, claves desconocidas `22023`; `roundsLeft` solo con `rounds`). Todas llaman a `sheet_notify` y `sheet_touch_session`.

- [ ] **Step 1: pgTAP:** el GM asigna una suelta a Lyra → Ana pasa a verla y Bruno la ve como `mate`; Ana intenta asignar a Bruno → `42501`; Ana la suelta → Ana ya no la ve (`sheet_viewer` nulo) y el GM sí, y sus objetos y habilidades siguen; reasignar de Lyra a Tork → Ana pierde el acceso en la misma transacción; asignar a una participación de **otra partida** → `22023`; despedir: Bruno ya no la ve, Ana sí y no cuenta para el límite; traer de vuelta con 40 vivas → `mini_limit`; borrar: no queda **ninguna** fila de la ficha en `sheet_modules`, `sheet_fields`, `sheet_items`, `sheet_abilities`, `sheet_ability_uses`, `effect_lines` ni `sheet_temp_effects`, y su página quedó borrada; borrar la de otro dueño por Bruno → `42501`; `update_mini_sheet` renombra, pone la estrella y una duración de 3 rondas; `roundsLeft` con `rest` falla; dos `dismiss` seguidos no fallan (idempotente).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up`, `db:types`, `db:test` → PASS.
- [ ] **Step 5: Commit** `feat(minis): assign, release, dismiss, restore, delete and update`.

### Task 8: Tarjetas

**Files:**
- Create: `supabase/migrations/20261116170000_mini_reads.sql`, `supabase/tests/mini_reads.test.sql`

**Interfaces:**
- Produces: `get_owned_minis(p_sheet_id uuid, p_as_participation uuid default null) returns jsonb` (las mini-fichas **del dueño** `p_sheet_id`, que debe ser un `character`; solo si quien mira es `gm`/`owner`, o `mate` con el módulo `minifichas` público; en ese último caso solo las vivas y sin lo oculto) y `get_playthrough_minis(p_playthrough_id uuid) returns jsonb` (solo GM: todas, asignadas y sueltas, con `ownerCharacterName`). Cada elemento tiene la forma de `MiniCard` de la Tarea 1: el primer recurso del molde (por `position`) con `current`/`max`, los estados prendidos que quien mira puede ver, `starred`, `dismissed`, duración, y el dueño. Un campo oculto nunca aparece (ni como primer recurso).

- [ ] **Step 1: pgTAP:** Ana ve sus dos mini-fichas con vida y estados; si el primer recurso está oculto, usa el siguiente visible (el oculto no se filtra); Bruno sin módulo público recibe `[]`; con el módulo público ve solo vivas y asignadas a Lyra; una despedida solo la ven Ana y el GM; `get_playthrough_minis` por Ana → `42501`; el GM ve la suelta con `ownerParticipationId` nulo; las tarjetas de una partida **no** incluyen las de otra.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up`, `db:types`, `db:test` → PASS.
- [ ] **Step 5: Commit** `feat(minis): card reads`.

### Task 9: Lecturas y acciones de la app

**Files:**
- Create: `src/server/queries/minis.ts`, `src/server/actions/minis.ts`, `src/server/actions/minis.test.ts`
- Modify: `src/i18n/es.ts` (sección `minis`), `src/lib/sheets/variables.ts` (el tipo de la ficha suma `kind` y `mini`)

**Interfaces:**
- Consumes: funciones de las tareas 6 a 8.
- Produces: `getOwnedMinis(sheetId, asParticipation?)`, `getPlaythroughMinis(playthroughId)`, `getMiniTemplates(worldId)` → `{ id, name, preset }[]`; acciones `createMini({ worldSlug, playthroughId, name, templateId, ownerParticipationId? })`, `assignMini({ worldSlug, id, ownerParticipationId })`, `releaseMini`, `dismissMini`, `restoreMini`, `deleteMini`, `updateMini({ worldSlug, id, patch })`, todas `Promise<MiniOutcome>` (`{ ok: true; id?: string } | { ok: false; error: string }`), con Zod estricto (nombre 1–80, `roundsLeft` 0–9.999, `patch` con `z.strictObject`) y el error de la base mostrado con su `hint` (`mini_limit` → `es.minis.errors.limit`; `42501` → `es.sheets.errors.notYours`); en «Ver como…» no se escribe. El tipo de `getSheet` expone `kind` y `mini`.

- [ ] **Step 1: Tests** (como `abilities.test.ts`): nombre vacío, de 81 letras, `roundsLeft` 10.000 y clave desconocida devuelven `{ ok: false }` sin llamar a la base; `mini_limit` se traduce; en «Ver como…» no llama a la base.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm.cmd check` → PASS.
- [ ] **Step 5: Commit** `feat(minis): server reads and actions`.
- [ ] **Step 6: Aviso al usuario:** tramo 2 listo (todo el ciclo de vida existe en la base, sin pantalla).

---

## Tramo 3 — Pantallas

### Task 10: La pantalla de una mini-ficha

**Files:**
- Create: `src/components/character-sheet/minis/mini-header.tsx`, `mini-header.test.tsx`
- Modify: `src/app/w/[worldSlug]/fichas/[sheetId]/page.tsx`, `src/components/character-sheet/sheet-screen.tsx`, `sheet-hud.tsx`, `portrait.tsx`, `src/i18n/es.ts`

**Interfaces:**
- Consumes: `sheet.kind`, `sheet.mini`, `updateMini`, `dismissMini`, `restoreMini`, `deleteMini`, `assignMini`, `releaseMini`.
- Produces: `MiniHeader({ worldSlug, sheet, ownerSheetHref, isGm, canEdit, participations })`: «Volver a la ficha de Lyra» (o a **Fichas** si está suelta), nombre editable al salir del campo, la duración (`durationText`) con su editor (**Rondas** / **Hasta descansar** / **Sin duración**), la estrella, **Despedir** (o **Traer de vuelta** si está despedida, con la ficha de solo lectura), **Borrar** (confirma), **Soltar** para el dueño y, solo para el GM, **Asignar a…** con las participaciones de la partida. `sheet-hud.tsx` muestra para una mini el nombre, el molde y «de <personaje>»; `portrait.tsx` sube el retrato por `set_mini_portrait`. La página sirve `kind = 'mini'` con la misma pantalla de ficha; un `model` solo lo abre el GM; el título del documento usa el nombre de la mini-ficha.

- [ ] **Step 1: Tests** (`renderToStaticMarkup`): el dueño ve **Despedir**, **Soltar** y no **Asignar a…**; el GM ve **Asignar a…**; una despedida muestra **Traer de vuelta** y no los campos editables; sin dueño el enlace de vuelta apunta a **Fichas**; un compañero no ve ninguna acción.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm.cmd check` → PASS.
- [ ] **Step 5: Commit** `feat(minis): mini sheet screen and header`.

### Task 11: Pestaña Mini-fichas, tarjetas y barra superior

**Files:**
- Create: `src/components/character-sheet/minis/minis-tab.tsx`, `mini-card.tsx`, `new-mini-form.tsx`, `pinned-minis.tsx` y sus tests
- Modify: `src/components/character-sheet/sheet-screen.tsx`, `sheet-tabs.tsx`, `src/app/w/[worldSlug]/fichas/[sheetId]/page.tsx`, `src/i18n/es.ts`

**Interfaces:**
- Consumes: `MiniCard`, `groupMinis`, `getOwnedMinis`, `createMini`, `updateMini`, `restoreMini`.
- Produces: `MinisTab({ worldSlug, sheet, cards, templates, canEdit, isGm })`: tarjetas (retrato, nombre, molde, barra del primer recurso, estados, duración, estrella), **Nueva mini-ficha** (nombre + molde), **Despedidas** plegable con **Traer de vuelta**; tocar una tarjeta abre `/w/<mundo>/fichas/<id>`. `PinnedMinis({ cards })`: las de estrella como tarjetas chicas en la barra superior, enlazadas. La pestaña aparece si la ficha tiene el módulo `minifichas` y quien mira lo puede ver (un compañero ve solo las tarjetas vivas con lo público). La estrella se guarda con `updateMini` y vuelve a pintar sin recargar (`useItemSaver`).

- [ ] **Step 1: Tests:** una viva con estrella aparece primero; una despedida solo dentro de **Despedidas**; el compañero no ve **Nueva mini-ficha** ni estrella editable; la barra del primer recurso muestra `12/20`; sin mini-fichas aparece el texto vacío; `PinnedMinis` no muestra las despedidas.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm.cmd check` → PASS.
- [ ] **Step 5: Commit** `feat(minis): minis tab, cards and pinned strip`.

### Task 12: El GM: mini-fichas de la partida y moldes

**Files:**
- Create: `src/components/character-sheet/minis/playthrough-minis.tsx` (+ test)
- Modify: `src/app/w/[worldSlug]/fichas/page.tsx`, `src/components/character-sheet/sheets-table.tsx`, `src/server/queries/sheets.ts` (la lista de fichas filtra `kind = 'character'`), `src/components/sheet-templates/template-editor.tsx`, `src/app/w/[worldSlug]/ajustes/page.tsx`, `src/server/actions/sheet-templates.ts`

**Interfaces:**
- Produces: en **Fichas**, debajo de cada partida, «Mini-fichas de la partida» con `PlaythroughMinis({ worldSlug, playthroughId, cards, templates, participations })`: asignadas (con el personaje) y sueltas, **Nueva mini-ficha** (nombre, molde, dueño opcional) y **Asignar a…** por fila. En **Ajustes → Moldes**, dos listas: «Personajes» y «Mini-fichas»; **Nuevo molde de mini-ficha** parte de uno de los cuatro de fábrica; el editor es el mismo.

- [ ] **Step 1: Tests:** la tabla de **Fichas** no lista ninguna mini; `PlaythroughMinis` muestra la suelta con **Asignar a…** y la asignada con el nombre del personaje; la lista de moldes separa los dos tipos.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm.cmd check` → PASS.
- [ ] **Step 5: Commit** `feat(minis): GM playthrough list and mini templates in settings`.
- [ ] **Step 6: Aviso al usuario:** tramo 3 listo, con qué probar en el navegador (PC y celular): prender el módulo, **Aplicar a fichas**, **Nueva mini-ficha** con el molde Compañero, abrirla, subirle vida, despedirla y traerla de vuelta; como GM, asignarla a otro jugador.

---

## Tramo 4 — Juego

### Task 13: Ronda, descanso y duración

**Files:**
- Create: `supabase/migrations/20261116180000_mini_rounds.sql`, `supabase/tests/mini_rounds.test.sql`

**Interfaces:**
- Consumes: `advance_sheet_round` y `rest_sheet` de `20261115180000_ability_recovery.sql` (devuelven `jsonb`).
- Produces (reemplazos): `advance_sheet_round(p_sheet_id)` sobre un `character` **también** avanza a cada mini-ficha viva que tiene como dueño (temporales y usos por ronda, como en la ficha, y `rounds_left - 1` de su duración); la que llega a 0 se despide (`dismissed_at = now()`); devuelve además `minisEnded: text[]` (nombres) y suma lo recuperado en `recovered`. `rest_sheet(p_sheet_id)` hace lo mismo con los temporales «hasta descansar», los usos «al descansar» y despide las de duración `rest` (`minisEnded`). Sobre una `mini` solo afecta a esa mini-ficha, sin cascada; sobre un `model` falla (`22023`). Se ignoran las ya despedidas.

- [ ] **Step 1: pgTAP:** Lyra con dos minis: una de 2 rondas y otra sin duración con un temporal de 1 ronda y una habilidad con 1 uso que se recupera por ronda; **Pasó una ronda** deja la primera en 1, termina el temporal, recupera el uso y `minisEnded` vacío; la segunda ronda despide a la primera y `minisEnded = ['Lobo gris']`; **Descansé** despide una de duración `rest` y apaga sus temporales «hasta descansar»; una mini suelta no se mueve con la ronda de Lyra; una ronda sobre la propia mini no toca a las otras; una despedida no cambia; las pruebas de `ability_recovery.test.sql` siguen verdes (la forma de retorno de un personaje sin minis no cambia más que por el campo nuevo); la función bloquea la ficha del personaje antes de tocar las minis, así que dos rondas seguidas se ejecutan una detrás de otra.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (bloquear primero la ficha del personaje y después las minis ordenadas por id). **Step 4:** `migration up`, `db:types`, `db:test` → PASS.
- [ ] **Step 5: Commit** `feat(minis): rounds and rests reach owned minis, with duration`.

### Task 14: Tiradas, avisos y botones de ronda

**Files:**
- Create: `supabase/migrations/20261116190000_mini_use_notices.sql`, `supabase/tests/mini_use_notices.test.sql`
- Modify: `src/components/character-sheet/sheet-screen.tsx` (etiqueta de las tiradas), `src/components/character-sheet/effects/active-effects-zone.tsx` (avisos), `src/lib/sheets/effects.ts` (texto del aviso de ronda), `src/i18n/es.ts`

**Interfaces:**
- Produces: `use_sheet_ability` y `undo_sheet_ability_use` (reemplazos) arman «<nombre> usó <habilidad>» con `character_sheets.name` si la ficha es `mini` (el del personaje si no), y la participación del registro es la del dueño (nula si está suelta); la visibilidad sigue las reglas de la parte 4 (oculta o «solo GM» → privado). Las tiradas desde una mini-ficha mandan `label = "<mini> (de <personaje>)"` o solo `<mini>` si está suelta. El aviso de **Pasó una ronda** suma «Terminó el Lobo gris.» / «Terminaron: …» cuando `minisEnded` no está vacío (`es.minis.ended(names)`).

- [ ] **Step 1: pgTAP:** el aviso de Ana usando «Mordisco» en «Lobo gris» dice «Lobo gris usó Mordisco» y Bruno lo ve en el registro; una habilidad oculta de la mini sigue siendo solo del GM; un uso en un personaje no cambió («Lyra usó Bola de fuego»); deshacer tacha el aviso; el GM usando en una mini suelta deja el aviso sin participación. **Vitest:** `es.minis.ended(["Lobo gris"])` → «Terminó: Lobo gris.»; con dos, «Terminaron: A, B.».
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up`, `db:types`, `db:test`, `pnpm.cmd check` → PASS.
- [ ] **Step 5: Commit** `feat(minis): use notices, roll labels and round notices`.
- [ ] **Step 6: Aviso al usuario:** tramo 4 listo; probar en el navegador: darle duración de 2 rondas a una mini-ficha, tocar **Pasó una ronda** dos veces en la ficha del dueño (se despide sola), usar una habilidad de la mini-ficha y ver el aviso en el registro.

---

## Tramo 5 — Catálogo

### Task 15: Modelos, invocar y guardar como modelo

**Files:**
- Create: `supabase/migrations/20261116200000_mini_catalog.sql`, `supabase/tests/mini_catalog.test.sql`

**Interfaces:**
- Consumes: `sheet_copy_content`, `sheet_add_from_definition`, `create_mini_sheet`.
- Produces: `create_world_mini(p_world_id uuid, p_name text, p_template_id uuid) returns uuid` (solo GM; crea una ficha `model` con su página en la carpeta oculta del mundo `Modelos de mini-ficha`, hasta 100 por mundo); `set_world_mini_public(p_sheet_id uuid, p_public boolean)`; `delete_world_mini(p_sheet_id)`; `get_world_minis(p_world_id uuid) returns jsonb` (GM: todos con `isPublic`; jugador: **solo los públicos**, `{ id, name, templateName, primaryResourceLabel }` sin campos ni página); `take_world_mini(p_playthrough_id uuid, p_model_id uuid, p_owner_participation_id uuid default null) returns uuid` (jugador: a **su** participación, solo públicos; GM: cualquiera, dueño opcional; copia completa con `sheet_copy_content`, `source_model_id`, límites de la Tarea 6); `save_mini_as_model(p_sheet_id uuid) returns uuid` (solo GM; copia la mini-ficha a un `model` **no público**).

- [ ] **Step 1: pgTAP:** el GM crea un modelo con un objeto de cantidad 2, una habilidad que gasta ese objeto, un temporal y un campo oculto; Ana no lo ve (`get_world_minis` vacío) hasta que el GM lo publica; entonces ve nombre y molde pero **ningún** campo; Ana lo invoca: la copia es suya, tiene el objeto, la habilidad cuesta el objeto **nuevo** (cambiar su cantidad no toca el modelo), el temporal y el campo oculto, que Ana **no ve**, mientras el GM sí; modificar la copia no cambia el modelo y borrar el modelo no cambia la copia; Ana invocando un modelo no público → `42501`; invocar con 40 vivas → `mini_limit`; Bruno no puede invocar «a nombre de» Ana; `save_mini_as_model` por Ana → `42501`, por el GM crea un modelo no público idéntico; el modelo no aparece en `get_playthrough_minis` ni en la lista de **Fichas**; el modelo número 101 falla.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up`, `db:types`, `db:test` → PASS.
- [ ] **Step 5: Commit** `feat(minis): world models, take and save as model`.

### Task 16: Catálogo en pantalla

**Files:**
- Create: `src/components/catalog/catalog-minis.tsx`, `catalog-minis.test.tsx`, `src/components/character-sheet/minis/invoke-mini.tsx` (+ test)
- Modify: `src/server/queries/minis.ts`, `src/server/actions/minis.ts` (+ test), `src/components/catalog/catalog-screen.tsx`, `src/app/w/[worldSlug]/catalogo/page.tsx`, `src/components/character-sheet/minis/minis-tab.tsx` (**Invocar del catálogo**), `src/components/character-sheet/minis/mini-header.tsx` (**Guardar como modelo**), `src/i18n/es.ts`

**Interfaces:**
- Produces: `getWorldMinis(worldId)`; acciones `createWorldMini`, `setWorldMiniPublic`, `deleteWorldMini`, `takeWorldMini({ worldSlug, playthroughId, modelId, ownerParticipationId? })`, `saveMiniAsModel`. La pestaña **Mini-fichas** del catálogo: el GM ve todos con el interruptor **Visible para jugadores: <nombre>**, **Nuevo modelo** (nombre + molde) y abre el modelo con la **pantalla completa de ficha** (`/w/<mundo>/fichas/<id>`); el jugador ve los públicos con **Invocar** (que lo deja asignado a su personaje activo y lo abre). **Del catálogo** en la pestaña de la ficha lista los públicos igual que las habilidades.

- [ ] **Step 1: Tests:** el jugador no ve el interruptor ni **Nuevo modelo**; **Invocar** aparece solo si hay una ficha que reciba; el GM ve **Guardar como modelo**, el jugador no; la acción rechaza nombre vacío sin llamar a la base.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm.cmd check` → PASS.
- [ ] **Step 5: Commit** `feat(minis): catalog tab, invoke and save as model`.
- [ ] **Step 6: Aviso al usuario:** tramo 5 listo; probar en el navegador: crear un modelo «Espíritu del bosque», publicarlo, invocarlo como jugador y ver que cambiar la copia no toca el modelo.

---

## Tramo 6 — Cierre

### Task 17: Semilla y pruebas de punta a punta

**Files:**
- Create: `e2e/minis.spec.ts`
- Modify: `supabase/seed.sql`

**Interfaces:**
- Seed (todo inventado, cargado a mano en la base local): la mini-ficha «Lobo gris» de Lyra (molde Compañero) con la vida 12/20 y un campo **oculto** `Instinto CANARIO-9b2c4e71-campo`; una mini-ficha **suelta** del GM «Sombra CANARIO-5a1d8f30-suelta»; un modelo **no público** «Modelo CANARIO-e4f60b92-modelo». Ninguno puede llegar a Ana ni a Bruno (salvo «Lobo gris» sin su campo oculto, que Ana sí ve).

- [ ] **Step 1: Flujos** (copiar el arranque de `e2e/abilities.spec.ts`: `signIn`, `person`, `sheetOf`, `watchLeaks`, `openSheet`, `showTab`, `saved`; nombres con `run`): (1) Ana crea «Chispa» con el molde Invocación, le baja la vida, le pone 2 rondas y, con **Pasó una ronda** dos veces en la ficha de Lyra, se despide sola con el aviso «Terminó: Chispa.»; la trae de vuelta desde **Despedidas**; (2) Ana tira desde la mini-ficha y Bruno ve «Chispa (de Lyra)» en el registro; (3) una habilidad de la mini-ficha con costo de su propia vida: **Usar** descuenta y Deshacer devuelve; (4) el GM reasigna «Chispa» a Bruno: Ana ya no puede abrirla (404/no encontrada) y Bruno sí; (5) Ana invoca un modelo público que creó el GM; (6) **canario:** Ana, Bruno y el GM recorren la ficha de Lyra, su pestaña Mini-fichas y las pantallas; Ana y Bruno **nunca** reciben `CANARIO-9b2c4e71-campo`, `CANARIO-5a1d8f30-suelta` ni `CANARIO-e4f60b92-modelo` en ninguna respuesta (`watchLeaks`), el GM sí (control). Limpieza: cada flujo borra lo que creó.
- [ ] **Step 2:** correr `pnpm.cmd e2e -g "Mini-fichas|canario"`, iterar, y después `pnpm.cmd e2e` completo (revisar que el seed nuevo no rompe `sheets`, `inventory`, `abilities` ni los canarios previos; rerun aislado si una prueba de dados flaquea por carga).
- [ ] **Step 3: Commit** `test(minis): end-to-end flows and canary`.

### Task 18: Documentación, publicación y cierre

**Files:**
- Modify: `docs/guias/FM-fichas-modulares.md` (parte 5 ✅, sección **Mini-fichas** y **Qué probar**), `docs/ROADMAP.md`, `docs/DATA_MODEL.md`, `docs/PERMISSIONS.md` (fila de mini-fichas), `docs/superpowers/specs/2026-11-07-fichas-modulares-minifichas-design.md` (estado: aprobada e implementada)

- [ ] **Step 1:** actualizar los documentos y la memoria del proyecto (`project-fichas-modulares.md` y `MEMORY.md`).
- [ ] **Step 2:** `pnpm.cmd check`, `pnpm.cmd format:check`, `pnpm.cmd db:test`, `pnpm.cmd e2e` → todo PASS.
- [ ] **Step 3:** revisión final de toda la rama por un revisor nuevo (Sonnet), con este plan, la spec y el Review Focus; arreglar lo Crítico e Importante en una pasada, cada arreglo con su prueba.
- [ ] **Step 4:** abrir el PR (`feat/fm-minifichas`), `get_status` y vincularlo, esperar el CI en verde.
- [ ] **Step 5:** `pnpm.cmd exec supabase db push --dry-run` y, con el CI verde, `pnpm.cmd exec supabase db push --yes` (el usuario autorizó correrlo; verificar antes con `supabase migration list` cuántas pendientes hay); después `git stash push -m cfg supabase/config.toml`, `gh pr merge --rebase --delete-branch`, `git checkout main`, `git pull`, `git stash pop`.
- [ ] **Step 6: Aviso al usuario:** parte 5 publicada; qué probar en Vercel; y que con esto terminan las cinco partes de las fichas modulares.

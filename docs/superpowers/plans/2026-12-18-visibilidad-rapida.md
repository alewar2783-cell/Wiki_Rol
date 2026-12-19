# A1 Visibilidad rápida — plan

> **For agentic workers:** usar superpowers:executing-plans. Pasos con checkbox.

**Goal:** `get_world_tree` y `get_graph` rápidos a 10 000 páginas sin cambiar qué ve nadie.
**Architecture:** `viewer_ctx(world)` calcula «quién pregunta» una vez; `can_see_ctx` / `known_by_active_ctx` aplican las mismas reglas leyendo ese contexto; las dos RPC se reescriben con ellos.
**Tech Stack:** Postgres/Supabase (migración SQL), pgTAP, Supabase aparte `wiki-rol-perf` (55322).
**Spec:** `docs/superpowers/specs/2026-12-18-visibilidad-rapida-design.md`

## Global Constraints
- Migración nueva `supabase/migrations/20261218120000_visibilidad_rapida.sql`; ninguna aplicada se edita.
- `can_see`, `known_by_active`, RLS, `maps`, `map_fog` no se tocan. Misma firma y grants de las RPC.
- Solo Supabase aparte (`supabase_db_wiki-rol-perf`, `MSYS_NO_PATHCONV=1`). Sin `db push` a la nube.
- SECURITY DEFINER lleva `set search_path = ''` y `-- DEFINER: motivo`.

## Review Focus
- GM «ver como» un personaje: debe ver exactamente lo de ese personaje (test de equivalencia).
- Usuario ajeno al mundo: `get_graph` null y árbol vacío, como hoy.
- Página `private` ajena y `custom` sin mi participación: no aparecen (ni como padre visible).
- `known_by_active` con partida/campaña distinta a la activa; sin participación activa.
- Papelera/items/abilities/diarios siguen fuera.

### Task 1: Medir línea base (hecho en parte)
- [ ] Correr `medir-db.mjs` (jugador y GM) → guardar `resultados-antes.json`; anotar árbol, página grande, grafo.

### Task 2: Prueba de equivalencia (primero, debe fallar por funciones inexistentes)
**Files:** Create `supabase/tests/visibilidad_rapida.test.sql`
**Interfaces:** consume `public.viewer_ctx(uuid)`, `public.can_see_ctx(public.viewer_ctx, visibility_level, uuid[], uuid) -> boolean`, `public.known_by_active_ctx(public.viewer_ctx, uuid, uuid, visibility_level, uuid[], uuid) -> boolean`.
- [ ] Fixture: mundo con GM, Ana (partida 1), Bruno (partida 2 / otra campaña), Carla ajena; páginas/bloques/propiedades con all/custom/private/gm, campaña/partida, enlaces.
- [ ] Por cada actor (GM, GM-ver-como Ana, Ana, Bruno, Carla): conjunto de `can_see` == `can_see_ctx` y `known_by_active` == `known_by_active_ctx` en pages, blocks, property_definitions, page_property_values, links; ids y flags de `get_world_tree` == referencia con funciones viejas; `get_graph` (entero y local) == copia pg_temp del cuerpo viejo.
- [ ] Correr → falla (no existen).

### Task 3: Migración
**Files:** Create la migración.
- [ ] `viewer_ctx`, `can_see_ctx`, `known_by_active_ctx`, y `create or replace` de `get_world_tree(uuid, uuid)` y `get_graph(...)` usando el contexto (cuerpos actuales: tree en `20261115140000_ability_pages.sql`, graph en `20261130120300_graph_manual_edges.sql`). `acts_as_gm` también desde el contexto.
- [ ] Aplicar a `wiki-rol-perf` con psql; correr el test y `graph*.test.sql`, y los tests de árbol existentes → verde.
- [ ] Commit.

### Task 4: Medir después
- [ ] Re-correr `medir-db.mjs` → tabla antes/después. Si no llega: `EXPLAIN` y ajustar (plan B: predicado inline).
- [ ] Medición web (`medir-web.mjs`) de página grande.

### Task 5: Verificación y docs
- [ ] `pnpm db:types` si cambian tipos, typecheck, lint, format:check, test, build; e2e de árbol, grafo, permisos contra el Supabase aparte.
- [ ] Guía F12e (tabla antes/después), ROADMAP A1, PERMISSIONS (nota del helper), CODESTYLE si aplica. PR sin mergear.

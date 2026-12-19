# A1 — Visibilidad rápida (árbol y grafo) — diseño corto

## Por qué
Con 10 000 páginas, `get_world_tree` tarda 6,2 s (jugador) y falla por tiempo (GM); `get_graph` sin centro falla.
Medido (EXPLAIN ANALYZE, Supabase aparte, jugador que ve 8 764 páginas): el filtro `can_see()` fila por fila cuesta
~3,4 s (≈0,35 ms/fila: cada llamada reconsulta `auth.uid()`, `my_gm_world_ids()`, `my_world_ids()`,
`my_participation_ids()`); `known_by_active()` fila por fila (plpgsql que consulta tablas) suma ~3 s. Leer las filas
sin filtrar: 2 ms. La hipótesis del ROADMAP se confirma, y se suma `known_by_active`.

## Objetivo
Árbol < 1 s, página grande < 2 s (4G simulada). **Sin cambiar qué ve cada usuario.**
No-objetivos: tocar RLS, `can_see`, `maps`, `map_fog`; cambiar la forma de las respuestas.
Anti-objetivo: cualquier fila visible/oculta distinta a la de hoy.

## Enfoque elegido
Calcular «quién pregunta» **una vez** por llamada y aplicar la regla como comparación simple por fila.
- `viewer_ctx(p_world_id)` (security definer, stable): devuelve un registro con uid, es_miembro, es_gm,
  «ver como» (activo, usuario, participaciones), mis participaciones, participación activa y su
  partida/campaña. Se llama después de `apply_view_as`.
- `can_see_ctx(ctx, vis, visible_to, owner)` y `known_by_active_ctx(ctx, campaign, playthrough, vis, visible_to, owner)`:
  las mismas reglas de `can_see` / `known_by_active`, pero leyendo del registro (sin consultas por fila).
- Nueva migración con `create or replace` de `get_world_tree` y `get_graph` (misma firma, mismos grants) que usan
  el contexto. Sin tocar migraciones aplicadas. `can_see` y `known_by_active` quedan intactas (RLS y vara de medir).
- Si las funciones helper no se inlinean y siguen caras, se escribe la condición directo en las consultas (plan B).

## Alternativas descartadas
- Columna/tabla de visibilidad precalculada: se desactualiza, más superficie de fuga.
- Cachear por sesión: mismo riesgo, y RLS no lo usaría.

## Prueba de seguridad (lo más importante)
pgTAP: para GM, GM «ver como», jugador, otro jugador de otra partida y ajeno al mundo, con audiencias
custom/private/all, `can_see_ctx` = `can_see` y `known_by_active_ctx` = `known_by_active` sobre todas las páginas,
bloques, definiciones y valores del fixture; y el árbol/grafo nuevos devuelven conjuntos idénticos a una
referencia escrita con las funciones viejas. Más e2e de árbol, grafo y permisos.

## Entrega
Migración nueva (sin `db push`: lo hace el orquestador), tabla antes/después en `docs/guias/F12e-rendimiento.md`,
ROADMAP/PERMISSIONS/CODESTYLE al día. PR contra `main` sin mergear.

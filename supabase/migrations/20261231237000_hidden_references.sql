-- Dos columnas que le contaban a un jugador que existe algo oculto.
--
-- 1. `game_sessions.summary_page_id`: las sesiones las ve cualquier miembro del mundo, pero su resumen nace oculto. La
--    columna decía que ese resumen existe y cuál es su página. Ahora la web pide los resúmenes con una función que
--    devuelve solo los que quien mira puede abrir.
-- 2. `sheet_items.catalog_item_id`: un objeto de la ficha decía de cuál del catálogo salió, aunque ese del catálogo no sea
--    público. Ninguna pantalla lee esta columna: la usan solo las funciones de la base.
--
-- El permiso de lectura era sobre la tabla entera, y así no se puede quitar una columna sola: se quita y se vuelve a dar
-- columna por columna. Una columna nueva en estas dos tablas ya no se lee sola: su migración tiene que dar el permiso
-- (`grant select (columna) on … to authenticated`) o explicar por qué no.
--
-- Orden: aplicar esta migración y publicar la web enseguida. En el medio, la web anterior no muestra la lista de sesiones
-- ni la sesión en curso. No se pierde nada.
-- Volver atrás:
--   grant select on public.game_sessions, public.sheet_items to authenticated;
--   drop function public.get_session_summaries(uuid), public.is_session_summary(uuid);

revoke select on public.game_sessions from authenticated;
grant select (id, world_id, playthrough_id, number, title, started_at, ended_at, world_day, created_by, auto_created,
  last_activity_at) on public.game_sessions to authenticated;

revoke select on public.sheet_items from authenticated;
grant select (id, world_id, sheet_id, name, equipped, quantity, uses, types, rarity, slot_key, slot_cost, description,
  page_id, pending_to_sheet_id, split_from_item_id, position, deleted_at, updated_by, created_at, updated_at, grade)
  on public.sheet_items to authenticated;

-- Los resúmenes de sesión de un mundo que quien mira puede abrir: todos para el GM, y los revelados para un jugador. De
-- los demás no dice nada: una sesión con el resumen oculto queda igual que una que no tiene.
-- DEFINER: la columna no se lee desde afuera.
create function public.get_session_summaries(p_world_id uuid)
returns table (session_id uuid, page_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.summary_page_id
  from public.game_sessions s
  where s.world_id = p_world_id and s.summary_page_id is not null
    and (s.world_id = any (public.my_gm_world_ids())
         or (s.world_id = any (public.my_world_ids()) and public.can_see_page(s.summary_page_id)));
$$;

-- ¿Esta página es el resumen de una sesión? A quien no puede abrirla, no: igual que con una página cualquiera.
create function public.is_session_summary(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.game_sessions s
    where s.summary_page_id = p_page_id
      and (s.world_id = any (public.my_gm_world_ids())
           or (s.world_id = any (public.my_world_ids()) and public.can_see_page(p_page_id))));
$$;

revoke execute on function public.get_session_summaries(uuid), public.is_session_summary(uuid) from public, anon;
grant execute on function public.get_session_summaries(uuid), public.is_session_summary(uuid) to authenticated;

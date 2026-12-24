-- La plantilla habitual de una colección la lee solo el GM.
--
-- Las plantillas son solo del GM, pero un jugador que ve la colección podía leer `collections.default_template_id`: un id
-- sin nombre que decía que la colección tiene una. Igual que `pages.template_id` (20261230120000_page_templates.sql), la
-- columna deja de leerse por la API, y el GM la pide con una función.
--
-- Cambiarla sigue igual: `update (default_template_id)` con la RLS de `collections`, que solo deja escribir al GM.
--
-- Orden: aplicar esta migración y publicar la web enseguida. En el medio, la web anterior no encuentra la plantilla
-- habitual: las entradas nuevas nacen en blanco. No se pierde nada de lo guardado.
-- Volver atrás:
--   grant select (default_template_id) on public.collections to authenticated;
--   drop function public.get_default_template_id(uuid);

revoke select (default_template_id) on public.collections from authenticated;

-- DEFINER: la columna no se lee desde afuera. A quien no es el GM, null: lo mismo que si no tuviera o no existiera.
create function public.get_default_template_id(p_collection_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.default_template_id
  from public.collections c
  where c.id = p_collection_id and c.world_id = any (public.my_gm_world_ids());
$$;

revoke execute on function public.get_default_template_id(uuid) from public, anon;
grant execute on function public.get_default_template_id(uuid) to authenticated;

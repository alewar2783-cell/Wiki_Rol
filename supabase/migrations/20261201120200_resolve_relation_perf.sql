-- Rendimiento de resolve_relation: mismos resultados y mismas reglas de visibilidad.
--
-- Antes, el planificador podía resolver el join recorriendo TODAS las páginas del mundo (y llamando
-- a acts_as_gm en cada una, unos 0,3 ms) para cada celda de relación. Pasaba cuando estimaba pocas
-- páginas por mundo: sin estadísticas (justo después de cargar datos) o con muchos mundos. Con
-- ~350 páginas y 300 celdas, la tabla de una colección tardaba ~40 s.
--
-- "limit 1" (p.id es único) impide que la subconsulta se una al join: se ejecuta una vez por id
-- pedido, buscando por la clave primaria.
create or replace function public.resolve_relation(p_value jsonb, p_world_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('pages', coalesce(jsonb_agg(
           case when t.id is not null
                then jsonb_strip_nulls(jsonb_build_object('id', t.id, 'title', t.title, 'icon', t.icon))
                else '{"hidden": true}'::jsonb end
           order by x.n), '[]'))
  from jsonb_array_elements_text(
         case when jsonb_typeof(p_value -> 'page_ids') = 'array' then p_value -> 'page_ids' else '[]' end
       ) with ordinality as x(e, n)
  left join lateral (
    select p.id, p.title, p.icon
    from public.pages p
    where p.id = case when public.is_uuid(x.e) then x.e::uuid end
      and p.world_id = p_world_id
      and (public.acts_as_gm(p_world_id)
           or (p.deleted_at is null
               and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)))
    limit 1
  ) as t on true;
$$;

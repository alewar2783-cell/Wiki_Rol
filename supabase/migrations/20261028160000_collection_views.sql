-- F4.3: vistas guardadas de una colección (DB-08, DB-10) y portada para la galería.
--
-- Una vista guarda cómo se ve la colección: tabla o galería, orden, filtro, agrupación,
-- columnas escondidas y anchos, y qué propiedades salen en cada tarjeta. Solo el GM las crea;
-- todos las pueden usar.
--
-- Cuidado (DB-11): el GM puede guardar un filtro sobre una columna oculta ("Debilidad contiene
-- fuego"). Por eso la configuración NO se puede leer directamente: llega por
-- get_collection_entries y, a quien no es GM, recortada a las columnas que ve.

create table public.collection_views (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  collection_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  kind text not null default 'table' check (kind in ('table', 'gallery')),
  config jsonb not null default '{}'
    check (jsonb_typeof(config) = 'object' and length(config::text) < 20000),
  position text not null default 'a0' collate "C",
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (collection_id, world_id) references public.collections (id, world_id) on delete cascade
);

create index collection_views_collection_idx on public.collection_views (collection_id, position);

create trigger collection_views_set_updated_at before update on public.collection_views
  for each row execute function public.set_updated_at();
create trigger collection_views_audit after insert or update or delete on public.collection_views
  for each row execute function public.audit_row();

-- ¿Quien pregunta ve la carpeta de esta colección?
create function public.can_see_collection(p_collection_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.collections c
    where c.id = p_collection_id and public.can_see_page(c.root_page_id));
$$;

alter table public.collection_views enable row level security;
create policy collection_views_select on public.collection_views for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or public.can_see_collection(collection_id)
  );
create policy collection_views_write_gm on public.collection_views for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

-- Sin "config" en la lectura directa (ver arriba)
revoke all on public.collection_views from anon, authenticated;
grant select (id, world_id, collection_id, name, kind, position, created_at, updated_at)
  on public.collection_views to authenticated;
grant insert (id, world_id, collection_id, name, kind, config, position)
  on public.collection_views to authenticated;
grant update (name, kind, config, position) on public.collection_views to authenticated;
grant delete on public.collection_views to authenticated;

-- La configuración de una vista recortada a las columnas que se ven (ids en texto): se quita
-- todo lo que mencione otra columna (orden, filtro, agrupación, escondidas, anchos, tarjetas).
create function public.view_config_for(p_config jsonb, p_columns text[])
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'sort', case when p_config -> 'sort' ->> 'by' = 'title'
                   or p_config -> 'sort' ->> 'by' = any (p_columns)
                 then p_config -> 'sort' end,
    'filter', case when p_config -> 'filter' ->> 'columnId' = any (p_columns)
                   then p_config -> 'filter' end,
    'groupBy', case when p_config ->> 'groupBy' = any (p_columns) then p_config -> 'groupBy' end,
    'hidden', (select jsonb_agg(e) from jsonb_array_elements_text(
                 case when jsonb_typeof(p_config -> 'hidden') = 'array'
                      then p_config -> 'hidden' else '[]' end) as e
               where e = any (p_columns)),
    'cardColumns', (select jsonb_agg(e) from jsonb_array_elements_text(
                 case when jsonb_typeof(p_config -> 'cardColumns') = 'array'
                      then p_config -> 'cardColumns' else '[]' end) as e
               where e = any (p_columns)),
    'widths', (select jsonb_object_agg(w.k, w.v) from jsonb_each(
                 case when jsonb_typeof(p_config -> 'widths') = 'object'
                      then p_config -> 'widths' else '{}' end) as w(k, v)
               where w.k = 'title' or w.k = any (p_columns)),
    'cardSize', case when p_config ->> 'cardSize' in ('s', 'm', 'l') then p_config -> 'cardSize' end
  ));
$$;

-- get_collection_entries (F4.1) devuelve también las vistas y la portada de cada entrada
create or replace function public.get_collection_entries(p_collection_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_col record;
  v_scope record;
  v_gm boolean;
  v_columns jsonb;
  v_column_ids text[];
  v_entries jsonb;
  v_views jsonb;
begin
  select c.id, c.world_id, c.root_page_id, p.title, p.icon, p.eff_visibility, p.eff_visible_to,
         p.owner_user_id, p.deleted_at
  into v_col
  from public.collections c join public.pages p on p.id = c.root_page_id
  where c.id = p_collection_id;
  if v_col.id is null then
    return null;
  end if;
  perform public.apply_view_as(v_col.world_id, p_as_participation);
  v_scope := public.viewer_scope(v_col.world_id);
  v_gm := v_scope.sees_all;
  -- Si no ve la carpeta, la colección "no existe" (misma respuesta que si no existiera)
  if not v_gm and (
       v_col.deleted_at is not null
       or not public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                                v_col.eff_visibility, v_col.eff_visible_to, v_col.owner_user_id)) then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', d.id, 'key', d.key, 'label', d.label, 'type', d.type, 'config', d.config,
           'section', d.section, 'position', d.position,
           'visibility', case when v_gm then d.visibility end,
           'visible_to', case when v_gm then to_jsonb(d.visible_to) end
         ) order by d.position, d.id), '[]')
  into v_columns
  from public.property_definitions d
  where d.collection_id = p_collection_id
    and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                          d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id);
  select coalesce(array_agg(c ->> 'id'), '{}') into v_column_ids
  from jsonb_array_elements(v_columns) as c;

  -- Vistas guardadas: al jugador le llega su configuración recortada a las columnas que ve
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', cv.id, 'name', cv.name, 'kind', cv.kind, 'position', cv.position,
           'config', case when v_gm then cv.config
                          else public.view_config_for(cv.config, v_column_ids) end
         ) order by cv.position, cv.id), '[]')
  into v_views
  from public.collection_views cv
  where cv.collection_id = p_collection_id;

  with columns as materialized (
    select d.id, d.type, d.world_id
    from public.property_definitions d
    where d.collection_id = p_collection_id
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', e.id, 'title', e.title, 'icon', e.icon, 'updated_at', e.updated_at,
           'known_by_active', public.known_by_active(e.world_id, e.campaign_id, e.playthrough_id,
                                                     e.eff_visibility, e.eff_visible_to, e.owner_user_id),
           'visibility', case when v_gm then e.visibility end,
           'cells', coalesce(cells.values, '{}'),
           -- la primera pestaña de imagen de su Infobox que se puede ver (portada en la galería)
           'cover', (select i.asset_id from public.infobox_images i
                     where i.page_id = e.id and i.asset_id is not null
                       and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts,
                                             v_scope.viewer, i.eff_visibility, i.eff_visible_to,
                                             i.eff_owner_user_id)
                     order by i.position, i.id limit 1),
           -- para el GM: las celdas que no son "como la entrada"
           'cell_visibility', case when v_gm then coalesce(cells.visibility, '{}') end
         ) order by e.title, e.id), '[]')
  into v_entries
  from public.pages e
  left join lateral (
    select jsonb_object_agg(v.property_id,
             case when c.type = 'relation' then public.resolve_relation(v.value, c.world_id)
                  else v.value end) as values,
           jsonb_object_agg(v.property_id, v.visibility) filter (where v.visibility <> 'all') as visibility
    from public.page_property_values v
    join columns c on c.id = v.property_id
    where v.page_id = e.id
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
  ) as cells on true
  where e.collection_id = p_collection_id
    and e.deleted_at is null
    and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                          e.eff_visibility, e.eff_visible_to, e.owner_user_id);

  return jsonb_build_object(
    'collection', jsonb_build_object('id', v_col.id, 'root_page_id', v_col.root_page_id,
                                     'title', v_col.title, 'icon', v_col.icon),
    'columns', v_columns,
    'entries', v_entries,
    'views', v_views);
end;
$$;

-- can_see_collection la usan las reglas RLS (se ejecuta con los permisos de quien lee)
revoke execute on function public.view_config_for(jsonb, text[])
  from public, anon, authenticated;

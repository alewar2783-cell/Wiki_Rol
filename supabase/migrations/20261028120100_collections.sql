-- F4.1: Colecciones (DB-01..03, DB-06, PERM-06, DATA_MODEL §3.4).
--
-- Una colección vive en una carpeta (root_page_id): sus entradas son páginas completas con
-- pages.collection_id. Sus columnas son property_definitions con collection_id (en lugar de
-- page_id) y aparecen solas en la Infobox de cada entrada, junto a sus propiedades sueltas.
--
-- Quién ve una celda = quien ve la entrada ∩ la columna ∩ la propia celda. Lo oculto no viaja:
-- get_collection_entries no manda ni la columna ni el valor (DB-11).
--
-- Las relaciones ({"page_ids": [...]}) crean enlaces en `links` (kind 'relation') como las
-- menciones: salen en los backlinks, y una página destino oculta se lee como ??? (DB-06, NAV-08).

-- ---------------------------------------------------------------------------
-- Colecciones
-- ---------------------------------------------------------------------------
-- El nombre y el ícono son los de su carpeta: así se ven exactamente cuando se ve la carpeta.
create table public.collections (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  root_page_id uuid not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  foreign key (root_page_id, world_id) references public.pages (id, world_id) on delete cascade
);

create trigger collections_set_updated_at before update on public.collections
  for each row execute function public.set_updated_at();
create trigger collections_audit after insert or update or delete on public.collections
  for each row execute function public.audit_row();

alter table public.collections enable row level security;

-- ¿Quien pregunta ve esta página (y no está en la papelera)? Para usar dentro de las reglas RLS,
-- que no pueden leer las columnas de visibilidad de pages.
create function public.can_see_page(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pages p
    where p.id = p_page_id and p.deleted_at is null
      and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id));
$$;

-- Se ve si se ve su carpeta (el esquema no es secreto; lo que esconde cada columna, sí)
create policy collections_select on public.collections for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or public.can_see_page(root_page_id)
  );
create policy collections_write_gm on public.collections for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.collections from anon, authenticated;
grant select (id, world_id, root_page_id, created_at, updated_at) on public.collections to authenticated;
grant insert (id, world_id, root_page_id) on public.collections to authenticated;
grant delete on public.collections to authenticated;

-- Entradas: una página pertenece como mucho a una colección (DB-01)
alter table public.pages add column collection_id uuid;
alter table public.pages add constraint pages_collection_fkey
  foreign key (collection_id, world_id) references public.collections (id, world_id)
  on delete set null (collection_id);
create index pages_collection_idx on public.pages (collection_id) where collection_id is not null;
grant select (collection_id), insert (collection_id), update (collection_id)
  on public.pages to authenticated;

create function public.pages_check_collection()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.collection_id is not null and exists (
       select 1 from public.collections c
       where c.id = new.collection_id and c.root_page_id = new.id) then
    raise exception 'La carpeta de una colección no puede ser una entrada de sí misma'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger pages_before_write_check_collection
  before insert or update of collection_id on public.pages
  for each row execute function public.pages_check_collection();

-- Al salir de una colección, sus celdas en esa página ya no tienen columna: se borran
create function public.pages_leave_collection()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.page_property_values v
  using public.property_definitions d
  where v.page_id = new.id and d.id = v.property_id and d.collection_id = old.collection_id;
  return null;
end;
$$;

create trigger pages_after_update_leave_collection
  after update of collection_id on public.pages
  for each row
  when (old.collection_id is not null and old.collection_id is distinct from new.collection_id)
  execute function public.pages_leave_collection();

-- ---------------------------------------------------------------------------
-- Columnas: propiedades de la colección (exactamente una de page_id / collection_id)
-- ---------------------------------------------------------------------------
alter table public.property_definitions alter column page_id drop not null;
alter table public.property_definitions add column collection_id uuid;
alter table public.property_definitions add constraint property_definitions_collection_fkey
  foreign key (collection_id, world_id) references public.collections (id, world_id)
  on delete cascade;
alter table public.property_definitions add constraint property_definitions_owner_check
  check (num_nonnulls(page_id, collection_id) = 1);
alter table public.property_definitions add constraint property_definitions_collection_key_key
  unique (collection_id, key);
create index property_definitions_collection_idx on public.property_definitions (collection_id, position)
  where collection_id is not null;
grant select (collection_id), insert (collection_id) on public.property_definitions to authenticated;

drop policy property_definitions_select on public.property_definitions;
create policy property_definitions_select on public.property_definitions for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or (public.can_see(world_id, eff_visibility, eff_visible_to, eff_owner_user_id)
        and (page_id is null or public.page_is_live(page_id)))
  );

-- Un valor ya no apunta a (propiedad, página): la columna de una colección no tiene página.
-- El trigger de abajo comprueba que la propiedad sea de la página o de su colección.
alter table public.page_property_values drop constraint page_property_values_property_id_page_id_fkey;
alter table public.page_property_values add constraint page_property_values_property_fkey
  foreign key (property_id) references public.property_definitions (id) on delete cascade;
create index page_property_values_property_idx on public.page_property_values (property_id);

-- ---------------------------------------------------------------------------
-- Valores: la propiedad tiene que ser de la página o de su colección, y una relación se
-- normaliza (ids de páginas de este mundo, sin repetir, de la colección destino si la hay)
-- ---------------------------------------------------------------------------
create function public.page_property_values_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_def record;
  v_collection uuid;
  v_target_collection text;
  v_ids uuid[];
begin
  select d.page_id, d.collection_id, d.type, d.config into v_def
  from public.property_definitions d where d.id = new.property_id;
  select p.collection_id into v_collection from public.pages p where p.id = new.page_id;
  if v_def.page_id is distinct from new.page_id
     and (v_def.collection_id is null or v_def.collection_id is distinct from v_collection) then
    raise exception 'La propiedad no es de esta página ni de su colección' using errcode = '23514';
  end if;

  if v_def.type = 'relation' then
    v_target_collection := v_def.config ->> 'collection_id';
    select coalesce(array_agg(p.id order by x.n), '{}') into v_ids
    from (
      select distinct on (t.e) t.e, t.n
      from jsonb_array_elements_text(
             case when jsonb_typeof(new.value -> 'page_ids') = 'array'
                  then new.value -> 'page_ids' else '[]' end) with ordinality as t(e, n)
      where public.is_uuid(t.e)
      order by t.e, t.n
    ) as x
    join public.pages p on p.id = x.e::uuid
    where p.world_id = new.world_id
      and p.id <> new.page_id
      and (v_target_collection is null or p.collection_id::text = v_target_collection);
    -- "una sola" página si la columna lo pide; nunca más de 50
    if v_def.config ->> 'multiple' = 'false' then
      v_ids := v_ids[1:1];
    end if;
    new.value := jsonb_build_object('page_ids', to_jsonb(coalesce(v_ids[1:50], '{}')));
  end if;
  return new;
end;
$$;

create trigger page_property_values_before_write_check
  before insert or update of property_id, page_id, value on public.page_property_values
  for each row execute function public.page_property_values_check();

-- ---------------------------------------------------------------------------
-- Enlaces de relación (DB-06): los mantiene la base, como los de las menciones
-- ---------------------------------------------------------------------------
alter table public.links drop constraint links_kind_check;
alter table public.links add constraint links_kind_check check (kind in ('mention', 'relation'));
alter table public.links alter column source_block_id drop not null;
alter table public.links add column source_property_value_id uuid
  references public.page_property_values (id) on delete cascade;
alter table public.links add constraint links_source_check check (
  (kind = 'mention' and source_block_id is not null and source_property_value_id is null)
  or (kind = 'relation' and source_property_value_id is not null and source_block_id is null));
alter table public.links add constraint links_value_target_key unique (source_property_value_id, target_page_id);

create function public.page_property_values_refresh_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.value = new.value then
    return null;
  end if;
  delete from public.links where source_property_value_id = new.id;
  if exists (select 1 from public.property_definitions d
             where d.id = new.property_id and d.type = 'relation') then
    insert into public.links (world_id, kind, source_page_id, source_property_value_id, target_page_id)
    select new.world_id, 'relation', new.page_id, new.id, x.e::uuid
    from jsonb_array_elements_text(new.value -> 'page_ids') as x(e)
    on conflict do nothing;
  end if;
  return null;
end;
$$;

create trigger page_property_values_after_write_links
  after insert or update of value on public.page_property_values
  for each row execute function public.page_property_values_refresh_links();

-- ---------------------------------------------------------------------------
-- Visibilidad efectiva (PERMISSIONS §3.5):
--   columna de colección ← (nada: su propia visibilidad)
--   celda (valor)        ← página ∩ columna ∩ la suya
-- Las propiedades sueltas siguen igual (definición ← página, valor ← definición).
-- ---------------------------------------------------------------------------
create or replace function public.infobox_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent record;
  v_def record;
  v_child_to uuid[] := '{}';
  v_result record;
begin
  new.visible_to := coalesce(array(select distinct unnest(new.visible_to)), '{}');
  if new.visibility = 'custom' then
    if not public.audiences_belong_to_world(new.world_id, new.visible_to) then
      raise exception 'Las audiencias deben ser campañas, partidas o personajes de este mundo'
        using errcode = '23514';
    end if;
    v_child_to := public.expand_audiences(new.world_id, new.visible_to);
  else
    new.visible_to := '{}';
  end if;

  if TG_ARGV[0] = 'property' then
    select d.eff_visibility as vis, d.eff_visible_to as vis_to, d.eff_owner_user_id as owner,
           d.collection_id
    into v_def from public.property_definitions d where d.id = new.property_id;
    if v_def.collection_id is null then
      v_parent := v_def;
    else
      -- celda de una colección: la página de la entrada ∩ la columna
      select r.visibility as vis, r.visible_to as vis_to, r.owner_user_id as owner
      into v_parent
      from public.pages p,
           public.combine_visibility(p.eff_visibility, p.eff_visible_to, p.owner_user_id,
                                     v_def.vis, v_def.vis_to) as r
      where p.id = new.page_id;
    end if;
  elsif new.page_id is null then
    -- columna de una colección: no tiene página encima
    select 'all'::public.visibility_level as vis, '{}'::uuid[] as vis_to, null::uuid as owner
    into v_parent;
  else
    select p.eff_visibility as vis, p.eff_visible_to as vis_to, p.owner_user_id as owner
    into v_parent from public.pages p where p.id = new.page_id;
  end if;

  select * into v_result
  from public.combine_visibility(v_parent.vis, v_parent.vis_to, v_parent.owner,
                                 new.visibility, v_child_to);
  new.eff_visibility := v_result.visibility;
  new.eff_visible_to := v_result.visible_to;
  new.eff_owner_user_id := v_result.owner_user_id;
  return new;
end;
$$;

-- Si cambia quién ve una entrada, también sus celdas de colección
create or replace function public.pages_cascade_visibility_to_infobox()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.property_definitions set visibility = visibility where page_id = new.id;
  update public.infobox_images set visibility = visibility where page_id = new.id;
  update public.page_property_values v set visibility = v.visibility
  from public.property_definitions d
  where v.page_id = new.id and d.id = v.property_id and d.collection_id is not null;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lectura
-- ---------------------------------------------------------------------------
-- Una relación tal como la ve quien lee: cada página con su título e ícono, o {"hidden": true}
-- (sin id) si no la ve. Mismo criterio que las menciones (resolve_mentions).
create function public.resolve_relation(p_value jsonb, p_world_id uuid)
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
    where public.is_uuid(x.e) and p.id = x.e::uuid
      and p.world_id = p_world_id
      and (public.acts_as_gm(p_world_id)
           or (p.deleted_at is null
               and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)))
  ) as t on true;
$$;

-- El texto de un valor para buscarlo (las opciones se leen por su nombre). Las relaciones no:
-- sus títulos dependen de quién busca. Sin "set search_path" para que se copie en la consulta.
create function public.property_value_text(p_type public.property_type, p_config jsonb, p_value jsonb)
returns text
language sql
immutable
parallel safe
as $$
  select case p_type::text
    when 'text' then p_value ->> 'text'
    when 'number' then p_value ->> 'number'
    when 'select' then (
      select o ->> 'label'
      from jsonb_array_elements(coalesce(p_config -> 'options', '[]')) as o
      where o ->> 'id' = p_value ->> 'option_id'
      limit 1)
    when 'multi_select' then (
      select string_agg(o ->> 'label', ', ')
      from jsonb_array_elements(coalesce(p_config -> 'options', '[]')) as o
      where coalesce(p_value -> 'option_ids', '[]') ? (o ->> 'id'))
  end;
$$;

-- La Infobox de una página: sus propiedades sueltas y, si es una entrada, las columnas de su
-- colección (primero). Para el GM, en una columna la visibilidad es la de la CELDA.
create or replace function public.get_page_infobox(p_page_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page record;
  v_is_gm boolean;
  v_images jsonb;
  v_properties jsonb;
begin
  select p.world_id, p.campaign_id, p.playthrough_id, p.collection_id, p.eff_visibility,
         p.eff_visible_to, p.owner_user_id, p.deleted_at
  into v_page from public.pages p where p.id = p_page_id;
  if v_page.world_id is null then
    return null;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  v_is_gm := public.acts_as_gm(v_page.world_id);
  if not v_is_gm and (
       v_page.deleted_at is not null
       or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                             v_page.owner_user_id)) then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'label', i.label, 'asset_id', i.asset_id, 'caption', i.caption,
           'position', i.position,
           'known_by_active', public.known_by_active(i.world_id, v_page.campaign_id, v_page.playthrough_id,
                                                     i.eff_visibility, i.eff_visible_to, i.eff_owner_user_id),
           'visibility', case when v_is_gm then i.visibility end,
           'visible_to', case when v_is_gm then to_jsonb(i.visible_to) end
         ) order by i.position, i.id), '[]')
  into v_images
  from public.infobox_images i
  where i.page_id = p_page_id
    and (v_is_gm or public.can_see(i.world_id, i.eff_visibility, i.eff_visible_to, i.eff_owner_user_id));

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', d.id, 'key', d.key, 'label', d.label, 'type', d.type, 'config', d.config,
           'section', d.section, 'position', d.position,
           'collection', d.collection_id is not null,
           -- un valor oculto no viaja aunque su fila se vea
           'value', case when v.id is not null and (v_is_gm or public.can_see(
                           v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id))
                         then case when d.type = 'relation'
                                   then public.resolve_relation(v.value, d.world_id)
                                   else v.value end end,
           'known_by_active', case
             when d.collection_id is not null and v.id is not null
               then public.known_by_active(v.world_id, v_page.campaign_id, v_page.playthrough_id,
                                           v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
             else public.known_by_active(d.world_id, v_page.campaign_id, v_page.playthrough_id,
                                         d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id) end,
           'visibility', case when v_is_gm then
             case when d.collection_id is null then d.visibility
                  else coalesce(v.visibility, 'all') end end,
           'visible_to', case when v_is_gm then
             case when d.collection_id is null then to_jsonb(d.visible_to)
                  else coalesce(to_jsonb(v.visible_to), '[]') end end,
           'column_visibility', case when v_is_gm and d.collection_id is not null then d.visibility end
         ) order by d.collection_id is null, d.position, d.id), '[]')
  into v_properties
  from public.property_definitions d
  left join public.page_property_values v on v.property_id = d.id and v.page_id = p_page_id
  where (d.page_id = p_page_id
         or (v_page.collection_id is not null and d.collection_id = v_page.collection_id))
    and (v_is_gm or public.can_see(d.world_id, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id));

  return jsonb_build_object('images', v_images, 'properties', v_properties);
end;
$$;

-- Las entradas de una colección con las columnas y celdas que quien lee puede ver (DB-07, DB-11).
-- Una columna oculta no viaja (ni su nombre); una celda oculta llega como si estuviera vacía.
-- Usa viewer_scope/scope_sees (la misma regla que can_see) para no llamar a can_see fila a fila.
create function public.get_collection_entries(p_collection_id uuid, p_as_participation uuid default null)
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
  v_entries jsonb;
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
    'entries', v_entries);
end;
$$;

-- Backlinks (NAV-03) también desde las relaciones: aparecen si quien pregunta ve la celda
-- (página ∩ columna ∩ celda). En ellas block_id es null y el fragmento es el nombre de la columna.
create or replace function public.get_page_backlinks(p_page_id uuid, p_as_participation uuid default null)
returns table (
  source_page_id uuid,
  source_title text,
  source_icon text,
  block_id uuid,
  snippet text,
  known_by_active boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page record;
begin
  select p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id, p.deleted_at
  into v_page from public.pages p where p.id = p_page_id;
  if v_page.world_id is null then
    return;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  -- Si no ve la página, tampoco ve quién la menciona (misma respuesta que si no existiera)
  if not public.acts_as_gm(v_page.world_id) and (
       v_page.deleted_at is not null
       or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                             v_page.owner_user_id)) then
    return;
  end if;

  return query
  select x.source_page_id, x.source_title, x.source_icon, x.block_id, x.snippet, x.known_by_active
  from (
    select sp.id as source_page_id, sp.title as source_title, sp.icon as source_icon,
           b.id as block_id, left(public.block_plain_text(b.content, b.world_id), 300) as snippet,
           public.known_by_active(b.world_id, sp.campaign_id, sp.playthrough_id,
                                  b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id) as known_by_active,
           b.position as pos
    from public.links l
    join public.blocks b on b.id = l.source_block_id
    join public.pages sp on sp.id = l.source_page_id
    where l.target_page_id = p_page_id
      and l.kind = 'mention'
      and l.source_page_id <> p_page_id
      and b.deleted_at is null
      and sp.deleted_at is null
      and public.can_see(sp.world_id, sp.eff_visibility, sp.eff_visible_to, sp.owner_user_id)
      and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
    union all
    select sp.id, sp.title, sp.icon, null::uuid, d.label,
           public.known_by_active(v.world_id, sp.campaign_id, sp.playthrough_id,
                                  v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id),
           d.position
    from public.links l
    join public.page_property_values v on v.id = l.source_property_value_id
    join public.property_definitions d on d.id = v.property_id
    join public.pages sp on sp.id = l.source_page_id
    where l.target_page_id = p_page_id
      and l.kind = 'relation'
      and l.source_page_id <> p_page_id
      and sp.deleted_at is null
      and public.can_see(sp.world_id, sp.eff_visibility, sp.eff_visible_to, sp.owner_user_id)
      and public.can_see(d.world_id, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
      and public.can_see(v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
  ) as x
  order by x.source_title, x.source_page_id, x.block_id is null, x.pos;
end;
$$;

revoke execute on function public.pages_check_collection(), public.pages_leave_collection(),
  public.page_property_values_check(), public.page_property_values_refresh_links(),
  public.resolve_relation(jsonb, uuid)
  from public, anon, authenticated;
revoke execute on function public.get_collection_entries(uuid, uuid) from public, anon;
grant execute on function public.get_collection_entries(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Búsqueda (F3.4): también en las celdas de colección y en el nombre de las opciones
-- ---------------------------------------------------------------------------
create or replace function public.search_world(
  p_world_id uuid,
  p_query text,
  p_as_participation uuid default null,
  p_limit integer default 20
)
returns table (
  kind text,           -- 'page' | 'block' | 'property'
  page_id uuid,
  block_id uuid,
  title text,
  icon text,
  snippet text,
  crumbs jsonb,
  rank real
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_nq text := public.normalize_text(trim(coalesce(p_query, '')));
  v_q tsquery;
  v_scope record;
  v_headline constant text :=
    'StartSel="⟦", StopSel="⟧", MaxWords=24, MinWords=10, ShortWord=2, MaxFragments=1';
  -- Un texto corto se muestra entero (con lo encontrado resaltado), sin recortar sus bordes
  v_short constant integer := 180;
begin
  if v_nq = '' then
    return;
  end if;
  perform public.apply_view_as(p_world_id, p_as_participation);
  v_scope := public.viewer_scope(p_world_id);
  if not v_scope.member then
    return;
  end if;
  v_q := public.search_tsquery(p_query);
  if v_q is not null and numnode(v_q) = 0 then
    v_q := null;  -- solo palabras vacías ("de", "la"): se busca solo en los títulos
  end if;

  return query
  with
  visible_pages as materialized (
    select p.id, p.title, p.icon, p.aliases, p.collection_id
    from public.pages p
    where p.world_id = p_world_id
      and p.deleted_at is null
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  ),
  page_hits as (
    -- si fue por un alias, el "fragmento" es ese alias
    select 'page'::text as kind, h.page_id, null::uuid as block_id, h.matched_alias as text,
           (2 + h.score)::real as rank
    from public.title_hits(p_world_id, v_nq) as h
    join visible_pages vp on vp.id = h.page_id
  ),
  block_hits as (
    select 'block'::text, b.page_id, b.id, null::text, ts_rank(s.tsv, v_q)::real
    from public.block_search s
    join public.blocks b on b.id = s.block_id
    join visible_pages vp on vp.id = b.page_id
    where v_q is not null
      and s.world_id = p_world_id
      and s.tsv @@ v_q
      and b.deleted_at is null
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
  ),
  -- Propiedades sueltas (se busca en el nombre y en el valor) y celdas de colección (solo en
  -- el valor: si no, buscar "nivel" devolvería todas las entradas del bestiario)
  property_rows as (
    select vp.id as page_id, d.label, pv.value_text,
           concat_ws(' ', d.label, pv.value_text) as match_text
    from visible_pages vp
    join public.property_definitions d on d.page_id = vp.id
    left join public.page_property_values v on v.property_id = d.id and v.page_id = vp.id
    cross join lateral (
      select case when v.id is not null
                       and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                                             v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
                  then public.property_value_text(d.type, d.config, v.value) end as value_text
    ) as pv
    where v_q is not null
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
    union all
    select vp.id, d.label, public.property_value_text(d.type, d.config, v.value),
           public.property_value_text(d.type, d.config, v.value)
    from visible_pages vp
    join public.property_definitions d on d.collection_id = vp.collection_id
    join public.page_property_values v on v.property_id = d.id and v.page_id = vp.id
    where v_q is not null
      and vp.collection_id is not null
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
  ),
  property_hits as (
    select 'property'::text, pr.page_id, null::uuid,
           concat_ws(': ', pr.label, pr.value_text),
           (0.5 + ts_rank(to_tsvector('public.wiki_es', coalesce(pr.match_text, '')), v_q))::real
    from property_rows pr
    where to_tsvector('public.wiki_es', coalesce(pr.match_text, '')) @@ v_q
  ),
  best as (
    select * from page_hits
    union all select * from block_hits
    union all select * from property_hits
    order by rank desc
    limit least(greatest(coalesce(p_limit, 20), 1), 50)
  )
  select h.kind, h.page_id, h.block_id, vp.title, vp.icon,
         case when h.kind = 'page' then t.text
              when char_length(t.text) <= v_short
                then ts_headline('public.wiki_es', t.text, v_q, 'StartSel="⟦", StopSel="⟧", HighlightAll=true')
              else ts_headline('public.wiki_es', t.text, v_q, v_headline)
         end,
         public.page_crumbs(h.page_id),
         h.rank
  from best h
  join visible_pages vp on vp.id = h.page_id
  left join public.blocks b on b.id = h.block_id
  -- el fragmento se arma con el texto que quien busca puede ver (menciones → título o ???)
  cross join lateral (
    select case when h.kind = 'block' then public.block_plain_text(b.content, b.world_id)
                else h.text end as text
  ) as t
  order by h.rank desc, vp.title;
end;
$$;

-- ---------------------------------------------------------------------------
-- Restaurar una versión (F2): las celdas de una columna borrada (o de otra colección) no vuelven
-- ---------------------------------------------------------------------------
create or replace function public.restore_save_point(p_batch_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch record;
  v_snap jsonb;
  v_restore uuid;
  v_headers text := current_setting('request.headers', true);
  v_item jsonb;
  v_before uuid;
begin
  select id, page_id, label, created_at, snapshot into v_batch
  from public.change_batches where id = p_batch_id and page_id is not null;
  if v_batch.id is null then
    raise exception 'Ese punto de guardado no existe' using errcode = 'P0002';
  end if;
  perform public.assert_page_gm(v_batch.page_id);
  v_snap := v_batch.snapshot;

  -- Volver al último punto sin nada pendiente: la página ya está así, no hay nada que hacer
  if not public.page_has_unsaved_changes(v_batch.page_id) and p_batch_id = (
    select id from public.change_batches
    where page_id = v_batch.page_id and kind in ('checkpoint', 'restore')
    order by created_at desc limit 1
  ) then
    return p_batch_id;
  end if;

  -- Lo que hubiera sin guardar no se pierde: queda en un punto "Antes de restaurar"
  -- (si al compactar no queda nada, p. ej. algo que se movió y se volvió a dejar igual, no se guarda)
  if public.page_has_unsaved_changes(v_batch.page_id) then
    v_before := public.create_save_point(v_batch.page_id, 'Antes de restaurar');
    delete from public.change_batches b
    where b.id = v_before and not exists (select 1 from public.audit_log a where a.batch_id = v_before);
  end if;

  -- Los cambios de la restauración van a su propio lote (el trigger lo lee de la cabecera)
  insert into public.change_batches (world_id, page_id, actor_user_id, via, kind, label, created_at)
  select world_id, v_batch.page_id, (select auth.uid()), 'restore', 'restore',
         'Restaurado: ' || coalesce(v_batch.label, to_char(v_batch.created_at, 'DD/MM HH24:MI')),
         clock_timestamp()
  from public.pages where id = v_batch.page_id
  returning id into v_restore;
  perform set_config('request.headers', json_build_object('x-batch-id', v_restore)::text, true);

  update public.pages set title = v_snap ->> 'title'
  where id = v_batch.page_id and title is distinct from v_snap ->> 'title';

  -- Bloques: los que no están en la foto, a la papelera; los de la foto, como estaban
  update public.blocks set deleted_at = now()
  where page_id = v_batch.page_id and deleted_at is null
    and id not in (select (x ->> 'id')::uuid from jsonb_array_elements(v_snap -> 'blocks') x);
  for v_item in select * from jsonb_array_elements(v_snap -> 'blocks') loop
    insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, props, position,
                               visibility, visible_to)
    select (v_item ->> 'id')::uuid, p.world_id, v_batch.page_id,
           (v_item ->> 'parent_block_id')::uuid, v_item ->> 'type', v_item -> 'content',
           v_item -> 'props', v_item ->> 'position',
           (v_item ->> 'visibility')::public.visibility_level,
           array(select jsonb_array_elements_text(v_item -> 'visible_to'))::uuid[]
    from public.pages p where p.id = v_batch.page_id
    on conflict (id) do update set
      parent_block_id = excluded.parent_block_id, type = excluded.type, content = excluded.content,
      props = excluded.props, position = excluded.position, visibility = excluded.visibility,
      visible_to = excluded.visible_to, deleted_at = null;
  end loop;

  -- Infobox: lo que no está en la foto se quita; lo de la foto vuelve como estaba
  delete from public.page_property_values
  where page_id = v_batch.page_id
    and id not in (select (x ->> 'id')::uuid from jsonb_array_elements(v_snap -> 'values') x);
  delete from public.property_definitions
  where page_id = v_batch.page_id
    and id not in (select (x ->> 'id')::uuid from jsonb_array_elements(v_snap -> 'properties') x);
  delete from public.infobox_images
  where page_id = v_batch.page_id
    and id not in (select (x ->> 'id')::uuid from jsonb_array_elements(v_snap -> 'images') x);

  for v_item in select * from jsonb_array_elements(v_snap -> 'properties') loop
    insert into public.property_definitions (id, world_id, page_id, key, label, type, config, section,
                                             position, visibility, visible_to)
    select (v_item ->> 'id')::uuid, p.world_id, v_batch.page_id, v_item ->> 'key', v_item ->> 'label',
           (v_item ->> 'type')::public.property_type, v_item -> 'config', v_item ->> 'section',
           v_item ->> 'position', (v_item ->> 'visibility')::public.visibility_level,
           array(select jsonb_array_elements_text(v_item -> 'visible_to'))::uuid[]
    from public.pages p where p.id = v_batch.page_id
    on conflict (id) do update set
      key = excluded.key, label = excluded.label, type = excluded.type, config = excluded.config,
      section = excluded.section, position = excluded.position, visibility = excluded.visibility,
      visible_to = excluded.visible_to;
  end loop;
  for v_item in select * from jsonb_array_elements(v_snap -> 'values') loop
    insert into public.page_property_values (id, world_id, page_id, property_id, value, visibility, visible_to)
    select (v_item ->> 'id')::uuid, p.world_id, v_batch.page_id, (v_item ->> 'property_id')::uuid,
           v_item -> 'value', (v_item ->> 'visibility')::public.visibility_level,
           array(select jsonb_array_elements_text(v_item -> 'visible_to'))::uuid[]
    from public.pages p where p.id = v_batch.page_id
      -- F4.1: una celda vuelve solo si su columna sigue siendo de la página o de su colección
      and exists (select 1 from public.property_definitions d
                  where d.id = (v_item ->> 'property_id')::uuid
                    and (d.page_id = p.id or d.collection_id = p.collection_id))
    on conflict (id) do update set
      value = excluded.value, visibility = excluded.visibility, visible_to = excluded.visible_to;
  end loop;
  for v_item in select * from jsonb_array_elements(v_snap -> 'images') loop
    insert into public.infobox_images (id, world_id, page_id, label, asset_id, caption, position,
                                       visibility, visible_to)
    select (v_item ->> 'id')::uuid, p.world_id, v_batch.page_id, v_item ->> 'label',
           (v_item ->> 'asset_id')::uuid, v_item ->> 'caption', v_item ->> 'position',
           (v_item ->> 'visibility')::public.visibility_level,
           array(select jsonb_array_elements_text(v_item -> 'visible_to'))::uuid[]
    from public.pages p where p.id = v_batch.page_id
    on conflict (id) do update set
      label = excluded.label, asset_id = excluded.asset_id, caption = excluded.caption,
      position = excluded.position, visibility = excluded.visibility, visible_to = excluded.visible_to;
  end loop;

  -- La restauración queda como un punto más (con su foto): se puede deshacer
  perform set_config('request.headers', coalesce(v_headers, ''), true);
  update public.change_batches set snapshot = public.page_snapshot(v_batch.page_id)
  where id = v_restore;
  update public.change_batches set reverted_by_batch_id = v_restore where id = p_batch_id;
  return v_restore;
end;
$$;

-- ---------------------------------------------------------------------------
-- Árbol de páginas: dice qué páginas son entradas de una colección (el árbol de la izquierda
-- no las lista una por una) y qué carpetas son colecciones
-- ---------------------------------------------------------------------------
drop function public.get_world_tree(uuid, uuid);
create function public.get_world_tree(p_world_id uuid, p_as_participation uuid default null)
returns table (
  id uuid,
  visible_parent_id uuid,
  kind public.page_kind,
  title text,
  icon text,
  page_position text,
  known_by_active boolean,
  -- Solo para el GM (null para jugadores y en "ver como")
  visibility public.visibility_level,
  visible_to uuid[],
  collection_id uuid,       -- es una entrada de esta colección
  own_collection_id uuid    -- es la carpeta de esta colección
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.apply_view_as(p_world_id, p_as_participation);
  return query
  with recursive
  visible as (
    select p.*
    from public.pages p
    where p.world_id = p_world_id
      and p.deleted_at is null
      and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  ),
  -- Para cada página visible, subir por sus ancestros hasta encontrar uno visible
  climb as (
    select v.id as page_id, v.parent_id as ancestor_id, 1 as depth
    from visible v
    union all
    select c.page_id, p.parent_id, c.depth + 1
    from climb c
    join public.pages p on p.id = c.ancestor_id
    where c.ancestor_id is not null
      and not exists (select 1 from visible v2 where v2.id = c.ancestor_id)
      and c.depth < 64
  ),
  nearest as (
    select distinct on (c.page_id) c.page_id, c.ancestor_id
    from climb c
    where c.ancestor_id is null or exists (select 1 from visible v where v.id = c.ancestor_id)
    order by c.page_id, c.depth
  )
  select
    v.id,
    n.ancestor_id,
    v.kind,
    v.title,
    v.icon,
    v.position::text,
    public.known_by_active(v.world_id, v.campaign_id, v.playthrough_id,
                           v.eff_visibility, v.eff_visible_to, v.owner_user_id),
    case when public.acts_as_gm(p_world_id) then v.visibility end,
    case when public.acts_as_gm(p_world_id) then v.visible_to end,
    v.collection_id,
    c.id
  from visible v
  left join nearest n on n.page_id = v.id
  left join public.collections c on c.root_page_id = v.id
  order by v.position, v.title;
end;
$$;

revoke execute on function public.get_world_tree(uuid, uuid) from public, anon;
grant execute on function public.get_world_tree(uuid, uuid) to authenticated;

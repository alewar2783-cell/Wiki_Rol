-- F2.6: Infobox (PG-02..05, DB-04, DATA_MODEL §3.4): propiedades sueltas de cada página y
-- pestañas de imagen ("Joven / Adulto"). Cada fila tiene su visibilidad, heredada como en los
-- bloques (PERMISSIONS §3.5): definición ← página, valor ← definición, pestaña ← página.
-- Las propiedades de colección (columnas compartidas) llegan en F4.

create type public.property_type as enum ('text', 'number', 'select', 'checkbox', 'image');

-- Las imágenes de la Infobox tienen que ser del mismo mundo
alter table public.assets add constraint assets_id_world_key unique (id, world_id);

create table public.property_definitions (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  page_id uuid not null, -- propiedad suelta de una página (las de colección, en F4)
  key text not null check (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  label text not null check (length(btrim(label)) between 1 and 80),
  type public.property_type not null,
  config jsonb not null default '{}' check (jsonb_typeof(config) = 'object'),
  section text check (section is null or length(section) <= 80),
  position text not null default 'a0' collate "C",
  visibility public.visibility_level not null default 'all' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, page_id),
  unique (page_id, key),
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete cascade
);

create table public.page_property_values (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  page_id uuid not null,
  property_id uuid not null,
  value jsonb not null default '{}' check (jsonb_typeof(value) = 'object'),
  visibility public.visibility_level not null default 'all' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  updated_at timestamptz not null default now(),
  unique (page_id, property_id),
  foreign key (property_id, page_id) references public.property_definitions (id, page_id) on delete cascade,
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete cascade
);

create table public.infobox_images (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  page_id uuid not null,
  label text not null check (length(btrim(label)) between 1 and 40),
  asset_id uuid,
  caption text check (caption is null or length(caption) <= 200),
  position text not null default 'a0' collate "C",
  visibility public.visibility_level not null default 'all' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete cascade,
  foreign key (asset_id, world_id) references public.assets (id, world_id) on delete set null (asset_id)
);

create index property_definitions_page_idx on public.property_definitions (page_id, position);
create index property_definitions_visible_to_idx on public.property_definitions using gin (visible_to);
create index page_property_values_visible_to_idx on public.page_property_values using gin (visible_to);
create index infobox_images_page_idx on public.infobox_images (page_id, position);
create index infobox_images_visible_to_idx on public.infobox_images using gin (visible_to);

create trigger property_definitions_set_updated_at before update on public.property_definitions
  for each row execute function public.set_updated_at();
create trigger page_property_values_set_updated_at before update on public.page_property_values
  for each row execute function public.set_updated_at();
create trigger infobox_images_set_updated_at before update on public.infobox_images
  for each row execute function public.set_updated_at();
create trigger property_definitions_audit after insert or update or delete on public.property_definitions
  for each row execute function public.audit_row();
create trigger page_property_values_audit after insert or update or delete on public.page_property_values
  for each row execute function public.audit_row();
create trigger infobox_images_audit after insert or update or delete on public.infobox_images
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Visibilidad efectiva: combine(padre, propia), como en los bloques.
-- TG_ARGV[0]: 'page' (el padre es la página) o 'property' (el padre es la definición).
-- ---------------------------------------------------------------------------
create function public.infobox_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent record;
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
    select d.eff_visibility as vis, d.eff_visible_to as vis_to, d.eff_owner_user_id as owner
    into v_parent from public.property_definitions d where d.id = new.property_id;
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

create trigger property_definitions_compute_visibility
  before insert or update of visibility, visible_to on public.property_definitions
  for each row execute function public.infobox_compute_visibility('page');
create trigger page_property_values_compute_visibility
  before insert or update of visibility, visible_to, property_id on public.page_property_values
  for each row execute function public.infobox_compute_visibility('property');
create trigger infobox_images_compute_visibility
  before insert or update of visibility, visible_to on public.infobox_images
  for each row execute function public.infobox_compute_visibility('page');

-- Cascadas: página → definiciones y pestañas; definición → valores
create function public.pages_cascade_visibility_to_infobox()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.property_definitions set visibility = visibility where page_id = new.id;
  update public.infobox_images set visibility = visibility where page_id = new.id;
  return null;
end;
$$;

create trigger pages_after_update_cascade_to_infobox
  after update on public.pages
  for each row
  when (old.eff_visibility is distinct from new.eff_visibility
        or old.eff_visible_to is distinct from new.eff_visible_to
        or old.owner_user_id is distinct from new.owner_user_id)
  execute function public.pages_cascade_visibility_to_infobox();

create function public.property_definitions_cascade_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.page_property_values set visibility = visibility where property_id = new.id;
  return null;
end;
$$;

create trigger property_definitions_after_update_cascade
  after update on public.property_definitions
  for each row
  when (old.eff_visibility is distinct from new.eff_visibility
        or old.eff_visible_to is distinct from new.eff_visible_to
        or old.eff_owner_user_id is distinct from new.eff_owner_user_id)
  execute function public.property_definitions_cascade_visibility();

-- Alguien entra o sale de una partida: re-expandir lo revelado a su partida, campaña o personaje
create function public.refresh_infobox_audience_expansion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.participations := coalesce(new, old);
  v_campaign uuid;
  v_keys uuid[];
begin
  select campaign_id into v_campaign from public.playthroughs where id = v_row.playthrough_id;
  v_keys := array[v_row.id, v_row.playthrough_id, v_row.character_id, v_campaign];
  update public.property_definitions set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  update public.page_property_values set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  update public.infobox_images set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  return null;
end;
$$;

create trigger participations_after_change_refresh_infobox
  after insert or delete on public.participations
  for each row execute function public.refresh_infobox_audience_expansion();

-- ---------------------------------------------------------------------------
-- RLS y permisos por columna (las columnas de visibilidad no las lee la app)
-- ---------------------------------------------------------------------------
alter table public.property_definitions enable row level security;
alter table public.page_property_values enable row level security;
alter table public.infobox_images enable row level security;

create policy property_definitions_select on public.property_definitions for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or (public.can_see(world_id, eff_visibility, eff_visible_to, eff_owner_user_id)
        and public.page_is_live(page_id))
  );
create policy page_property_values_select on public.page_property_values for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or (public.can_see(world_id, eff_visibility, eff_visible_to, eff_owner_user_id)
        and public.page_is_live(page_id))
  );
create policy infobox_images_select on public.infobox_images for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or (public.can_see(world_id, eff_visibility, eff_visible_to, eff_owner_user_id)
        and public.page_is_live(page_id))
  );

-- Solo el GM escribe en las páginas del mundo (R-04)
create policy property_definitions_write_gm on public.property_definitions for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy page_property_values_write_gm on public.page_property_values for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy infobox_images_write_gm on public.infobox_images for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.property_definitions, public.page_property_values, public.infobox_images
  from anon, authenticated;

grant select (id, world_id, page_id, key, label, type, config, section, position, created_at, updated_at)
  on public.property_definitions to authenticated;
grant insert (id, world_id, page_id, key, label, type, config, section, position, visibility, visible_to)
  on public.property_definitions to authenticated;
grant update (key, label, type, config, section, position, visibility, visible_to)
  on public.property_definitions to authenticated;
grant delete on public.property_definitions to authenticated;

grant select (id, world_id, page_id, property_id, value, updated_at)
  on public.page_property_values to authenticated;
grant insert (id, world_id, page_id, property_id, value, visibility, visible_to)
  on public.page_property_values to authenticated;
grant update (value, visibility, visible_to) on public.page_property_values to authenticated;
grant delete on public.page_property_values to authenticated;

grant select (id, world_id, page_id, label, asset_id, caption, position, created_at, updated_at)
  on public.infobox_images to authenticated;
grant insert (id, world_id, page_id, label, asset_id, caption, position, visibility, visible_to)
  on public.infobox_images to authenticated;
grant update (label, asset_id, caption, position, visibility, visible_to)
  on public.infobox_images to authenticated;
grant delete on public.infobox_images to authenticated;

-- ---------------------------------------------------------------------------
-- Lectura de la Infobox de una página (lo que el usuario puede ver)
-- ---------------------------------------------------------------------------
create function public.get_page_infobox(p_page_id uuid)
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
  select p.world_id, p.campaign_id, p.playthrough_id, p.eff_visibility, p.eff_visible_to,
         p.owner_user_id, p.deleted_at
  into v_page from public.pages p where p.id = p_page_id;
  if v_page.world_id is null then
    return null;
  end if;
  v_is_gm := v_page.world_id = any (public.my_gm_world_ids());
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
           -- un valor oculto no viaja aunque su fila se vea
           'value', case when v.id is not null and (v_is_gm or public.can_see(
                           v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id))
                         then v.value end,
           'known_by_active', public.known_by_active(d.world_id, v_page.campaign_id, v_page.playthrough_id,
                                                     d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id),
           'visibility', case when v_is_gm then d.visibility end,
           'visible_to', case when v_is_gm then to_jsonb(d.visible_to) end
         ) order by d.position, d.id), '[]')
  into v_properties
  from public.property_definitions d
  left join public.page_property_values v on v.property_id = d.id
  where d.page_id = p_page_id
    and (v_is_gm or public.can_see(d.world_id, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id));

  return jsonb_build_object('images', v_images, 'properties', v_properties);
end;
$$;

-- Las imágenes también se pueden leer si las usa una pestaña o una propiedad visible
create or replace function public.can_read_asset(p_asset_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assets a
    where a.id = p_asset_id and a.world_id = any (public.my_gm_world_ids())
  )
  or exists (
    select 1
    from public.blocks b
    join public.pages p on p.id = b.page_id
    where b.type = 'image'
      and b.content ->> 'asset_id' = p_asset_id::text
      and b.deleted_at is null
      and p.deleted_at is null
      and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
  )
  or exists (
    select 1
    from public.infobox_images i
    join public.pages p on p.id = i.page_id
    where i.asset_id = p_asset_id
      and p.deleted_at is null
      and public.can_see(i.world_id, i.eff_visibility, i.eff_visible_to, i.eff_owner_user_id)
  )
  or exists (
    select 1
    from public.page_property_values v
    join public.property_definitions d on d.id = v.property_id
    join public.pages p on p.id = v.page_id
    where d.type = 'image'
      and v.value ->> 'asset_id' = p_asset_id::text
      and p.deleted_at is null
      and public.can_see(v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
  );
$$;

revoke execute on function public.get_page_infobox(uuid) from public, anon;
grant execute on function public.get_page_infobox(uuid) to authenticated;

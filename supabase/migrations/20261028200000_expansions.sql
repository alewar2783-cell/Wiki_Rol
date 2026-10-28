-- F4.5: expansiones (DLC) — EXP-01..04, EXP-06..08, PERMISSIONS §3.9, DATA_MODEL §3.2b.
--
-- Una expansión es del mundo. Se HABILITA en una campaña (una por una) y luego se ACTIVA en
-- cada partida de esa campaña (una por una, X-04, X-06). Su contenido (páginas, columnas de
-- colección y plantillas con expansion_id) solo existe para las participaciones de las partidas
-- donde está activa: la base recorta su visibilidad efectiva a esas participaciones. Dentro de
-- ellas, cada cosa sigue su propia visibilidad (nace oculta, X-02). Activar o desactivar
-- recalcula todo solo; desactivar no borra nada (X-03).

create table public.expansions (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  description text check (description is null or length(description) <= 1000),
  icon text check (icon is null or char_length(icon) <= 16),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id)
);

create table public.campaign_expansions (
  campaign_id uuid not null,
  expansion_id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  enabled_at timestamptz not null default now(),
  primary key (campaign_id, expansion_id),
  foreign key (campaign_id, world_id) references public.campaigns (id, world_id) on delete cascade,
  foreign key (expansion_id, world_id) references public.expansions (id, world_id) on delete cascade
);

create table public.playthrough_expansions (
  playthrough_id uuid not null,
  expansion_id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  active boolean not null default true,
  activated_at timestamptz not null default now(),
  deactivated_at timestamptz,
  primary key (playthrough_id, expansion_id),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  foreign key (expansion_id, world_id) references public.expansions (id, world_id) on delete cascade
);
create index playthrough_expansions_expansion_idx on public.playthrough_expansions (expansion_id)
  where active;

create trigger expansions_set_updated_at before update on public.expansions
  for each row execute function public.set_updated_at();
create trigger expansions_audit after insert or update or delete on public.expansions
  for each row execute function public.audit_row();
create trigger campaign_expansions_audit after insert or update or delete on public.campaign_expansions
  for each row execute function public.audit_row('campaign_id', 'expansion_id');
create trigger playthrough_expansions_audit after insert or update or delete on public.playthrough_expansions
  for each row execute function public.audit_row('playthrough_id', 'expansion_id');

-- Solo se activa en partidas de campañas donde está habilitada (EXP-07)
create function public.playthrough_expansions_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
       select 1 from public.campaign_expansions ce
       join public.playthroughs pt on pt.campaign_id = ce.campaign_id
       where pt.id = new.playthrough_id and ce.expansion_id = new.expansion_id) then
    raise exception 'Primero habilita la expansión en la campaña de esta partida' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and old.active and not new.active then
    new.deactivated_at := now();
  elsif new.active and (tg_op = 'INSERT' or not old.active) then
    new.activated_at := now();
    new.deactivated_at := null;
  end if;
  return new;
end;
$$;

create trigger playthrough_expansions_before_write_check
  before insert or update on public.playthrough_expansions
  for each row execute function public.playthrough_expansions_check();

-- Deshabilitarla en una campaña la quita de sus partidas
create function public.campaign_expansions_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.playthrough_expansions pe
  using public.playthroughs pt
  where pt.id = pe.playthrough_id and pt.campaign_id = old.campaign_id
    and pe.expansion_id = old.expansion_id;
  return null;
end;
$$;

create trigger campaign_expansions_after_delete_cascade
  after delete on public.campaign_expansions
  for each row execute function public.campaign_expansions_after_delete();

-- ---------------------------------------------------------------------------
-- RLS: solo el GM las gestiona. Un jugador ve una expansión (su nombre, para la insignia)
-- solo si está activa en alguna de sus partidas: el nombre de una expansión futura es secreto.
-- ---------------------------------------------------------------------------
alter table public.expansions enable row level security;
alter table public.campaign_expansions enable row level security;
alter table public.playthrough_expansions enable row level security;

create function public.my_active_expansion_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct pe.expansion_id), '{}')
  from public.playthrough_expansions pe
  where pe.active and pe.playthrough_id = any (public.my_playthrough_ids());
$$;

create policy expansions_select on public.expansions for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or id = any ((select public.my_active_expansion_ids())::uuid[])
  );
create policy expansions_write_gm on public.expansions for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy campaign_expansions_gm on public.campaign_expansions for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy playthrough_expansions_gm on public.playthrough_expansions for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.expansions, public.campaign_expansions, public.playthrough_expansions
  from anon, authenticated;
grant select, delete on public.expansions to authenticated;
grant insert (id, world_id, name, description, icon), update (name, description, icon)
  on public.expansions to authenticated;
grant select, delete on public.campaign_expansions to authenticated;
grant insert (campaign_id, expansion_id, world_id) on public.campaign_expansions to authenticated;
grant select, delete on public.playthrough_expansions to authenticated;
grant insert (playthrough_id, expansion_id, world_id, active), update (active)
  on public.playthrough_expansions to authenticated;

-- ---------------------------------------------------------------------------
-- Contenido de una expansión: páginas, columnas de colección y plantillas (EXP-02)
-- ---------------------------------------------------------------------------
alter table public.pages add column expansion_id uuid;
alter table public.pages add constraint pages_expansion_fkey
  foreign key (expansion_id, world_id) references public.expansions (id, world_id)
  on delete set null (expansion_id);
create index pages_expansion_idx on public.pages (expansion_id) where expansion_id is not null;
grant select (expansion_id), insert (expansion_id), update (expansion_id) on public.pages to authenticated;

alter table public.property_definitions add column expansion_id uuid;
alter table public.property_definitions add constraint property_definitions_expansion_fkey
  foreign key (expansion_id, world_id) references public.expansions (id, world_id)
  on delete set null (expansion_id);
grant select (expansion_id), insert (expansion_id), update (expansion_id)
  on public.property_definitions to authenticated;

alter table public.templates add column expansion_id uuid;
alter table public.templates add constraint templates_expansion_fkey
  foreign key (expansion_id, world_id) references public.expansions (id, world_id)
  on delete set null (expansion_id);
grant update (expansion_id) on public.templates to authenticated;

-- Las participaciones de las partidas donde la expansión está activa
create function public.expansion_parts(p_expansion_id uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.id), '{}')
  from public.playthrough_expansions pe
  join public.participations p on p.playthrough_id = pe.playthrough_id
  where pe.expansion_id = p_expansion_id and pe.active;
$$;

-- Recorta una visibilidad efectiva a las partidas con la expansión activa (PERMISSIONS §3.9):
-- "todos" pasa a "esas participaciones"; "revelado a algunos", a los que además estén en ellas.
create function public.limit_to_expansion(
  p_expansion_id uuid,
  inout eff_visibility public.visibility_level,
  inout eff_visible_to uuid[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_parts uuid[];
begin
  if p_expansion_id is null or eff_visibility not in ('all', 'custom') then
    return;
  end if;
  v_parts := public.expansion_parts(p_expansion_id);
  if eff_visibility = 'all' then
    eff_visibility := 'custom';
    eff_visible_to := v_parts;
  else
    eff_visible_to := coalesce(
      array(select unnest(eff_visible_to) intersect select unnest(v_parts)), '{}');
  end if;
end;
$$;

-- (ahora "security definer": consulta las partidas con la expansión activa, que quien edita
-- no puede leer directamente; solo calcula a partir de la fila que se guarda)
create or replace function public.pages_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limited record;
begin
  new.visible_to := coalesce(array(select distinct unnest(new.visible_to)), '{}');

  if new.visibility = 'custom' then
    if not public.audiences_belong_to_world(new.world_id, new.visible_to) then
      raise exception 'Las audiencias deben ser campañas, partidas o personajes de este mundo'
        using errcode = '23514';
    end if;
    new.eff_visibility := 'custom';
    -- Puede quedar vacía (nadie salvo el GM) y llenarse cuando alguien se una a esa partida
    new.eff_visible_to := public.expand_audiences(new.world_id, new.visible_to);
  else
    new.visible_to := '{}';
    new.eff_visibility := new.visibility;
    new.eff_visible_to := '{}';
  end if;

  -- F4.5: el contenido de una expansión solo existe donde está activa
  if new.expansion_id is not null then
    select * into v_limited
    from public.limit_to_expansion(new.expansion_id, new.eff_visibility, new.eff_visible_to);
    new.eff_visibility := v_limited.eff_visibility;
    new.eff_visible_to := v_limited.eff_visible_to;
  end if;
  return new;
end;
$$;

drop trigger pages_before_write_compute_visibility on public.pages;
create trigger pages_before_write_compute_visibility
  before insert or update of visibility, visible_to, expansion_id on public.pages
  for each row execute function public.pages_compute_visibility();

-- Columnas de colección (y propiedades sueltas) de una expansión, igual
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
  v_limited record;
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

  -- F4.5: una propiedad o columna de una expansión solo existe donde está activa
  if TG_TABLE_NAME = 'property_definitions' and (to_jsonb(new) ->> 'expansion_id') is not null then
    select * into v_limited
    from public.limit_to_expansion((to_jsonb(new) ->> 'expansion_id')::uuid,
                                   new.eff_visibility, new.eff_visible_to);
    new.eff_visibility := v_limited.eff_visibility;
    new.eff_visible_to := v_limited.eff_visible_to;
  end if;
  return new;
end;
$$;

drop trigger property_definitions_compute_visibility on public.property_definitions;
create trigger property_definitions_compute_visibility
  before insert or update of visibility, visible_to, expansion_id on public.property_definitions
  for each row execute function public.infobox_compute_visibility('page');

-- Recalcular todo lo de una expansión (las cascadas de siempre bajan a bloques y celdas)
create function public.refresh_expansion(p_expansion_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.pages set visibility = visibility where expansion_id = p_expansion_id;
  update public.property_definitions set visibility = visibility where expansion_id = p_expansion_id;
$$;

create function public.playthrough_expansions_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.refresh_expansion(coalesce(new.expansion_id, old.expansion_id));
  return null;
end;
$$;

create trigger playthrough_expansions_after_change_refresh
  after insert or update of active or delete on public.playthrough_expansions
  for each row execute function public.playthrough_expansions_after_change();

-- Alguien entra o sale de una partida con expansiones activas: también lo suyo
create function public.participations_refresh_expansions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expansion uuid;
begin
  for v_expansion in
    select pe.expansion_id from public.playthrough_expansions pe
    where pe.playthrough_id = coalesce(new.playthrough_id, old.playthrough_id) and pe.active
  loop
    perform public.refresh_expansion(v_expansion);
  end loop;
  return null;
end;
$$;

create trigger participations_after_change_refresh_expansions
  after insert or delete on public.participations
  for each row execute function public.participations_refresh_expansions();

-- "Revelar las páginas de la expansión" (X-02): las que están ocultas pasan a "todos" (que
-- dentro de una expansión son los de las partidas donde está activa). Lo oculto DENTRO de cada
-- página (bloques, propiedades) sigue oculto.
create function public.reveal_expansion_pages(p_expansion_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not exists (select 1 from public.expansions
                 where id = p_expansion_id and world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede revelar una expansión de su mundo' using errcode = '42501';
  end if;
  update public.pages set visibility = 'all', visible_to = '{}'
  where expansion_id = p_expansion_id and visibility = 'gm' and deleted_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Insignias de una página (EXP-08 y, en F4.6, su ámbito): de qué expansión es. Solo llega si
-- quien pregunta ve la página (y entonces la expansión está activa en alguna de sus partidas).
create function public.get_page_badges(p_page_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page public.pages;
begin
  select * into v_page from public.pages where id = p_page_id;
  if v_page.id is null then
    return null;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  if not public.acts_as_gm(v_page.world_id) and (
       v_page.deleted_at is not null
       or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                             v_page.owner_user_id)) then
    return null;
  end if;
  return jsonb_build_object(
    'expansion', (select jsonb_strip_nulls(jsonb_build_object('id', x.id, 'name', x.name, 'icon', x.icon))
                  from public.expansions x where x.id = v_page.expansion_id));
end;
$$;

-- Las plantillas recuerdan la expansión de la página y la pasan a las páginas nuevas
create or replace function public.save_page_as_template(p_page_id uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.assert_page_gm(p_page_id);
  v_page record;
  v_blocks jsonb;
  v_infobox jsonb;
  v_id uuid;
begin
  if length(btrim(coalesce(p_name, ''))) not between 1 and 80 then
    raise exception 'La plantilla necesita un nombre' using errcode = '22023';
  end if;
  select p.icon, p.collection_id, p.expansion_id into v_page from public.pages p where p.id = p_page_id;

  -- Bloques por niveles (los padres antes que sus hijos), sin los de la papelera
  with recursive tree as (
    select b.*, 0 as depth from public.blocks b
    where b.page_id = p_page_id and b.parent_block_id is null and b.deleted_at is null
    union all
    select b.*, t.depth + 1 from public.blocks b join tree t on b.parent_block_id = t.id
    where b.deleted_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', t.id, 'parent_block_id', t.parent_block_id, 'type', t.type, 'content', t.content,
           'props', t.props, 'position', t.position, 'visibility', t.visibility,
           'visible_to', to_jsonb(t.visible_to)) order by t.depth, t.position, t.id), '[]')
  into v_blocks from tree t;

  v_infobox := jsonb_build_object(
    'properties', coalesce((
      select jsonb_agg(jsonb_build_object(
               'key', d.key, 'label', d.label, 'type', d.type, 'config', d.config,
               'section', d.section, 'position', d.position, 'visibility', d.visibility,
               'visible_to', to_jsonb(d.visible_to), 'value', v.value,
               'value_visibility', v.visibility, 'value_visible_to', to_jsonb(v.visible_to))
             order by d.position, d.id)
      from public.property_definitions d
      left join public.page_property_values v on v.property_id = d.id and v.page_id = p_page_id
      where d.page_id = p_page_id), '[]'),
    -- pestañas de imagen vacías: la plantilla guarda el nombre, no la imagen (TPL-02)
    'images', coalesce((
      select jsonb_agg(jsonb_build_object(
               'label', i.label, 'caption', i.caption, 'position', i.position,
               'visibility', i.visibility, 'visible_to', to_jsonb(i.visible_to))
             order by i.position, i.id)
      from public.infobox_images i where i.page_id = p_page_id), '[]'),
    -- valores de las columnas de su colección, por la clave de la columna
    'cells', coalesce((
      select jsonb_object_agg(d.key, v.value)
      from public.page_property_values v
      join public.property_definitions d on d.id = v.property_id
      where v.page_id = p_page_id and d.collection_id is not null
        and d.collection_id = v_page.collection_id), '{}'));

  insert into public.templates (world_id, name, icon, collection_id, expansion_id, blocks, infobox)
  values (v_world, btrim(p_name), v_page.icon, v_page.collection_id, v_page.expansion_id, v_blocks,
          v_infobox)
  on conflict (world_id, name) do update set
    icon = excluded.icon, collection_id = excluded.collection_id, expansion_id = excluded.expansion_id,
    blocks = excluded.blocks, infobox = excluded.infobox
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.create_page_from_template(
  p_template_id uuid,
  p_title text,
  p_parent_id uuid default null,
  p_collection_id uuid default null,
  p_position text default 'a0'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.templates;
  v_world uuid;
  v_page uuid := gen_random_uuid();
  v_parent uuid := p_parent_id;
  v_collection uuid := p_collection_id;
  v_map jsonb := '{}';
  v_item jsonb;
  v_new uuid;
begin
  select * into v_t from public.templates where id = p_template_id;
  if v_t.id is null or not (v_t.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede usar plantillas de su mundo' using errcode = '42501';
  end if;
  v_world := v_t.world_id;
  if length(btrim(coalesce(p_title, ''))) not between 1 and 200 then
    raise exception 'La página necesita un título' using errcode = '22023';
  end if;
  if v_collection is not null then
    select c.root_page_id into v_parent from public.collections c
    where c.id = v_collection and c.world_id = v_world;
    if v_parent is null then
      raise exception 'Esa colección no es de este mundo' using errcode = '22023';
    end if;
  elsif v_parent is not null then
    if not exists (select 1 from public.pages where id = v_parent and world_id = v_world) then
      raise exception 'Esa carpeta no es de este mundo' using errcode = '22023';
    end if;
    select c.id into v_collection from public.collections c where c.root_page_id = v_parent;
  end if;

  -- La página nace oculta (R-06)
  -- (si la plantilla es de una expansión, la página también: EXP-02)
  insert into public.pages (id, world_id, parent_id, collection_id, title, icon, position, template_id,
                            expansion_id)
  values (v_page, v_world, v_parent, v_collection, btrim(p_title), v_t.icon,
          coalesce(nullif(p_position, ''), 'a0'), v_t.id, v_t.expansion_id);

  -- Bloques con ids nuevos (los padres van antes, así el hijo ya sabe el id nuevo de su padre)
  for v_item in select * from jsonb_array_elements(v_t.blocks) loop
    v_new := gen_random_uuid();
    v_map := v_map || jsonb_build_object(v_item ->> 'id', v_new);
    insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, props, position,
                               visibility, visible_to)
    values (v_new, v_world, v_page, (v_map ->> (v_item ->> 'parent_block_id'))::uuid,
            v_item ->> 'type', coalesce(v_item -> 'content', '{}'), coalesce(v_item -> 'props', '{}'),
            coalesce(v_item ->> 'position', 'a0'),
            coalesce((v_item ->> 'visibility')::public.visibility_level, 'all'),
            public.template_audiences(v_world, v_item -> 'visible_to'));
  end loop;

  -- Propiedades sueltas con su valor por defecto
  for v_item in select * from jsonb_array_elements(coalesce(v_t.infobox -> 'properties', '[]')) loop
    v_new := gen_random_uuid();
    insert into public.property_definitions (id, world_id, page_id, key, label, type, config, section,
                                             position, visibility, visible_to)
    values (v_new, v_world, v_page, v_item ->> 'key', v_item ->> 'label',
            (v_item ->> 'type')::public.property_type, coalesce(v_item -> 'config', '{}'),
            v_item ->> 'section', coalesce(v_item ->> 'position', 'a0'),
            coalesce((v_item ->> 'visibility')::public.visibility_level, 'all'),
            public.template_audiences(v_world, v_item -> 'visible_to'));
    if jsonb_typeof(v_item -> 'value') = 'object' then
      insert into public.page_property_values (world_id, page_id, property_id, value, visibility, visible_to)
      values (v_world, v_page, v_new, v_item -> 'value',
              coalesce((v_item ->> 'value_visibility')::public.visibility_level, 'all'),
              public.template_audiences(v_world, v_item -> 'value_visible_to'));
    end if;
  end loop;

  insert into public.infobox_images (world_id, page_id, label, caption, position, visibility, visible_to)
  select v_world, v_page, x ->> 'label', x ->> 'caption', coalesce(x ->> 'position', 'a0'),
         coalesce((x ->> 'visibility')::public.visibility_level, 'all'),
         public.template_audiences(v_world, x -> 'visible_to')
  from jsonb_array_elements(coalesce(v_t.infobox -> 'images', '[]')) as x;

  -- Valores de columnas: los de las columnas de su colección con la misma clave
  if v_collection is not null then
    insert into public.page_property_values (world_id, page_id, property_id, value)
    select v_world, v_page, d.id, c.value
    from jsonb_each(coalesce(v_t.infobox -> 'cells', '{}')) as c(k, value)
    join public.property_definitions d on d.collection_id = v_collection and d.key = c.k
    where jsonb_typeof(c.value) = 'object';
  end if;
  return v_page;
end;
$$;

-- get_collection_entries (F4.3) con la insignia de expansión de cada entrada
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
           -- insignia de expansión (EXP-08): si la entrada se ve, su expansión está activa para quien lee
           'expansion', (select x.name from public.expansions x where x.id = e.expansion_id),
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

revoke execute on function public.playthrough_expansions_check(),
  public.campaign_expansions_after_delete(), public.expansion_parts(uuid),
  public.limit_to_expansion(uuid, public.visibility_level, uuid[]), public.refresh_expansion(uuid),
  public.playthrough_expansions_after_change(), public.participations_refresh_expansions()
  from public, anon, authenticated;
-- my_active_expansion_ids la usa una regla RLS: se ejecuta con los permisos de quien lee
revoke execute on function public.reveal_expansion_pages(uuid), public.get_page_badges(uuid, uuid)
  from public, anon;
grant execute on function public.reveal_expansion_pages(uuid), public.get_page_badges(uuid, uuid)
  to authenticated;

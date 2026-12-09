-- F10b: conexiones manuales entre páginas (las dibuja el GM en el grafo).
--
-- Son filas de `links` con kind = 'manual': sin bloque ni valor de propiedad que las origine. Llevan etiqueta,
-- color, dirección y su propia visibilidad (nacen 'gm': el GM decide cuándo revelarlas). `links` sigue sin
-- políticas ni permisos directos: se escribe solo con las tres funciones de abajo, que exigen ser GM del mundo,
-- y se lee solo a través de get_graph (migración siguiente).

-- ---------------------------------------------------------------------------
-- Columnas y restricciones
-- ---------------------------------------------------------------------------
alter table public.links drop constraint links_kind_check;
alter table public.links add constraint links_kind_check check (kind in ('mention', 'relation', 'manual'));

alter table public.links
  add column label text check (label is null or length(label) <= 60),
  add column color text check (color is null or color in ('gold', 'red', 'green', 'blue', 'purple', 'white', 'black', 'gray')),
  add column directed boolean,
  add column created_by uuid,
  add column visibility public.visibility_level not null default 'gm' check (visibility <> 'private'),
  add column visible_to uuid[] not null default '{}',
  add column eff_visibility public.visibility_level not null default 'gm',
  add column eff_visible_to uuid[] not null default '{}',
  add column eff_owner_user_id uuid;

alter table public.links drop constraint links_source_check;
alter table public.links add constraint links_source_check check (
  (kind = 'mention' and source_block_id is not null and source_property_value_id is null)
  or (kind = 'relation' and source_property_value_id is not null and source_block_id is null)
  or (kind = 'manual' and source_block_id is null and source_property_value_id is null
      and label is not null and color is not null and directed is not null));

comment on column public.links.label is 'Solo kind = manual: etiqueta de la conexión (puede ir vacía, hasta 60 caracteres).';

-- ---------------------------------------------------------------------------
-- Validación y tope: origen ≠ destino, páginas del mundo, page o folder, ni item ni ability ni diario
-- ---------------------------------------------------------------------------
create function public.links_manual_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bad integer;
begin
  if new.source_page_id = new.target_page_id then
    raise exception 'Una conexión no puede unir una página consigo misma' using errcode = '22023';
  end if;
  select count(*) into v_bad
  from public.pages p
  where p.id in (new.source_page_id, new.target_page_id)
    and p.world_id = new.world_id
    and p.kind in ('page', 'folder')
    and p.deleted_at is null
    and p.journal_participation_id is null;
  if v_bad <> 2 then
    raise exception 'Las dos páginas deben ser páginas o carpetas de este mundo, fuera de la papelera y sin diario'
      using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    -- el candado evita que dos altas simultáneas pasen el tope a la vez
    perform pg_advisory_xact_lock(hashtextextended('links_manual:' || new.world_id::text, 0));
    if (select count(*) from public.links l where l.world_id = new.world_id and l.kind = 'manual') >= 1000 then
      raise exception 'Un mundo admite hasta 1000 conexiones manuales' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

create trigger links_manual_before_write_check
  before insert or update of source_page_id, target_page_id, world_id on public.links
  for each row when (new.kind = 'manual')
  execute function public.links_manual_check();

-- ---------------------------------------------------------------------------
-- Visibilidad efectiva: el padre es «todos» (la conexión no cuelga de nada); get_graph exige además que se vean
-- los dos extremos
-- ---------------------------------------------------------------------------
create function public.links_manual_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_child_to uuid[] := '{}';
  v_result record;
begin
  new.visible_to := coalesce(array(select distinct unnest(new.visible_to)), '{}');
  if new.visibility = 'custom' then
    if not public.audiences_belong_to_world(new.world_id, new.visible_to) then
      raise exception 'Las audiencias deben ser campañas, partidas o personajes de este mundo'
        using errcode = '22023';
    end if;
    v_child_to := public.expand_audiences(new.world_id, new.visible_to);
  else
    new.visible_to := '{}';
  end if;

  select * into v_result
  from public.combine_visibility('all', '{}', null, new.visibility, v_child_to);
  new.eff_visibility := v_result.visibility;
  new.eff_visible_to := v_result.visible_to;
  new.eff_owner_user_id := v_result.owner_user_id;
  return new;
end;
$$;

create trigger links_manual_before_write_compute_visibility
  before insert or update of visibility, visible_to on public.links
  for each row when (new.kind = 'manual')
  execute function public.links_manual_compute_visibility();

-- Alguien entra o sale de una partida: re-expandir lo revelado a su partida, campaña o personaje
create function public.refresh_links_audience_expansion()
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
  update public.links set visible_to = visible_to
    where world_id = v_row.world_id and kind = 'manual' and visibility = 'custom' and visible_to && v_keys;
  return null;
end;
$$;

create trigger participations_after_change_refresh_links
  after insert or delete on public.participations
  for each row execute function public.refresh_links_audience_expansion();

-- Auditoría solo de las conexiones manuales (las menciones y relaciones las rehacen otros triggers)
create trigger links_manual_audit_write after insert or update on public.links
  for each row when (new.kind = 'manual') execute function public.audit_row();
create trigger links_manual_audit_delete after delete on public.links
  for each row when (old.kind = 'manual') execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Escritura: solo el GM del mundo
-- ---------------------------------------------------------------------------
create function public.create_manual_link(
  p_world_id uuid,
  p_source uuid,
  p_target uuid,
  p_label text,
  p_color text,
  p_directed boolean,
  p_visibility public.visibility_level default 'gm',
  p_visible_to uuid[] default '{}'
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text := btrim(coalesce(p_label, ''));
  v_id bigint;
begin
  if p_world_id is null or not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM del mundo puede crear conexiones' using errcode = '42501';
  end if;
  if length(v_label) > 60 then
    raise exception 'La etiqueta admite hasta 60 caracteres' using errcode = '22023';
  end if;
  if p_color is null or p_color not in ('gold', 'red', 'green', 'blue', 'purple', 'white', 'black', 'gray') then
    raise exception 'Color de conexión inválido' using errcode = '22023';
  end if;
  if p_directed is null then
    raise exception 'Falta indicar si la conexión tiene dirección' using errcode = '22023';
  end if;
  if p_visibility is null or p_visibility = 'private' then
    raise exception 'La visibilidad de una conexión es gm, all o custom' using errcode = '22023';
  end if;

  insert into public.links (world_id, kind, source_page_id, target_page_id, label, color, directed,
                            created_by, visibility, visible_to)
  values (p_world_id, 'manual', p_source, p_target, v_label, p_color, p_directed,
          (select auth.uid()), p_visibility, coalesce(p_visible_to, '{}'))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.update_manual_link(
  p_link_id bigint,
  p_label text,
  p_color text,
  p_directed boolean,
  p_visibility public.visibility_level,
  p_visible_to uuid[],
  p_swap boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.links;
  v_label text := btrim(coalesce(p_label, ''));
begin
  select * into v_link from public.links where id = p_link_id and kind = 'manual';
  -- una conexión que no existe responde igual que una ajena: no se revela qué ids hay
  if v_link.id is null or not (v_link.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM del mundo puede editar conexiones' using errcode = '42501';
  end if;
  if length(v_label) > 60 then
    raise exception 'La etiqueta admite hasta 60 caracteres' using errcode = '22023';
  end if;
  if p_color is null or p_color not in ('gold', 'red', 'green', 'blue', 'purple', 'white', 'black', 'gray') then
    raise exception 'Color de conexión inválido' using errcode = '22023';
  end if;
  if p_directed is null then
    raise exception 'Falta indicar si la conexión tiene dirección' using errcode = '22023';
  end if;
  if p_visibility is null or p_visibility = 'private' then
    raise exception 'La visibilidad de una conexión es gm, all o custom' using errcode = '22023';
  end if;

  -- los extremos se tocan solo al invertir: así el trigger de validación no corre (y editar la etiqueta,
  -- el color o la visibilidad sigue andando aunque una de las páginas esté en la papelera)
  if coalesce(p_swap, false) then
    update public.links
    set label = v_label, color = p_color, directed = p_directed,
        visibility = p_visibility, visible_to = coalesce(p_visible_to, '{}'),
        source_page_id = v_link.target_page_id, target_page_id = v_link.source_page_id
    where id = p_link_id;
  else
    update public.links
    set label = v_label, color = p_color, directed = p_directed,
        visibility = p_visibility, visible_to = coalesce(p_visible_to, '{}')
    where id = p_link_id;
  end if;
end;
$$;

create function public.delete_manual_link(p_link_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select world_id into v_world from public.links where id = p_link_id and kind = 'manual';
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM del mundo puede borrar conexiones' using errcode = '42501';
  end if;
  delete from public.links where id = p_link_id;
end;
$$;

revoke execute on function public.links_manual_check(), public.links_manual_compute_visibility(),
  public.refresh_links_audience_expansion() from public, anon, authenticated;
revoke execute on function public.create_manual_link(uuid, uuid, uuid, text, text, boolean, public.visibility_level, uuid[]),
  public.update_manual_link(bigint, text, text, boolean, public.visibility_level, uuid[], boolean),
  public.delete_manual_link(bigint) from public, anon;
grant execute on function public.create_manual_link(uuid, uuid, uuid, text, text, boolean, public.visibility_level, uuid[]),
  public.update_manual_link(bigint, text, text, boolean, public.visibility_level, uuid[], boolean),
  public.delete_manual_link(bigint) to authenticated;

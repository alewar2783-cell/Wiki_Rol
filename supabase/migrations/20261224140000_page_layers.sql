-- NPC en tres capas y notas de jugadores compartibles (propuesta PROPUESTA-NPC-CAPAS, decisiones del
-- dueño 2026-12-21).
--
-- La página sigue siendo la «base del mundo». Sobre ella cuelgan:
--   · capas de CAMPAÑA (las ven las partidas de esa campaña, si el GM las revela),
--   · capas de PARTIDA (una sola mesa: nada se cruza entre partidas).
-- Cada capa se revela aparte: a todos o a participaciones sueltas (por jugador, nunca por grupo).
-- Las notas de jugador son de una participación y se comparten con participaciones de SU partida.
--
-- Seguridad: lectura por RLS y por funciones recortadas; escritura solo por funciones
-- (`security definer`) que validan quién llama. Un jugador sin permiso no se entera de que existe
-- una capa o una nota: mismo vacío, sin contadores ni errores distintos (F-20, F-21).

-- ---------------------------------------------------------------------------
-- Capas
-- ---------------------------------------------------------------------------
create table public.page_layers (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  page_id uuid not null,
  campaign_id uuid,
  playthrough_id uuid,
  body text not null default '' check (char_length(body) <= 8000),
  -- nace oculta (R-06); 'private' no existe en una capa
  visibility public.visibility_level not null default 'gm' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- una capa es de campaña o de partida, nunca las dos ni ninguna
  check ((campaign_id is null) <> (playthrough_id is null)),
  unique (page_id, campaign_id),
  unique (page_id, playthrough_id),
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete cascade,
  foreign key (campaign_id, world_id) references public.campaigns (id, world_id) on delete cascade,
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade
);

create index page_layers_page_idx on public.page_layers (page_id);
create index page_layers_world_idx on public.page_layers (world_id);
create index page_layers_visible_to_idx on public.page_layers using gin (visible_to);

comment on table public.page_layers is
  'Capas de campaña o de partida de una página (NPC en tres capas). La base del mundo es la página.';

create trigger page_layers_before_update_set_updated_at before update on public.page_layers
  for each row execute function public.set_updated_at();

-- Visibilidad efectiva: combine( combine(página, alcance de la capa), propia )
create function public.page_layers_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page record;
  v_scope uuid[];
  v_own uuid[] := '{}';
  v_mid record;
  v_result record;
  v_bad boolean;
begin
  -- alcance: las participaciones de la campaña (todas sus partidas) o de la partida
  if new.playthrough_id is not null then
    v_scope := public.expand_audiences(new.world_id, array[new.playthrough_id]);
  else
    v_scope := public.expand_audiences(new.world_id, array[new.campaign_id]);
  end if;

  new.visible_to := coalesce(array(select distinct unnest(new.visible_to)), '{}');
  if new.visibility = 'custom' then
    -- solo participaciones DEL ALCANCE de la capa (una capa de partida no abre otra partida)
    select exists (select 1 from unnest(new.visible_to) as u(id) where not (u.id = any (v_scope)))
      into v_bad;
    if v_bad then
      raise exception 'No autorizado' using errcode = '42501';
    end if;
    v_own := new.visible_to;
  else
    new.visible_to := '{}';
  end if;

  select p.eff_visibility as vis, p.eff_visible_to as vis_to, p.owner_user_id as owner
    into v_page from public.pages p where p.id = new.page_id;

  select * into v_mid
  from public.combine_visibility(v_page.vis, v_page.vis_to, v_page.owner, 'custom', v_scope);
  select * into v_result
  from public.combine_visibility(v_mid.visibility, v_mid.visible_to, v_mid.owner_user_id,
                                 new.visibility, v_own);
  new.eff_visibility := v_result.visibility;
  new.eff_visible_to := v_result.visible_to;
  return new;
end;
$$;

create trigger page_layers_before_write_compute_visibility
  before insert or update of visibility, visible_to on public.page_layers
  for each row execute function public.page_layers_compute_visibility();

-- Una capa no «salta» de página, campaña ni partida
create function public.page_layers_check_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.world_id is distinct from old.world_id or new.page_id is distinct from old.page_id
     or new.campaign_id is distinct from old.campaign_id
     or new.playthrough_id is distinct from old.playthrough_id then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger page_layers_before_update_immutable before update on public.page_layers
  for each row execute function public.page_layers_check_immutable();

-- Si cambia la visibilidad efectiva de la página, se recalculan sus capas
create function public.pages_cascade_visibility_to_layers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.page_layers set visibility = visibility where page_id = new.id;
  return null;
end;
$$;

create trigger pages_after_update_cascade_to_layers
  after update on public.pages
  for each row
  when (old.eff_visibility is distinct from new.eff_visibility
        or old.eff_visible_to is distinct from new.eff_visible_to
        or old.owner_user_id is distinct from new.owner_user_id)
  execute function public.pages_cascade_visibility_to_layers();

-- Alguien entra o sale de una partida: hereda lo que SU partida (o su campaña) ya sabía
create function public.refresh_layer_audience_expansion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.participations := coalesce(new, old);
  v_campaign uuid;
begin
  select campaign_id into v_campaign from public.playthroughs where id = v_row.playthrough_id;
  update public.page_layers
  set visibility = visibility
  where world_id = v_row.world_id
    and (playthrough_id = v_row.playthrough_id or campaign_id = v_campaign);
  return null;
end;
$$;

create trigger participations_after_change_refresh_layers
  after insert or delete on public.participations
  for each row execute function public.refresh_layer_audience_expansion();

alter table public.page_layers enable row level security;

create policy page_layers_select on public.page_layers for select to authenticated using (
  public.can_see(world_id, eff_visibility, eff_visible_to, null)
);

revoke all on public.page_layers from anon, authenticated;
grant select on public.page_layers to authenticated;

revoke execute on function public.page_layers_compute_visibility(),
  public.page_layers_check_immutable(), public.pages_cascade_visibility_to_layers(),
  public.refresh_layer_audience_expansion()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Escritura de capas: solo el GM
-- ---------------------------------------------------------------------------
-- p_scope: 'campaign' o 'playthrough'. Crea la capa o la actualiza (una por página y alcance).
create function public.save_page_layer(
  p_page_id uuid, p_scope text, p_scope_id uuid, p_body text,
  p_visibility public.visibility_level default null, p_visible_to uuid[] default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
  v_id uuid;
begin
  select world_id into v_world from public.pages
  where id = p_page_id and deleted_at is null and kind = 'page';
  if v_world is null or not coalesce(v_world = any (public.my_gm_world_ids()), false) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_scope not in ('campaign', 'playthrough') or p_scope_id is null
     or p_visibility = 'private' or char_length(coalesce(p_body, '')) > 8000 then
    raise exception 'Datos inválidos' using errcode = '22023';
  end if;
  if p_scope = 'campaign' and not exists (
       select 1 from public.campaigns where id = p_scope_id and world_id = v_world) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_scope = 'playthrough' and not exists (
       select 1 from public.playthroughs where id = p_scope_id and world_id = v_world) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select id into v_id from public.page_layers
  where page_id = p_page_id
    and ((p_scope = 'campaign' and campaign_id = p_scope_id)
      or (p_scope = 'playthrough' and playthrough_id = p_scope_id));

  if v_id is null then
    insert into public.page_layers (world_id, page_id, campaign_id, playthrough_id, body,
                                    visibility, visible_to)
    values (v_world, p_page_id,
            case when p_scope = 'campaign' then p_scope_id end,
            case when p_scope = 'playthrough' then p_scope_id end,
            coalesce(p_body, ''), coalesce(p_visibility, 'gm'), coalesce(p_visible_to, '{}'))
    returning id into v_id;
  else
    update public.page_layers
    set body = coalesce(p_body, body),
        visibility = coalesce(p_visibility, visibility),
        visible_to = case when p_visibility is null then visible_to
                          else coalesce(p_visible_to, '{}') end
    where id = v_id;
  end if;
  return v_id;
end;
$$;

create function public.delete_page_layer(p_layer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select world_id into v_world from public.page_layers where id = p_layer_id;
  if v_world is null or not coalesce(v_world = any (public.my_gm_world_ids()), false) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  delete from public.page_layers where id = p_layer_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lectura de las capas de una página
-- ---------------------------------------------------------------------------
-- Al jugador: solo las capas que ve, con «revelada solo a vos» y «¡el personaje no sabe esto!»;
-- nunca visible_to / eff_visible_to (F-21). Al GM (sin «Ver como…»): todas, con `manage`.
-- Una página que no se ve responde null, igual que una que no existe.
create function public.get_page_layers(
  p_world_id uuid, p_page_id uuid, p_as_participation uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s record;
begin
  if p_world_id is null or not coalesce(p_world_id = any (public.my_world_ids()), false) then
    return null;
  end if;
  perform public.apply_view_as(p_world_id,
    case when p_world_id = any (public.my_gm_world_ids()) then p_as_participation end);
  s := public.viewer_scope(p_world_id);

  if not exists (
    select 1 from public.pages p
    where p.id = p_page_id and p.world_id = p_world_id and p.deleted_at is null
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)) then
    return null;
  end if;

  return (
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'id', l.id,
        'scope', case when l.playthrough_id is null then 'campaign' else 'playthrough' end,
        'scopeId', coalesce(l.playthrough_id, l.campaign_id),
        'scopeName', coalesce(pt.name, c.name),
        'body', l.body,
        'revealedToMeOnly', l.visibility = 'custom',
        'knownByActive', case when s.sees_all then true else
            public.known_by_active(l.world_id, l.campaign_id, l.playthrough_id,
                                   l.eff_visibility, l.eff_visible_to, null) end)
      || case when s.sees_all then jsonb_build_object('manage', jsonb_build_object(
            'visibility', l.visibility, 'visibleTo', to_jsonb(l.visible_to)))
         else '{}'::jsonb end
      order by (l.playthrough_id is not null), l.created_at, l.id), '[]'::jsonb)
    from public.page_layers l
    left join public.playthroughs pt on pt.id = l.playthrough_id
    left join public.campaigns c on c.id = l.campaign_id
    where l.page_id = p_page_id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            l.eff_visibility, l.eff_visible_to, null)
  );
end;
$$;

revoke execute on function public.save_page_layer(uuid, text, uuid, text, public.visibility_level, uuid[]),
  public.delete_page_layer(uuid), public.get_page_layers(uuid, uuid, uuid)
  from public, anon;
grant execute on function public.save_page_layer(uuid, text, uuid, text, public.visibility_level, uuid[]),
  public.delete_page_layer(uuid), public.get_page_layers(uuid, uuid, uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Notas de jugador sobre una página (de una partida; compartibles con su mesa)
-- ---------------------------------------------------------------------------
create table public.page_player_notes (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  page_id uuid not null,
  participation_id uuid not null,
  playthrough_id uuid not null,
  author_user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  -- participaciones de la MISMA partida
  shared_with uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete cascade,
  foreign key (participation_id, world_id) references public.participations (id, world_id) on delete cascade,
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade
);

create index page_player_notes_page_idx on public.page_player_notes (page_id);
create index page_player_notes_shared_idx on public.page_player_notes using gin (shared_with);

create trigger page_player_notes_before_update_set_updated_at before update on public.page_player_notes
  for each row execute function public.set_updated_at();

create function public.page_player_notes_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select playthrough_id into new.playthrough_id
  from public.participations where id = new.participation_id;
  new.shared_with := coalesce(array(select distinct unnest(new.shared_with)), '{}');
  if exists (
    select 1 from unnest(new.shared_with) as u(id)
    where u.id = new.participation_id or not exists (
      select 1 from public.participations p
      where p.id = u.id and p.playthrough_id = new.playthrough_id)) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (new.world_id is distinct from old.world_id
     or new.page_id is distinct from old.page_id
     or new.participation_id is distinct from old.participation_id
     or new.author_user_id is distinct from old.author_user_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger page_player_notes_before_write_check
  before insert or update on public.page_player_notes
  for each row execute function public.page_player_notes_check();

alter table public.page_player_notes enable row level security;

create policy page_player_notes_select on public.page_player_notes for select to authenticated using (
  exists (select 1 from public.pages p where p.id = page_id)   -- pasa por la RLS de pages
  and (
    author_user_id = (select auth.uid())
    or shared_with && (select public.my_participation_ids())
    or world_id = any ((select public.my_gm_world_ids())::uuid[])
  )
);

revoke all on public.page_player_notes from anon, authenticated;
grant select on public.page_player_notes to authenticated;
revoke execute on function public.page_player_notes_check() from public, anon, authenticated;

-- Crear o editar una nota propia (p_note_id null = nueva). Escribe con la participación ACTIVA.
create function public.save_page_note(
  p_page_id uuid, p_body text, p_shared_with uuid[] default '{}', p_note_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
  v_part uuid;
  v_id uuid;
  v_vis record;
begin
  select world_id into v_world from public.pages
  where id = p_page_id and deleted_at is null and kind = 'page';
  if v_world is null or not coalesce(v_world = any (public.my_world_ids()), false) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_vis from public.viewer_scope(v_world);
  if not exists (
    select 1 from public.pages p
    where p.id = p_page_id
      and public.scope_sees(v_vis.sees_all, v_vis.member, v_vis.parts, v_vis.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 4000 then
    raise exception 'Datos inválidos' using errcode = '22023';
  end if;

  if p_note_id is null then
    v_part := public.my_active_participation(v_world);
    if v_part is null or not (v_part = any (public.my_participation_ids())) then
      raise exception 'No autorizado' using errcode = '42501';
    end if;
    if (select count(*) from public.page_player_notes
        where page_id = p_page_id and participation_id = v_part) >= 30 then
      raise exception 'Límite alcanzado' using errcode = '54000';
    end if;
    insert into public.page_player_notes (world_id, page_id, participation_id, playthrough_id,
                                          body, shared_with)
    values (v_world, p_page_id, v_part, v_part, btrim(p_body), coalesce(p_shared_with, '{}'))
    returning id into v_id;
  else
    update public.page_player_notes
    set body = btrim(p_body), shared_with = coalesce(p_shared_with, '{}')
    where id = p_note_id and page_id = p_page_id and author_user_id = (select auth.uid())
    returning id into v_id;
    if v_id is null then
      raise exception 'No autorizado' using errcode = '42501';
    end if;
  end if;
  return v_id;
end;
$$;

-- Borra el autor, o el GM (moderación)
create function public.delete_page_note(p_note_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n public.page_player_notes;
begin
  select * into n from public.page_player_notes where id = p_note_id;
  if n.id is null or not (n.author_user_id = (select auth.uid())
       or n.world_id = any (public.my_gm_world_ids())) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  delete from public.page_player_notes where id = p_note_id;
end;
$$;

-- Las notas que ve quien pregunta: las propias, las que le compartieron y (el GM) todas.
-- Quién la escribió y con quiénes se compartió: nombre de personaje y de jugador, siempre de la
-- misma partida. Una página que no se ve responde null.
create function public.get_page_notes(
  p_world_id uuid, p_page_id uuid, p_as_participation uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s record;
begin
  if p_world_id is null or not coalesce(p_world_id = any (public.my_world_ids()), false) then
    return null;
  end if;
  perform public.apply_view_as(p_world_id,
    case when p_world_id = any (public.my_gm_world_ids()) then p_as_participation end);
  s := public.viewer_scope(p_world_id);

  if not exists (
    select 1 from public.pages p
    where p.id = p_page_id and p.world_id = p_world_id and p.deleted_at is null
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)) then
    return null;
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', n.id,
      'body', n.body,
      'mine', coalesce(n.author_user_id = s.viewer, false),
      'playthroughId', n.playthrough_id,
      'playthroughName', pt.name,
      'authorName', coalesce(ch.name, '') ,
      'authorPlayer', coalesce(pr.display_name, ''),
      'createdAt', n.created_at,
      'sharedWith', coalesce((
        select jsonb_agg(jsonb_build_object('participationId', q.id, 'name', cq.name,
                                             'player', coalesce(pq.display_name, ''))
                         order by cq.name)
        from public.participations q
        join public.characters cq on cq.id = q.character_id
        left join public.profiles pq on pq.id = cq.player_user_id
        where q.id = any (n.shared_with)), '[]'::jsonb))
      order by n.created_at desc, n.id), '[]'::jsonb)
    from public.page_player_notes n
    join public.participations pa on pa.id = n.participation_id
    join public.characters ch on ch.id = pa.character_id
    join public.playthroughs pt on pt.id = n.playthrough_id
    left join public.profiles pr on pr.id = n.author_user_id
    where n.page_id = p_page_id
      and (s.sees_all
           or n.author_user_id = s.viewer
           or n.shared_with && s.parts)
  );
end;
$$;

revoke execute on function public.save_page_note(uuid, text, uuid[], uuid),
  public.delete_page_note(uuid), public.get_page_notes(uuid, uuid, uuid)
  from public, anon;
grant execute on function public.save_page_note(uuid, text, uuid[], uuid),
  public.delete_page_note(uuid), public.get_page_notes(uuid, uuid, uuid)
  to authenticated;

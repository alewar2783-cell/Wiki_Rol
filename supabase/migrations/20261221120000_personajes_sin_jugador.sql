-- El GM importa fichas en personajes sin jugador y se los asigna después (spec 2026-12-21-gm-asigna-fichas-design.md).
--
--   · Un jugador no ve los personajes sin jugador (ni su participación, ni su diario).
--   · create_unassigned_character, assign_character_player, create_character_invite.
--   · join_playthrough entiende un enlace atado a un personaje: una sola vez, vence, y deja el personaje al que lo acepta.
--   · Importar ficha y Notion: el dueño como hasta ahora, o el GM mientras el personaje no tenga jugador.

-- ---------------------------------------------------------------------------
-- Enlaces atados a un personaje
-- ---------------------------------------------------------------------------
alter table public.playthrough_invites
  add column character_id uuid,
  add foreign key (character_id, world_id) references public.characters (id, world_id) on delete cascade,
  -- un enlace de personaje sirve una sola vez y siempre vence
  add constraint playthrough_invites_character_once
    check (character_id is null or (max_uses = 1 and expires_at is not null));
create index playthrough_invites_character_idx on public.playthrough_invites (character_id)
  where character_id is not null;

-- ---------------------------------------------------------------------------
-- Un jugador no ve personajes sin jugador ni sus participaciones
-- ---------------------------------------------------------------------------
drop policy characters_select_member on public.characters;
create policy characters_select_member on public.characters for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or (world_id = any ((select public.my_world_ids())::uuid[]) and player_user_id is not null)
  );

-- ¿Este personaje tiene jugador? (para que la política de participaciones no dependa de la política de characters)
create function public.character_has_player(p_character_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.characters c where c.id = p_character_id and c.player_user_id is not null);
$$;
revoke execute on function public.character_has_player(uuid) from public, anon;
grant execute on function public.character_has_player(uuid) to authenticated;

drop policy participations_select_member on public.participations;
create policy participations_select_member on public.participations for select to authenticated
  using (
    exists (select 1 from public.playthroughs t where t.id = playthrough_id)
    and (
      world_id = any ((select public.my_gm_world_ids())::uuid[])
      or (world_id = any ((select public.my_world_ids())::uuid[]) and public.character_has_player(character_id))
    )
  );

-- ---------------------------------------------------------------------------
-- El diario de un personaje sin jugador es solo del GM (y su nombre no se filtra)
-- ---------------------------------------------------------------------------
create or replace function public.open_journal(
  p_participation_id uuid,
  p_root_position text default 'a0',
  p_folder_position text default 'a0'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_part public.journal_owner;
  v_root uuid;
  v_folder uuid;
begin
  v_part := public.journal_participation(p_participation_id, false);
  select id into v_folder from public.pages where id = v_part.journal_page_id and deleted_at is null;
  if v_folder is not null then
    return v_folder;
  end if;

  -- La carpeta "Diarios" del mundo (todos la ven: los diarios no son secretos, sus entradas
  -- privadas sí). Se bloquea el mundo para no crear dos.
  perform 1 from public.worlds where id = v_part.world_id for update;
  select p.id into v_root from public.worlds w
  join public.pages p on p.id = w.journals_folder_id and p.deleted_at is null
  where w.id = v_part.world_id;
  if v_root is null then
    insert into public.pages (world_id, kind, title, icon, position, visibility)
    values (v_part.world_id, 'folder', 'Diarios', '📔', coalesce(p_root_position, 'a0'), 'all')
    returning id into v_root;
    update public.worlds set journals_folder_id = v_root where id = v_part.world_id;
  end if;

  insert into public.pages (world_id, playthrough_id, parent_id, kind, title, icon, position,
                            visibility, owner_user_id, journal_participation_id)
  values (v_part.world_id, v_part.playthrough_id, v_root, 'folder',
          left('Diario de ' || v_part.character_name || ' · ' || v_part.playthrough_name, 200),
          '📔', coalesce(p_folder_position, 'a0'), 'all', v_part.player_user_id, v_part.id)
  returning id into v_folder;
  update public.participations set journal_page_id = v_folder where id = v_part.id;
  -- Sin jugador todavía: el diario (y el nombre del personaje) es solo del GM hasta que se asigne
  if v_part.player_user_id is null then
    update public.pages set visibility = 'private' where id = v_folder;
  end if;
  return v_folder;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pasar lo importado a su nuevo jugador (la usan asignar y aceptar un enlace)
-- ---------------------------------------------------------------------------
-- El diario (con la carpeta de Notion y sus páginas) y el registro de importaciones pasan a ser del nuevo jugador;
-- el viejo (o el GM, si no tenía) deja de ser el dueño. p_new null = el personaje vuelve a quedar sin jugador.
create function public.character_hand_over(p_character_id uuid, p_old uuid, p_new uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_parts uuid[];
begin
  select coalesce(array_agg(id), '{}') into v_parts from public.participations where character_id = p_character_id;

  -- Páginas del diario y de la mudanza
  update public.pages set owner_user_id = p_new where journal_participation_id = any (v_parts);
  -- La carpeta del diario: pública con jugador, solo del GM sin él
  update public.pages set visibility = case when p_new is null then 'private'::public.visibility_level
                                            else 'all'::public.visibility_level end
  where id in (select journal_page_id from public.participations where id = any (v_parts))
    and journal_participation_id = any (v_parts);
  -- Registro de la mudanza: para que el nuevo jugador la vea y pueda deshacerla
  update public.notion_imports set user_id = p_new
  where p_new is not null and move_id in (select id from public.notion_moves where participation_id = any (v_parts));
  update public.notion_moves set user_id = p_new
  where p_new is not null and participation_id = any (v_parts);
  update public.assets set uploaded_by = p_new
  where p_new is not null and id in (select unnest(i.assets) from public.notion_imports i
                                     join public.notion_moves m on m.id = i.move_id
                                     where m.participation_id = any (v_parts));

  -- El jugador anterior ya no tiene este personaje como activo
  if p_old is not null then
    update public.world_members set active_participation_id = null
    where user_id = p_old and active_participation_id = any (v_parts);
  end if;
  -- Y los enlaces que quedaban abiertos para este personaje se anulan
  update public.playthrough_invites set revoked_at = now()
  where character_id = p_character_id and revoked_at is null and uses = 0;
end;
$$;
revoke execute on function public.character_hand_over(uuid, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Nuevo personaje sin jugador, con su ficha
-- ---------------------------------------------------------------------------
create function public.create_unassigned_character(p_playthrough_id uuid, p_name text)
returns table (character_id uuid, participation_id uuid, sheet_id uuid)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_world uuid;
  v_name text := nullif(trim(coalesce(p_name, '')), '');
  v_character uuid;
  v_part uuid;
begin
  select t.world_id into v_world from public.playthroughs t where t.id = p_playthrough_id and t.deleted_at is null;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM crea personajes' using errcode = '42501';
  end if;
  if v_name is null or char_length(v_name) > 120 then
    raise exception 'El nombre del personaje debe tener entre 1 y 120 caracteres' using errcode = '23514';
  end if;
  insert into public.characters (world_id, name) values (v_world, v_name) returning id into v_character;
  insert into public.participations (world_id, playthrough_id, character_id)
  values (v_world, p_playthrough_id, v_character) returning id into v_part;
  perform public.build_participation_sheet(v_part);
  return query
    select v_character, v_part, (select s.id from public.character_sheets s where s.participation_id = v_part);
end;
$$;

-- ---------------------------------------------------------------------------
-- Asignar o cambiar el jugador de un personaje (solo el GM)
-- ---------------------------------------------------------------------------
create function public.assign_character_player(p_character_id uuid, p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_char public.characters;
  v_first uuid;
begin
  select * into v_char from public.characters where id = p_character_id for update;
  if v_char.id is null or not (v_char.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM asigna jugadores' using errcode = '42501';
  end if;
  if p_user_id is not null and not exists (
    select 1 from public.world_members m
    where m.world_id = v_char.world_id and m.user_id = p_user_id and m.role = 'player') then
    raise exception 'Ese jugador no es del mundo' using errcode = '22023';
  end if;
  if v_char.player_user_id is not distinct from p_user_id then
    return;
  end if;

  update public.characters set player_user_id = p_user_id where id = p_character_id;
  perform public.character_hand_over(p_character_id, v_char.player_user_id, p_user_id);

  -- Al nuevo jugador, si todavía no tenía personaje activo, este pasa a serlo
  if p_user_id is not null then
    select id into v_first from public.participations where character_id = p_character_id order by joined_at limit 1;
    update public.world_members set active_participation_id = v_first
    where world_id = v_char.world_id and user_id = p_user_id and active_participation_id is null
      and v_first is not null;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Enlace para un personaje: una sola vez, vence a los 14 días, y uno nuevo anula el anterior
-- ---------------------------------------------------------------------------
create function public.create_character_invite(p_character_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_char public.characters;
  v_playthrough uuid;
  v_code text;
begin
  select * into v_char from public.characters where id = p_character_id for update;
  if v_char.id is null or not (v_char.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM crea enlaces' using errcode = '42501';
  end if;
  if v_char.player_user_id is not null then
    raise exception 'Ese personaje ya tiene jugador' using errcode = '22023';
  end if;
  select pa.playthrough_id into v_playthrough
  from public.participations pa join public.playthroughs t on t.id = pa.playthrough_id and t.deleted_at is null
  where pa.character_id = p_character_id order by pa.joined_at limit 1;
  if v_playthrough is null then
    raise exception 'Ese personaje no está en ninguna partida' using errcode = '22023';
  end if;
  update public.playthrough_invites set revoked_at = now()
  where character_id = p_character_id and revoked_at is null and uses = 0;
  insert into public.playthrough_invites (world_id, playthrough_id, character_id, max_uses, expires_at)
  values (v_char.world_id, v_playthrough, p_character_id, 1, now() + interval '14 days')
  returning code into v_code;
  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- A qué invita un código: ahora también el personaje, si el enlace es de uno
-- ---------------------------------------------------------------------------
drop function public.get_invite_preview(text);
create function public.get_invite_preview(p_code text)
returns table (
  world_name text,
  world_slug text,
  campaign_name text,
  playthrough_name text,
  is_gm boolean,
  already_in_playthrough boolean,
  my_characters jsonb,
  character_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    w.name,
    w.slug,
    c.name,
    pt.name,
    exists (
      select 1 from public.world_members m
      where m.world_id = w.id and m.user_id = (select auth.uid()) and m.role = 'gm'
    ),
    exists (
      select 1 from public.participations p
      join public.characters ch on ch.id = p.character_id
      where p.playthrough_id = pt.id and ch.player_user_id = (select auth.uid())
    ),
    case when i.character_id is not null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', ch.id, 'name', ch.name) order by ch.name)
      from public.characters ch
      where ch.world_id = w.id and ch.player_user_id = (select auth.uid())
    ), '[]'::jsonb) end,
    (select ch.name from public.characters ch
     where ch.id = i.character_id and ch.player_user_id is null)
  from public.playthrough_invites i
  join public.playthroughs pt on pt.id = i.playthrough_id
  join public.campaigns c on c.id = pt.campaign_id
  join public.worlds w on w.id = i.world_id
  where i.code = upper(trim(p_code))
    and (select auth.uid()) is not null
    and i.revoked_at is null
    and (i.expires_at is null or i.expires_at > now())
    and (i.max_uses is null or i.uses < i.max_uses)
    -- un enlace de personaje que ya tiene jugador no sirve
    and (i.character_id is null or exists (
      select 1 from public.characters ch where ch.id = i.character_id and ch.player_user_id is null));
$$;

-- ---------------------------------------------------------------------------
-- Aceptar un enlace (con el caso del enlace de personaje)
-- ---------------------------------------------------------------------------
create or replace function public.join_playthrough(
  p_code text,
  p_character_id uuid default null,
  p_character_name text default null
)
returns table (world_slug text, participation_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_invite public.playthrough_invites;
  v_character uuid;
  v_participation uuid;
  v_name text := nullif(trim(coalesce(p_character_name, '')), '');
begin
  if v_user is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;

  select * into v_invite
  from public.playthrough_invites
  where code = upper(trim(p_code))
  for update;

  if v_invite.id is null
     or v_invite.revoked_at is not null
     or (v_invite.expires_at is not null and v_invite.expires_at <= now())
     or (v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses)
     or exists (
       select 1 from public.playthroughs t join public.worlds w on w.id = t.world_id
       where t.id = v_invite.playthrough_id and (t.deleted_at is not null or w.deleted_at is not null)
     ) then
    raise exception 'Invitación no válida' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.world_members
    where world_id = v_invite.world_id and user_id = v_user and role = 'gm'
  ) then
    raise exception 'El GM no necesita invitación' using errcode = '22023';
  end if;

  -- 1. Miembro del mundo (si ya lo era por otra partida, no pasa nada)
  insert into public.world_members (world_id, user_id, role)
  values (v_invite.world_id, v_user, 'player')
  on conflict (world_id, user_id) do nothing;

  -- 2. Personaje. Si el enlace es de un personaje en particular, el personaje es ese: se le pone este
  --    jugador (solo si sigue sin nadie) y lo importado queda suyo. Si no, uno suyo existente o uno nuevo.
  if v_invite.character_id is not null then
    v_character := v_invite.character_id;
    update public.characters set player_user_id = v_user
    where id = v_character and world_id = v_invite.world_id and player_user_id is null;
    if not found then
      raise exception 'Invitación no válida' using errcode = 'P0002';
    end if;
    perform public.character_hand_over(v_character, null, v_user);
  elsif p_character_id is not null then
    select id into v_character
    from public.characters
    where id = p_character_id and world_id = v_invite.world_id and player_user_id = v_user;
    if v_character is null then
      raise exception 'Ese personaje no es tuyo o no es de este mundo' using errcode = '42501';
    end if;
  else
    if v_name is null or char_length(v_name) > 120 then
      raise exception 'El nombre del personaje debe tener entre 1 y 120 caracteres' using errcode = '23514';
    end if;
    insert into public.characters (world_id, name, player_user_id)
    values (v_invite.world_id, v_name, v_user)
    returning id into v_character;
  end if;

  -- 3. Participación (personaje en esta partida)
  insert into public.participations (world_id, playthrough_id, character_id)
  values (v_invite.world_id, v_invite.playthrough_id, v_character)
  on conflict (playthrough_id, character_id) do nothing;

  select id into v_participation
  from public.participations
  where playthrough_id = v_invite.playthrough_id and character_id = v_character;

  -- 3b. Su ficha de partida, ya mismo. Solo la ven su participación y el GM.
  if not exists (
    select 1 from public.participations pa
    where pa.id = v_participation and pa.sheet_page_id is not null
      and public.page_is_live(pa.sheet_page_id)
  ) then
    perform public.build_participation_sheet(v_participation);
  end if;

  -- 4. Si todavía no tenía participación activa en este mundo, esta pasa a serlo
  update public.world_members
  set active_participation_id = v_participation
  where world_id = v_invite.world_id and user_id = v_user and active_participation_id is null;

  update public.playthrough_invites set uses = uses + 1 where id = v_invite.id;

  return query
    select w.slug, v_participation from public.worlds w where w.id = v_invite.world_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Importar ficha: su dueño, o el GM mientras el personaje no tenga jugador
-- ---------------------------------------------------------------------------
create or replace function public.sheet_import_require_owner(p_sheet_id uuid)
returns public.character_sheets
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets;
  v_viewer text;
begin
  select * into v_sheet from public.character_sheets where id = p_sheet_id;
  v_viewer := coalesce(public.sheet_viewer(p_sheet_id), '');
  if v_sheet.id is null or v_sheet.kind <> 'character'
     or not (v_viewer = 'owner'
             or (v_viewer = 'gm' and exists (
                   select 1 from public.participations pa join public.characters c on c.id = pa.character_id
                   where pa.id = v_sheet.participation_id and c.player_user_id is null))) then
    raise exception 'Solo puedes importar en tu propia ficha' using errcode = '42501';
  end if;
  return v_sheet;
end;
$$;

-- ---------------------------------------------------------------------------
-- Mudanza desde Notion: lo mismo
-- ---------------------------------------------------------------------------
create or replace function public.import_notion_batch(
  p_participation_id uuid,
  p_move_id uuid,
  p_import_id uuid,
  p_seq integer,
  p_batch jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_part public.journal_owner;
  v_uid uuid := (select auth.uid());
  v_limits jsonb := public.notion_limits();
  v_old public.notion_imports;
  v_move public.notion_moves;
  v_folder uuid;
  v_journal uuid;
  v_page jsonb;
  v_block jsonb;
  v_pages uuid[] := '{}';
  v_assets uuid[] := '{}';
  v_block_count integer := 0;
  v_page_id uuid;
  v_parent uuid;
  v_kind text;
  v_title text;
  v_asset uuid;
  v_mentioned uuid[];
  v_ref uuid;
  v_block_ids uuid[] := '{}';
  v_page_kind text;
  v_type text;
  v_prev_seq integer;
begin
  -- Su jugador; o el GM, mientras el personaje no tenga jugador
  v_part := public.journal_participation(p_participation_id, false);
  if v_uid is null or (v_part.player_user_id is not null and v_part.player_user_id <> v_uid) then
    raise exception 'Solo el jugador de ese personaje puede importar' using errcode = '42501';
  end if;

  -- Repetir una tanda ya hecha no importa de nuevo
  select * into v_old from public.notion_imports where id = p_import_id;
  if v_old.id is not null then
    if v_old.user_id <> v_uid or v_old.move_id <> p_move_id then
      raise exception 'Solo el jugador de ese personaje puede importar' using errcode = '42501';
    end if;
    return jsonb_build_object('repetida', true, 'paginas', cardinality(v_old.pages), 'bloques', v_old.blocks);
  end if;

  if jsonb_typeof(p_batch) is distinct from 'object' or jsonb_typeof(p_batch -> 'pages') is distinct from 'array'
     or jsonb_array_length(p_batch -> 'pages') not between 1 and (v_limits ->> 'pages_per_batch')::int then
    raise exception 'notion_batch_invalid' using errcode = '22023';
  end if;

  -- Carpeta de la mudanza: la crea la tanda 0; las siguientes tienen que seguir la última sin deshacer
  select * into v_move from public.notion_moves where id = p_move_id;
  if p_seq = 0 then
    -- Una mudanza nueva siempre trae un id nuevo (si ya existe, no es la tanda 0 de nadie)
    if v_move.id is not null then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
    if v_move.id is null then
      if jsonb_typeof(p_batch -> 'planned') is distinct from 'array'
         or jsonb_array_length(p_batch -> 'planned') not between 1 and (v_limits ->> 'pages_per_move')::int
         or char_length(btrim(coalesce(p_batch ->> 'title', ''))) not between 1 and 200 then
        raise exception 'notion_batch_invalid' using errcode = '22023';
      end if;
      insert into public.notion_moves (id, world_id, participation_id, user_id, planned, title)
      select p_move_id, v_part.world_id, v_part.id, v_uid,
             (select array_agg(distinct x::uuid) from jsonb_array_elements_text(p_batch -> 'planned') x),
             btrim(p_batch ->> 'title')
      returning * into v_move;
    end if;
  elsif v_move.id is null or v_move.user_id <> v_uid or v_move.participation_id <> v_part.id then
    raise exception 'notion_batch_invalid' using errcode = '22023';
  end if;

  -- La carpeta de la mudanza, dentro del diario (que se abre si todavía no existe)
  v_journal := public.open_journal(p_participation_id);
  select id into v_folder from public.pages where id = p_move_id;
  if v_folder is null then
    insert into public.pages (id, world_id, playthrough_id, parent_id, kind, title, position, visibility,
                              owner_user_id, journal_participation_id)
    values (p_move_id, v_part.world_id, v_part.playthrough_id, v_journal, 'folder', v_move.title,
            'a0', 'private', v_uid, v_part.id);
    v_pages := v_pages || p_move_id;
  end if;

  -- Un orden sin huecos: la tanda N solo entra si la N-1 existe y sigue en pie
  if p_seq > 0 then
    select max(seq) into v_prev_seq from public.notion_imports where move_id = p_move_id and undone_at is null;
    if v_prev_seq is distinct from p_seq - 1 then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
  end if;

  -- 1) Todas las páginas de la tanda (padres antes que hijos, así vienen)
  for v_page in select * from jsonb_array_elements(p_batch -> 'pages') loop
    v_page_id := (v_page ->> 'id')::uuid;
    -- Una página que ya trajo una tanda anterior solo recibe bloques
    if exists (select 1 from public.notion_imports i
               where i.move_id = p_move_id and i.undone_at is null and v_page_id = any (i.pages)) then
      continue;
    end if;
    v_kind := coalesce(v_page ->> 'kind', 'page');
    v_title := btrim(coalesce(v_page ->> 'title', ''));
    if v_kind not in ('page', 'folder') or char_length(v_title) not between 1 and 200
       or not (v_page_id = any (v_move.planned))
       or char_length(coalesce(v_page ->> 'position', '')) not between 1 and 64 then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
    v_parent := coalesce((v_page ->> 'parent_id')::uuid, p_move_id);
    -- El padre tiene que ser la carpeta o una página de esta mudanza (de esta tanda o de una anterior)
    if v_parent <> p_move_id and not (
         v_parent = any (v_pages)
         or exists (select 1 from public.notion_imports i
                    where i.move_id = p_move_id and i.undone_at is null and v_parent = any (i.pages))) then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
    insert into public.pages (id, world_id, playthrough_id, parent_id, kind, title, position, visibility,
                              owner_user_id, journal_participation_id)
    values (v_page_id, v_part.world_id, v_part.playthrough_id, v_parent, v_kind::public.page_kind, v_title,
            v_page ->> 'position', 'private', v_uid, v_part.id);
    v_pages := v_pages || v_page_id;
  end loop;

  -- 2) Sus bloques
  for v_page in select * from jsonb_array_elements(p_batch -> 'pages') loop
    v_page_id := (v_page ->> 'id')::uuid;
    if jsonb_typeof(coalesce(v_page -> 'blocks', '[]'::jsonb)) is distinct from 'array' then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
    -- Los bloques van en páginas (no carpetas) de esta mudanza
    select p.kind::text into v_page_kind from public.pages p
    where p.id = v_page_id and p.deleted_at is null and (p.id = any (v_pages) or exists (
      select 1 from public.notion_imports i where i.move_id = p_move_id and i.undone_at is null and p.id = any (i.pages)));
    if v_page_kind is distinct from 'page' and jsonb_array_length(coalesce(v_page -> 'blocks', '[]'::jsonb)) > 0 then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
    for v_block in select * from jsonb_array_elements(coalesce(v_page -> 'blocks', '[]'::jsonb)) loop
      v_block_count := v_block_count + 1;
      v_type := v_block ->> 'type';
      if v_block_count > (v_limits ->> 'blocks_per_batch')::int
         or v_type not in ('paragraph', 'heading_1', 'heading_2', 'heading_3', 'quote', 'bulleted_item',
                           'numbered_item', 'todo_item', 'callout', 'toggle', 'code', 'divider', 'image')
         or jsonb_typeof(v_block -> 'content') is distinct from 'object'
         or char_length((v_block -> 'content')::text) > (v_limits ->> 'block_bytes')::int
         or char_length(coalesce(v_block ->> 'position', '')) not between 1 and 64 then
        raise exception 'notion_batch_invalid' using errcode = '22023';
      end if;
      -- Una foto: tiene que ser una que este jugador subió a su carpeta de mudanza
      if v_type = 'image' and v_block -> 'content' ? 'asset_id' then
        v_asset := (v_block -> 'content' ->> 'asset_id')::uuid;
        if not exists (select 1 from public.assets a
                       where a.id = v_asset and a.world_id = v_part.world_id and a.uploaded_by = v_uid
                         and a.deleted_at is null and a.kind = 'image'
                         and a.storage_path like v_part.world_id::text || '/mudanza/' || v_uid::text || '/%') then
          raise exception 'notion_batch_invalid' using errcode = '22023';
        end if;
        v_assets := v_assets || v_asset;
      end if;
      -- Las menciones solo apuntan a páginas de esta mudanza
      v_mentioned := public.mentioned_page_ids(v_block -> 'content');
      foreach v_ref in array coalesce(v_mentioned, '{}') loop
        if not (v_ref = any (v_move.planned)) then
          raise exception 'notion_batch_invalid' using errcode = '22023';
        end if;
      end loop;
      insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position)
      values ((v_block ->> 'id')::uuid, v_part.world_id, v_page_id, (v_block ->> 'parent_id')::uuid, v_type,
              v_block -> 'content', v_block ->> 'position');
      v_block_ids := v_block_ids || (v_block ->> 'id')::uuid;
    end loop;
  end loop;

  insert into public.notion_imports (id, move_id, seq, user_id, pages, assets, block_ids, blocks)
  values (p_import_id, p_move_id, p_seq, v_uid, v_pages, v_assets, v_block_ids, v_block_count);

  return jsonb_build_object('repetida', false, 'paginas', cardinality(v_pages), 'bloques', v_block_count);
end;
$$;

create or replace function public.notion_imports_list(p_participation_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_part public.journal_owner;
  v_uid uuid := (select auth.uid());
begin
  v_part := public.journal_participation(p_participation_id, false);
  if v_uid is null or (v_part.player_user_id is not null and v_part.player_user_id <> v_uid) then
    raise exception 'Solo el jugador de ese personaje puede ver sus importaciones' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', i.id, 'mudanza', i.move_id, 'titulo', m.title, 'orden', i.seq,
             'paginas', cardinality(i.pages), 'bloques', i.blocks, 'creada', i.created_at,
             'deshecha', i.undone_at is not null) order by m.created_at desc, i.seq desc)
    from public.notion_imports i
    join public.notion_moves m on m.id = i.move_id
    where m.participation_id = p_participation_id and m.user_id = v_uid), '[]'::jsonb);
end;
$$;

revoke execute on function public.create_unassigned_character(uuid, text), public.assign_character_player(uuid, uuid),
  public.create_character_invite(uuid), public.get_invite_preview(text), public.join_playthrough(text, uuid, text)
  from public, anon;
grant execute on function public.create_unassigned_character(uuid, text), public.assign_character_player(uuid, uuid),
  public.create_character_invite(uuid), public.get_invite_preview(text), public.join_playthrough(text, uuid, text)
  to authenticated;

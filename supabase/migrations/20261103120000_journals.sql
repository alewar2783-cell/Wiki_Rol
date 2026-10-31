-- F6.1: diario de viaje de cada personaje en cada partida (DIA-01, DIA-02, R-10, W-07, SES-02).
--
-- El diario es una CARPETA de páginas normales ("Diario de Lyra · Los Lobos"), dentro de la
-- carpeta "📔 Diarios" del mundo. Cada entrada es una página de esa carpeta:
--   pública  visibility 'all'      la lee todo el mundo (W-07)
--   privada  visibility 'private'  su jugador (owner_user_id) y el GM
-- Las dos quedan apuntadas en la sesión de juego en curso de la partida (SES-02).
--
-- El jugador escribe solo en lo suyo (R-04): edita los bloques de SUS entradas (regla de RLS en
-- blocks, sin poder cambiarles la visibilidad) y crea, renombra o borra sus entradas con las
-- funciones de abajo. Nunca toca la tabla pages directamente.

alter table public.pages
  -- de qué participación es esta página del diario (la carpeta del diario y sus entradas)
  add column journal_participation_id uuid references public.participations (id) on delete cascade,
  -- la sesión de juego en la que se escribió (diario; SES-02)
  add column session_id uuid references public.game_sessions (id) on delete set null;
create index pages_journal_idx on public.pages (journal_participation_id)
  where journal_participation_id is not null;
grant select (journal_participation_id, session_id) on public.pages to authenticated;

alter table public.participations add column journal_page_id uuid unique
  references public.pages (id) on delete set null;
alter table public.worlds add column journals_folder_id uuid
  references public.pages (id) on delete set null;

-- ¿Es esta página una entrada del diario de un personaje mío (y está viva)?
create function public.is_my_journal_entry(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pages p
    join public.participations pa on pa.id = p.journal_participation_id
    join public.characters c on c.id = pa.character_id
    where p.id = p_page_id and p.kind = 'page' and p.deleted_at is null
      and c.player_user_id = (select auth.uid()));
$$;

-- El jugador edita los bloques de sus entradas (apply_block_ops es SECURITY INVOKER: RLS decide).
-- Sus bloques siempre son "como la página": pública o privada la decide la entrada.
create policy blocks_write_journal on public.blocks for all to authenticated
  using (public.is_my_journal_entry(page_id))
  with check (public.is_my_journal_entry(page_id) and visibility = 'all' and visible_to = '{}');

-- La participación con lo que necesita el diario, si quien llama es su jugador (o, si no
-- p_owner_only, el GM del mundo)
create type public.journal_owner as (
  id uuid,
  world_id uuid,
  playthrough_id uuid,
  player_user_id uuid,
  character_name text,
  playthrough_name text,
  journal_page_id uuid
);

create function public.journal_participation(p_participation_id uuid, p_owner_only boolean)
returns public.journal_owner
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_part public.journal_owner;
begin
  select pa.id, pa.world_id, pa.playthrough_id, c.player_user_id, c.name, pt.name, pa.journal_page_id
  into v_part
  from public.participations pa
  join public.characters c on c.id = pa.character_id
  join public.playthroughs pt on pt.id = pa.playthrough_id
  where pa.id = p_participation_id;
  if v_part.id is null
     or not (v_part.player_user_id is not distinct from (select auth.uid())
             or (not p_owner_only and v_part.world_id = any (public.my_gm_world_ids()))) then
    raise exception 'Solo el jugador de ese personaje escribe su diario' using errcode = '42501';
  end if;
  return v_part;
end;
$$;

-- ---------------------------------------------------------------------------
-- Abrir el diario (lo crea la primera vez). Lo puede abrir su jugador o el GM.
-- Las posiciones en el árbol las calcula la app (claves fraccionarias).
-- ---------------------------------------------------------------------------
create function public.open_journal(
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
  return v_folder;
end;
$$;

-- ---------------------------------------------------------------------------
-- Entradas: solo su jugador las crea, renombra, hace públicas/privadas o borra
-- ---------------------------------------------------------------------------
create function public.create_journal_entry(
  p_participation_id uuid,
  p_title text,
  p_public boolean default false,
  p_position text default 'a0'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_part public.journal_owner;
  v_folder uuid;
  v_title text := btrim(coalesce(p_title, ''));
  v_page uuid;
begin
  v_part := public.journal_participation(p_participation_id, true);
  if char_length(v_title) not between 1 and 200 then
    raise exception 'La entrada necesita un título' using errcode = '22023';
  end if;
  select id into v_folder from public.pages where id = v_part.journal_page_id and deleted_at is null;
  if v_folder is null then
    raise exception 'no_journal' using errcode = 'P0001', hint = 'Abre primero el diario.';
  end if;

  insert into public.pages (world_id, playthrough_id, parent_id, kind, title, position, visibility,
                            owner_user_id, journal_participation_id, session_id)
  values (v_part.world_id, v_part.playthrough_id, v_folder, 'page', v_title,
          coalesce(p_position, 'a0'),
          case when coalesce(p_public, false) then 'all' else 'private' end::public.visibility_level,
          v_part.player_user_id, v_part.id,
          -- la sesión en curso (escribir el diario no abre una automática)
          public.touch_game_session(v_part.world_id, v_part.playthrough_id, false))
  returning id into v_page;
  return v_page;
end;
$$;

create function public.update_journal_entry(p_page_id uuid, p_title text, p_public boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
begin
  if not public.is_my_journal_entry(p_page_id) then
    raise exception 'Solo el autor cambia su entrada' using errcode = '42501';
  end if;
  if char_length(v_title) not between 1 and 200 then
    raise exception 'La entrada necesita un título' using errcode = '22023';
  end if;
  update public.pages
  set title = v_title,
      visibility = case when p_public then 'all' else 'private' end::public.visibility_level
  where id = p_page_id;
end;
$$;

-- A la papelera (el GM puede recuperarla durante 30 días)
create function public.trash_journal_entry(p_page_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_my_journal_entry(p_page_id) then
    raise exception 'Solo el autor borra su entrada' using errcode = '42501';
  end if;
  update public.pages set deleted_at = now() where id = p_page_id;
end;
$$;

-- Si esta página es parte de MI diario (la carpeta o una entrada viva), lo que la pantalla
-- necesita para dejarme escribir: de qué participación es, si es la carpeta o una entrada, su
-- carpeta y si la entrada es pública. Si no es mía, null (nunca dice nada de páginas ajenas).
create function public.my_journal_page(p_page_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'participation_id', p.journal_participation_id,
           'kind', p.kind,
           'folder_id', case when p.kind = 'folder' then p.id else p.parent_id end,
           'is_public', p.visibility = 'all')
  from public.pages p
  join public.participations pa on pa.id = p.journal_participation_id
  join public.characters c on c.id = pa.character_id
  where p.id = p_page_id and p.deleted_at is null
    and c.player_user_id = (select auth.uid());
$$;

revoke all on function public.journal_participation(uuid, boolean) from public, anon, authenticated;
revoke all on function public.is_my_journal_entry(uuid), public.my_journal_page(uuid),
  public.open_journal(uuid, text, text),
  public.create_journal_entry(uuid, text, boolean, text),
  public.update_journal_entry(uuid, text, boolean),
  public.trash_journal_entry(uuid) from public, anon;
grant execute on function public.is_my_journal_entry(uuid), public.my_journal_page(uuid),
  public.open_journal(uuid, text, text),
  public.create_journal_entry(uuid, text, boolean, text),
  public.update_journal_entry(uuid, text, boolean),
  public.trash_journal_entry(uuid) to authenticated;

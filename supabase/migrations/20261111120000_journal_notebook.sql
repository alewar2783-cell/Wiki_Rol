-- FP.5: el diario es un cuaderno continuo y privado.
--
-- Feedback de un jugador: el diario debe ser siempre privado, con la opción de compartir partes
-- con jugadores elegidos, y más cómodo de escribir y repasar.
--   - Cada entrada es una SECCIÓN del cuaderno (una página dentro de la carpeta del diario).
--   - Nunca es pública: privada (su jugador y el GM) o compartida con compañeros de su partida
--     (visibility 'custom' con sus participaciones, siempre junto a la del autor).
--   - Dentro de una sección compartida, un bloque puede seguir siendo privado (autor y GM).
--   - Una nota rápida va a la sección de la sesión en curso (o de las últimas horas); si no hay,
--     abre una sección nueva.
-- Cambia W-07 / DIA-02 (antes una entrada pública la leía todo el mundo).

-- ---------------------------------------------------------------------------
-- 1. Nada del diario es público
-- ---------------------------------------------------------------------------
update public.pages set visibility = 'private'
where journal_participation_id is not null and kind = 'page' and visibility = 'all';

alter table public.pages add constraint pages_journal_entry_not_public check (
  journal_participation_id is null or kind <> 'page' or visibility in ('private', 'custom'));

-- ---------------------------------------------------------------------------
-- 2. Un bloque privado dentro de una sección compartida sigue siendo del autor
-- ---------------------------------------------------------------------------
create or replace function public.blocks_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent record;
  v_child_to uuid[] := '{}';
  v_result record;
  v_page record;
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

  if new.parent_block_id is null then
    select p.eff_visibility as vis, p.eff_visible_to as vis_to, p.owner_user_id as owner
    into v_parent from public.pages p where p.id = new.page_id;
  else
    select b.eff_visibility as vis, b.eff_visible_to as vis_to, b.eff_owner_user_id as owner
    into v_parent from public.blocks b where b.id = new.parent_block_id;
  end if;

  if new.visibility = 'private' then
    -- Privado = el autor de la entrada y el GM: solo existe en las páginas del diario
    select p.owner_user_id, p.journal_participation_id into v_page
    from public.pages p where p.id = new.page_id;
    if v_page.journal_participation_id is null or v_page.owner_user_id is null then
      raise exception 'Solo los bloques del diario pueden ser privados' using errcode = '23514';
    end if;
    -- nunca más visible que su padre: oculto sigue oculto. FP.5: dentro de una sección
    -- compartida ("revelada a" compañeros), privado sigue siendo del autor y el GM.
    new.eff_visibility := case when v_parent.vis in ('all', 'private', 'custom') then 'private'
                               else 'gm' end;
    new.eff_visible_to := '{}';
    new.eff_owner_user_id := case when v_parent.vis = 'private' then v_parent.owner
                                  when v_parent.vis in ('all', 'custom') then v_page.owner_user_id end;
    return new;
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

-- ---------------------------------------------------------------------------
-- 3. Secciones: crear (siempre privada), renombrar, compartir
-- ---------------------------------------------------------------------------
drop function public.create_journal_entry(uuid, text, boolean, text);
drop function public.update_journal_entry(uuid, text, boolean);
-- lo reemplaza journal_page_info (ya no hay entradas «públicas»)
drop function public.my_journal_page(uuid);

-- La sección va al final del cuaderno (clave fraccionaria: después de la última)
create function public.journal_end_position(p_folder_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select max(p.position) || 'V' from public.pages p where p.parent_id = p_folder_id),
                  'a0');
$$;

create function public.create_journal_entry(
  p_participation_id uuid,
  p_title text,
  p_position text default null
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
    raise exception 'La sección necesita un título' using errcode = '22023';
  end if;
  select id into v_folder from public.pages where id = v_part.journal_page_id and deleted_at is null;
  if v_folder is null then
    raise exception 'no_journal' using errcode = 'P0001', hint = 'Abre primero el diario.';
  end if;

  insert into public.pages (world_id, playthrough_id, parent_id, kind, title, position, visibility,
                            owner_user_id, journal_participation_id, session_id)
  values (v_part.world_id, v_part.playthrough_id, v_folder, 'page', v_title,
          coalesce(p_position, public.journal_end_position(v_folder)), 'private',
          v_part.player_user_id, v_part.id,
          -- la sesión en curso (escribir el diario no abre una automática)
          public.touch_game_session(v_part.world_id, v_part.playthrough_id, false))
  returning id into v_page;
  return v_page;
end;
$$;

create function public.rename_journal_entry(p_page_id uuid, p_title text)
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
    raise exception 'Solo el autor cambia su sección' using errcode = '42501';
  end if;
  if char_length(v_title) not between 1 and 200 then
    raise exception 'La sección necesita un título' using errcode = '22023';
  end if;
  update public.pages set title = v_title where id = p_page_id;
end;
$$;

-- Con quién puede compartir: los otros personajes de su partida
create function public.journal_companions(p_participation_id uuid)
returns table (participation_id uuid, character_name text, player_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_part public.journal_owner;
begin
  v_part := public.journal_participation(p_participation_id, true);
  return query
    select pa.id, c.name, coalesce(pr.display_name, '')
    from public.participations pa
    join public.characters c on c.id = pa.character_id
    left join public.profiles pr on pr.id = c.player_user_id
    where pa.playthrough_id = v_part.playthrough_id and pa.id <> v_part.id
    order by c.name;
end;
$$;

-- Compartir una sección con compañeros (lista vacía: vuelve a ser privada)
create function public.share_journal_entry(p_page_id uuid, p_with uuid[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_entry record;
  v_with uuid[] := coalesce(array(select distinct unnest(p_with)), '{}');
begin
  if not public.is_my_journal_entry(p_page_id) then
    raise exception 'Solo el autor comparte su sección' using errcode = '42501';
  end if;
  select p.journal_participation_id as part, pa.playthrough_id as playthrough into v_entry
  from public.pages p join public.participations pa on pa.id = p.journal_participation_id
  where p.id = p_page_id;
  if exists (
    select 1 from unnest(v_with) as w(id)
    where not exists (
      select 1 from public.participations pa
      where pa.id = w.id and pa.playthrough_id = v_entry.playthrough and pa.id <> v_entry.part)
  ) then
    raise exception 'Solo se comparte con compañeros de la partida' using errcode = '22023';
  end if;

  if cardinality(v_with) = 0 then
    update public.pages set visibility = 'private', visible_to = '{}' where id = p_page_id;
  else
    update public.pages set visibility = 'custom', visible_to = array[v_entry.part] || v_with
    where id = p_page_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Nota rápida: sin crear nada a mano
-- ---------------------------------------------------------------------------
-- Va al final de la sección de la sesión en curso; sin sesión, a la última sección si es de
-- las últimas 12 horas. Si no, abre una sección nueva con p_new_title. Devuelve la sección.
create function public.add_journal_note(p_participation_id uuid, p_text text, p_new_title text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_part public.journal_owner;
  v_folder uuid;
  v_text text := btrim(coalesce(p_text, ''));
  v_session uuid;
  v_last record;
  v_section uuid;
  v_paragraphs jsonb;
begin
  v_part := public.journal_participation(p_participation_id, true);
  if char_length(v_text) not between 1 and 5000 then
    raise exception 'La nota está vacía o es demasiado larga' using errcode = '22023';
  end if;
  select id into v_folder from public.pages where id = v_part.journal_page_id and deleted_at is null;
  if v_folder is null then
    raise exception 'no_journal' using errcode = 'P0001', hint = 'Abre primero el diario.';
  end if;

  v_session := public.touch_game_session(v_part.world_id, v_part.playthrough_id, false);
  select p.id, p.session_id, p.created_at into v_last
  from public.pages p
  where p.parent_id = v_folder and p.kind = 'page' and p.deleted_at is null
  order by p.position desc
  limit 1;
  if v_last.id is not null and (
       (v_session is not null and v_last.session_id = v_session)
       or (v_session is null and v_last.created_at > now() - interval '12 hours')) then
    v_section := v_last.id;
  else
    v_section := public.create_journal_entry(p_participation_id, p_new_title);
  end if;

  -- Un párrafo por línea escrita (sin las líneas en blanco)
  select jsonb_agg(jsonb_build_object('type', 'paragraph', 'content',
           jsonb_build_array(jsonb_build_object('type', 'text', 'text', btrim(line)))) order by n)
  into v_paragraphs
  from unnest(regexp_split_to_array(v_text, '\r?\n')) with ordinality as t(line, n)
  where btrim(line) <> '';

  insert into public.blocks (world_id, page_id, type, content, position, visibility, visible_to)
  values (v_part.world_id, v_section, 'paragraph',
          jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', v_paragraphs)),
          coalesce((select max(b.position) || 'V' from public.blocks b
                    where b.page_id = v_section and b.parent_block_id is null), 'a0'),
          'all', '{}');
  return v_section;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. El cuaderno: sus secciones (las que ve quien mira), en orden
-- ---------------------------------------------------------------------------
create function public.journal_notebook(p_folder_id uuid)
returns table (
  id uuid,
  title text,
  created_at timestamptz,
  session_title text,
  last_written_at timestamptz,
  -- con quién está compartida (solo para su autor y el GM; si no, null)
  shared_with uuid[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.title, p.created_at, s.title,
         -- lo último escrito: el bloque más nuevo (no updated_at, que también cambia al
         -- compartir la sección, cuando se recalcula la visibilidad de sus bloques)
         greatest(p.created_at, (
           select max(b.created_at) from public.blocks b
           where b.page_id = p.id and b.deleted_at is null
             and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id))),
         case when p.owner_user_id = (select auth.uid())
                   or p.world_id = any (public.my_gm_world_ids())
              then array(select unnest(p.visible_to) except select p.journal_participation_id)
         end
  from public.pages p
  left join public.game_sessions s on s.id = p.session_id
  where p.parent_id = p_folder_id and p.kind = 'page' and p.deleted_at is null
    and p.journal_participation_id is not null
    and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  order by p.position;
$$;

-- Si una página es la carpeta de un diario o una de sus secciones (para cualquiera que la vea)
create function public.journal_page_info(p_page_id uuid)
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
           'mine', p.owner_user_id = (select auth.uid()))
  from public.pages p
  where p.id = p_page_id and p.journal_participation_id is not null and p.deleted_at is null
    and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id);
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
revoke all on function public.journal_end_position(uuid) from public, anon, authenticated;
revoke all on function public.create_journal_entry(uuid, text, text),
  public.rename_journal_entry(uuid, text), public.journal_companions(uuid),
  public.share_journal_entry(uuid, uuid[]), public.add_journal_note(uuid, text, text),
  public.journal_notebook(uuid), public.journal_page_info(uuid) from public, anon;
grant execute on function public.create_journal_entry(uuid, text, text),
  public.rename_journal_entry(uuid, text), public.journal_companions(uuid),
  public.share_journal_entry(uuid, uuid[]), public.add_journal_note(uuid, text, text),
  public.journal_notebook(uuid), public.journal_page_info(uuid) to authenticated;

-- A10: Pendientes en el Diario, historial de vida y maná, y notas secretas del GM sobre una ficha.
--
-- Aditiva: dos tablas y ocho funciones nuevas; no cambia ninguna que ya exista, salvo la lista de tablas que se
-- restauran (punto 4), y solo si la restauración (20261231190000) ya está aplicada.
--
-- Volver atrás (borra los pendientes y las notas escritas):
--   drop function public.get_sheet_gm_notes(uuid), public.save_sheet_gm_note(uuid, uuid, text, text),
--     public.delete_sheet_gm_note(uuid), public.get_sheet_resource_history(uuid, uuid),
--     public.get_sheet_todos(uuid, uuid), public.save_sheet_todo(uuid, uuid, text, text),
--     public.set_sheet_todo_done(uuid, boolean), public.delete_sheet_todo(uuid);
--   drop table public.sheet_gm_notes, public.sheet_todos;
--   y volver a crear restore_world_tables() como está en 20261231190000.

-- ---------------------------------------------------------------------------
-- 1. Pendientes: listas de tareas del personaje, arriba de su diario
-- ---------------------------------------------------------------------------
-- Los ven y los cambian el dueño de la ficha y el GM, como los recordatorios y las pestañas propias.
create table public.sheet_todos (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  sheet_id uuid not null,
  -- El grupo es solo su nombre («Magia», «Deudas»…); vacío = sin grupo
  group_name text not null default '' check (char_length(group_name) <= 60),
  body text not null check (char_length(btrim(body)) between 1 and 300),
  done boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  -- clock_timestamp y no now(): el orden de la lista es el de creación
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  foreign key (sheet_id, world_id) references public.character_sheets (id, world_id) on delete cascade
);
create index sheet_todos_sheet_idx on public.sheet_todos (sheet_id, created_at);
create index sheet_todos_world_idx on public.sheet_todos (world_id);
comment on table public.sheet_todos is
  'Pendientes de un personaje (A10). Sin permisos directos: se leen y escriben por funciones.';

create trigger sheet_todos_set_updated_at before update on public.sheet_todos
  for each row execute function public.set_updated_at();
create trigger sheet_todos_audit after insert or update or delete on public.sheet_todos
  for each row execute function public.audit_row();

alter table public.sheet_todos enable row level security;
revoke all on public.sheet_todos from anon, authenticated;

-- DEFINER en todas: la tabla no tiene permisos directos; el permiso se valida adentro con sheet_viewer, que
-- devuelve NULL para quien no tiene relación con la ficha (de ahí el coalesce).
-- Un compañero o alguien ajeno recibe la misma lista vacía que si no hubiera ninguno.
create function public.get_sheet_todos(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(public.sheet_viewer(p_sheet_id, p_as_participation), '') not in ('gm', 'owner') then
    return '[]'::jsonb;
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', t.id, 'group', t.group_name, 'text', t.body, 'done', t.done)
             order by t.created_at, t.id), '[]'::jsonb)
    from public.sheet_todos t where t.sheet_id = p_sheet_id);
end;
$$;

-- Crea (p_todo_id nulo) o cambia el texto y el grupo de un pendiente.
create function public.save_sheet_todo(p_sheet_id uuid, p_todo_id uuid, p_group text, p_text text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_group text := btrim(coalesce(p_group, ''));
  v_text text := btrim(coalesce(p_text, ''));
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') not in ('gm', 'owner') then
    raise exception 'no puedes cambiar esta ficha' using errcode = '42501';
  end if;
  if char_length(v_group) > 60 or char_length(v_text) not between 1 and 300 then
    raise exception 'pendiente no válido' using errcode = '22023';
  end if;
  if p_todo_id is null then
    -- El tope se cuenta con la ficha tomada: dos altas a la vez no lo pasan
    perform pg_advisory_xact_lock(hashtextextended('sheet_todos:' || p_sheet_id::text, 0));
    if (select count(*) from public.sheet_todos t where t.sheet_id = p_sheet_id) >= 200 then
      raise exception 'demasiados pendientes en esta ficha' using errcode = '54000';
    end if;
    insert into public.sheet_todos (world_id, sheet_id, group_name, body)
    select s.world_id, s.id, v_group, v_text from public.character_sheets s where s.id = p_sheet_id
    returning id into v_id;
  else
    update public.sheet_todos t set group_name = v_group, body = v_text
    where t.id = p_todo_id and t.sheet_id = p_sheet_id
    returning t.id into v_id;
    if v_id is null then
      raise exception 'no puedes cambiar esta ficha' using errcode = '42501';
    end if;
  end if;
  return v_id;
end;
$$;

-- Un pendiente ajeno y uno que no existe responden igual.
create function public.set_sheet_todo_done(p_todo_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet uuid;
begin
  select t.sheet_id into v_sheet from public.sheet_todos t where t.id = p_todo_id;
  if v_sheet is null or coalesce(public.sheet_viewer(v_sheet), '') not in ('gm', 'owner') then
    raise exception 'no puedes cambiar esta ficha' using errcode = '42501';
  end if;
  update public.sheet_todos set done = coalesce(p_done, false) where id = p_todo_id;
end;
$$;

create function public.delete_sheet_todo(p_todo_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet uuid;
begin
  select t.sheet_id into v_sheet from public.sheet_todos t where t.id = p_todo_id;
  if v_sheet is null or coalesce(public.sheet_viewer(v_sheet), '') not in ('gm', 'owner') then
    raise exception 'no puedes cambiar esta ficha' using errcode = '42501';
  end if;
  delete from public.sheet_todos where id = p_todo_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Historial de vida y maná
-- ---------------------------------------------------------------------------
-- Sale de la auditoría, que guarda cada cambio de la ficha desde el primer día: no hace falta otra tabla y se ven
-- también los cambios anteriores a esta migración. Un mundo restaurado empieza sin historial (el ZIP no lo trae).
--
-- DEFINER: audit_log solo la lee el GM, y guarda valores secretos. Al dueño le llega solo lo de los recursos que ve,
-- y de esos, solo los cambios hechos mientras estaban a la vista. Sin el id de la auditoría: es un número corrido y
-- sus saltos contarían cuánto pasa en el mundo.
create function public.get_sheet_resource_history(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := coalesce(public.sheet_viewer(p_sheet_id, p_as_participation), '');
begin
  if v_viewer not in ('gm', 'owner') then
    return '[]'::jsonb;
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'fieldId', h.field_id, 'label', h.label, 'at', h.at, 'who', h.who,
             'from', h.v_old -> 'current', 'to', h.v_new -> 'current',
             'maxFrom', h.v_old -> 'max', 'maxTo', h.v_new -> 'max')
             order by h.at desc, h.id desc), '[]'::jsonb)
    from (
      select f.id as field_id, f.label, a.id, a.at, pr.display_name as who,
             a.old_row -> 'value' as v_old, a.new_row -> 'value' as v_new
      from public.sheet_fields f
      join public.sheet_modules m on m.id = f.module_id
      cross join lateral (
        select l.id, l.at, l.actor_user_id, l.old_row, l.new_row
        from public.audit_log l
        where l.table_name = 'sheet_fields' and l.row_id = f.id::text and l.op = 'update'
          and l.world_id = f.world_id
          and l.old_row ->> 'kind' = 'resource' and l.new_row ->> 'kind' = 'resource'
          and (l.old_row -> 'value' -> 'current' is distinct from l.new_row -> 'value' -> 'current'
            or l.old_row -> 'value' -> 'max' is distinct from l.new_row -> 'value' -> 'max')
          and (v_viewer = 'gm'
            or (l.old_row -> 'is_hidden' = 'false'::jsonb and l.new_row -> 'is_hidden' = 'false'::jsonb))
        order by l.at desc
        limit 300
      ) a
      left join public.profiles pr on pr.id = a.actor_user_id
      -- Los recursos de la cabecera («Ahora en juego»): vida, maná y los que se le hayan sumado
      where f.sheet_id = p_sheet_id and f.kind = 'resource' and f.archived_at is null
        and m.archived_at is null and m."group" = 'hud'
        and (v_viewer = 'gm' or not f.is_hidden)
      order by a.at desc, a.id desc
      limit 300
    ) h);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Notas secretas del GM sobre una ficha
-- ---------------------------------------------------------------------------
-- El secreto nunca viaja: la tabla no tiene permisos ni políticas, no avisa por tiempo real, no toca la ficha ni su
-- página y no abre una sesión de juego. Quien no es el GM recibe siempre lo mismo, haya notas o no: al leer, una
-- lista vacía; al escribir o borrar, 42501.
create table public.sheet_gm_notes (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  sheet_id uuid not null,
  title text not null default '' check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 8000),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  check (btrim(title) <> '' or btrim(body) <> ''),
  foreign key (sheet_id, world_id) references public.character_sheets (id, world_id) on delete cascade
);
create index sheet_gm_notes_sheet_idx on public.sheet_gm_notes (sheet_id, created_at);
create index sheet_gm_notes_world_idx on public.sheet_gm_notes (world_id);
comment on table public.sheet_gm_notes is
  'Notas secretas del GM sobre una ficha (A10). Sin permisos directos: solo el GM, por funciones.';

create trigger sheet_gm_notes_set_updated_at before update on public.sheet_gm_notes
  for each row execute function public.set_updated_at();
create trigger sheet_gm_notes_audit after insert or update or delete on public.sheet_gm_notes
  for each row execute function public.audit_row();

alter table public.sheet_gm_notes enable row level security;
revoke all on public.sheet_gm_notes from anon, authenticated;

-- DEFINER en las tres: la tabla no tiene permisos directos. El control de GM va primero, antes de mirar si la nota o
-- la ficha existen.
create function public.get_sheet_gm_notes(p_sheet_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', n.id, 'title', n.title, 'text', n.body, 'updatedAt', n.updated_at)
           order by n.created_at, n.id), '[]'::jsonb)
  from public.sheet_gm_notes n
  where n.sheet_id = p_sheet_id and n.world_id = any ((select public.my_gm_world_ids())::uuid[]);
$$;

create function public.save_sheet_gm_note(p_sheet_id uuid, p_note_id uuid, p_title text, p_text text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_world uuid;
  v_title text := btrim(coalesce(p_title, ''));
  v_text text := btrim(coalesce(p_text, ''));
begin
  select s.world_id into v_world from public.character_sheets s
  where s.id = p_sheet_id and s.world_id = any ((select public.my_gm_world_ids())::uuid[]);
  if v_world is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if (v_title = '' and v_text = '') or char_length(v_title) > 120 or char_length(v_text) > 8000 then
    raise exception 'Datos inválidos' using errcode = '22023';
  end if;
  if p_note_id is null then
    perform pg_advisory_xact_lock(hashtextextended('sheet_gm_notes:' || p_sheet_id::text, 0));
    if (select count(*) from public.sheet_gm_notes n where n.sheet_id = p_sheet_id) >= 100 then
      raise exception 'Demasiadas notas en esta ficha' using errcode = '54000';
    end if;
    insert into public.sheet_gm_notes (world_id, sheet_id, title, body)
    values (v_world, p_sheet_id, v_title, v_text)
    returning id into v_id;
  else
    update public.sheet_gm_notes n set title = v_title, body = v_text
    where n.id = p_note_id and n.sheet_id = p_sheet_id
    returning n.id into v_id;
    if v_id is null then
      raise exception 'No autorizado' using errcode = '42501';
    end if;
  end if;
  return v_id;
end;
$$;

create function public.delete_sheet_gm_note(p_note_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.sheet_gm_notes n
  where n.id = p_note_id and n.world_id = any ((select public.my_gm_world_ids())::uuid[]);
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.get_sheet_todos(uuid, uuid), public.save_sheet_todo(uuid, uuid, text, text),
  public.set_sheet_todo_done(uuid, boolean), public.delete_sheet_todo(uuid),
  public.get_sheet_resource_history(uuid, uuid), public.get_sheet_gm_notes(uuid),
  public.save_sheet_gm_note(uuid, uuid, text, text), public.delete_sheet_gm_note(uuid)
  from public, anon;
grant execute on function public.get_sheet_todos(uuid, uuid), public.save_sheet_todo(uuid, uuid, text, text),
  public.set_sheet_todo_done(uuid, boolean), public.delete_sheet_todo(uuid),
  public.get_sheet_resource_history(uuid, uuid), public.get_sheet_gm_notes(uuid),
  public.save_sheet_gm_note(uuid, uuid, text, text), public.delete_sheet_gm_note(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Restaurar: las dos tablas nuevas vuelven con el mundo
-- ---------------------------------------------------------------------------
-- La lista vive en restore_world_tables() (20261231190000, T9). Si esa migración todavía no está, no hay nada que
-- cambiar. Es la lista de siempre con las dos tablas al final; conserva sus permisos (nadie la ejecuta desde afuera).
do $do$
begin
  if to_regprocedure('public.restore_world_tables()') is null then
    return;
  end if;
  execute $sql$
create or replace function public.restore_world_tables()
returns setof text
language sql
immutable
set search_path = ''
as $$
  select unnest(array[
    'campaigns', 'playthroughs', 'characters', 'participations', 'pages', 'page_layers', 'page_player_notes',
    'blocks', 'mention_aliases', 'assets', 'property_definitions', 'page_property_values', 'infobox_images', 'links',
    'collections', 'collection_views', 'templates', 'expansions', 'campaign_expansions', 'playthrough_expansions',
    'playthrough_session_templates', 'roll_log', 'game_sessions', 'sheet_events', 'knowledge_requests',
    'sheet_templates', 'character_sheets', 'sheet_prefs', 'sheet_tab_pages', 'sheet_modules', 'sheet_fields',
    'sheet_items', 'world_items', 'sheet_temp_effects', 'effect_lines', 'sheet_abilities', 'sheet_ability_uses',
    'world_abilities', 'themes', 'maps', 'map_layers', 'map_pins', 'image_edits', 'map_fog', 'dungeons',
    'dungeon_floors', 'dungeon_rooms', 'dungeon_doors', 'dungeon_pins', 'dungeon_room_states', 'dungeon_door_states',
    'dungeon_pin_states', 'dungeon_parties', 'dungeon_clocks', 'dungeon_fog', 'dungeon_tokens', 'graph_positions',
    'calendars', 'calendar_moons', 'timelines', 'timeline_lanes', 'timeline_events', 'quests', 'quest_links',
    'playthrough_quests', 'boards', 'anchors', 'board_nodes', 'board_edges', 'bestiary_pieces', 'bestiary_recipes',
    'live_combats', 'roulette_skills', 'roulette_states', 'sheet_todos', 'sheet_gm_notes']);
$$
  $sql$;
end;
$do$;

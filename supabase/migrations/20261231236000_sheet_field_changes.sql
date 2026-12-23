-- A6: reacomodar los campos de la ficha. Mover un campo propio a otro módulo, cambiarle el tipo aunque el valor no entre
-- (avisando antes) y pasarlo a Notas. Todo queda anotado con lo que había, y se puede deshacer.
--
-- No cambia ni borra ningún dato que ya exista. Quién ve qué sigue saliendo de `sheet_viewer`. Al dueño, un campo que el GM
-- le oculta le responde igual que uno que no existe: en todas las funciones se comprueba antes que ninguna otra cosa.
--
-- Volver atrás (pierde lo anotado para deshacer; los campos quedan como estén):
--   drop function public.undo_sheet_field_change(uuid, boolean), public.get_sheet_field_changes(uuid),
--     public.sheet_field_to_notes(uuid), public.move_sheet_field(uuid, uuid),
--     public.convert_sheet_field(uuid, public.sheet_field_kind, boolean), public.sheet_field_log(public.sheet_fields, text, jsonb),
--     public.sheet_field_snapshot(public.sheet_fields), public.sheet_field_to_change(uuid),
--     public.sheet_field_in_use(public.sheet_fields, boolean), public.sheet_field_text(public.sheet_field_kind, jsonb);
--   drop table public.sheet_field_changes;
--   y volver a crear convert_sheet_field como está en 20261231125500 y restore_world_tables() como en 20261231234000.
--   Un campo pasado a Notas está archivado, no borrado: `archived_at` en nulo lo trae de vuelta.

-- ---------------------------------------------------------------------------
-- 1. Lo que se hizo con cada campo y cómo estaba antes
-- ---------------------------------------------------------------------------
create table public.sheet_field_changes (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  sheet_id uuid not null,
  -- Borrar el campo se lleva lo anotado
  field_id uuid not null,
  action text not null check (action in ('move', 'convert', 'note')),
  -- El campo antes y después (sheet_field_snapshot); en 'note', `after` lleva además los bloques creados
  before jsonb not null,
  after jsonb not null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  -- clock_timestamp y no now(): se deshace del más nuevo al más viejo
  created_at timestamptz not null default clock_timestamp(),
  undone_at timestamptz,
  foreign key (sheet_id, world_id) references public.character_sheets (id, world_id) on delete cascade,
  foreign key (field_id, world_id) references public.sheet_fields (id, world_id) on delete cascade
);
create index sheet_field_changes_sheet_idx on public.sheet_field_changes (sheet_id, created_at desc);
create index sheet_field_changes_field_idx on public.sheet_field_changes (field_id, world_id);
create index sheet_field_changes_world_idx on public.sheet_field_changes (world_id);
comment on table public.sheet_field_changes is
  'Campos de ficha movidos, convertidos o pasados a Notas, con lo que había antes, para deshacer. Sin acceso directo.';
alter table public.sheet_field_changes enable row level security;
revoke all on public.sheet_field_changes from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Piezas (nadie las llama desde afuera)
-- ---------------------------------------------------------------------------
-- El valor de un campo, escrito
create function public.sheet_field_text(p_kind public.sheet_field_kind, p_value jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(case p_kind
    when 'text' then p_value ->> 'text'
    when 'dice' then p_value ->> 'notation'
    else public.sheet_converted_value(p_kind, 'text', p_value) ->> 'text'
  end, '');
$$;

create function public.sheet_field_snapshot(p_field public.sheet_fields)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('module_id', p_field.module_id, 'position', p_field.position, 'kind', p_field.kind,
                            'config', p_field.config, 'value', p_field.value, 'is_hidden', p_field.is_hidden);
$$;

-- El campo que se va a cambiar, tomado hasta terminar. Oculto para el dueño, archivado, ajeno o inexistente: lo mismo.
create function public.sheet_field_to_change(p_field_id uuid)
returns public.sheet_fields
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_field public.sheet_fields;
  v_viewer text;
begin
  select * into v_field from public.sheet_fields where id = p_field_id for update;
  v_viewer := case when v_field.id is null then null else public.sheet_viewer(v_field.sheet_id) end;
  if coalesce(v_viewer, '') not in ('gm', 'owner') or v_field.archived_at is not null
     or (v_viewer = 'owner' and v_field.is_hidden) then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  return v_field;
end;
$$;

-- Si algo de la ficha usa este campo por su clave. Al dueño solo se le cuenta lo que él puede ver: negarse por algo
-- oculto le avisaría que existe. Igual que en 20261231125500, más las tiradas de combate de las habilidades.
create function public.sheet_field_in_use(p_field public.sheet_fields, p_gm boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_targets text[] := array[p_field.key, p_field.key || '_max'];
begin
  return
    -- fórmulas de otros campos
    exists (select 1 from public.sheet_fields f
               where f.sheet_id = p_field.sheet_id and f.id <> p_field.id and f.archived_at is null
                 and (p_gm or not f.is_hidden) and f.formula is not null
                 and public.formula_refs(f.formula) && v_targets)
    -- costos de habilidades
    or exists (select 1 from public.sheet_abilities a
               where a.sheet_id = p_field.sheet_id and a.deleted_at is null and (p_gm or not a.is_hidden)
                 and a.costs @> jsonb_build_array(jsonb_build_object('kind', 'resource', 'key', p_field.key)))
    -- efectos de objetos, estados, temporales y habilidades
    or exists (select 1 from public.effect_lines l
               where l.target = any (v_targets) and (p_gm or not l.is_hidden)
                 and (exists (select 1 from public.sheet_items i
                              where i.id = l.item_id and i.sheet_id = p_field.sheet_id and i.deleted_at is null)
                      or exists (select 1 from public.sheet_fields s
                                 where s.id = l.field_id and s.sheet_id = p_field.sheet_id
                                   and s.archived_at is null and (p_gm or not s.is_hidden))
                      or exists (select 1 from public.sheet_temp_effects t
                                 where t.id = l.temp_id and t.sheet_id = p_field.sheet_id)
                      or exists (select 1 from public.sheet_abilities a
                                 where a.id = l.ability_id and a.sheet_id = p_field.sheet_id
                                   and a.deleted_at is null and (p_gm or not a.is_hidden))))
    -- efectos que trae un estado del molde
    or exists (select 1 from public.sheet_fields s
               cross join lateral jsonb_array_elements(
                 case when jsonb_typeof(s.config -> 'effects') = 'array' then s.config -> 'effects'
                      else '[]'::jsonb end) as e
               where s.sheet_id = p_field.sheet_id and s.archived_at is null and (p_gm or not s.is_hidden)
                 and e ->> 'target' = any (v_targets))
    -- tiradas de combate de las habilidades
    or exists (select 1 from public.sheet_abilities a
               where a.sheet_id = p_field.sheet_id and a.deleted_at is null and (p_gm or not a.is_hidden)
                 and a.combat is not null and public.formula_refs(a.combat::text) && v_targets);
end;
$$;

-- Anota un cambio ya hecho y avisa a quien tenga la ficha abierta. Por un campo oculto no se suma ningún aviso (el de
-- siempre, `sheet_fields_notify`, no trae datos y sale igual con cualquier cambio del GM).
create function public.sheet_field_log(p_old public.sheet_fields, p_action text, p_extra jsonb default '{}')
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_new public.sheet_fields;
  v_id uuid;
begin
  select * into v_new from public.sheet_fields where id = p_old.id;
  insert into public.sheet_field_changes (world_id, sheet_id, field_id, action, before, after)
  values (p_old.world_id, p_old.sheet_id, p_old.id, p_action,
          public.sheet_field_snapshot(p_old), public.sheet_field_snapshot(v_new) || p_extra)
  returning id into v_id;
  perform public.sheet_touch_session(p_old.sheet_id);
  if not p_old.is_hidden then
    perform public.sheet_notify(p_old.sheet_id);
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Cambiar el tipo: si el valor no entra se avisa (22000), y con p_force se cambia igual y se guarda el original
-- ---------------------------------------------------------------------------
drop function public.convert_sheet_field(uuid, public.sheet_field_kind);
create function public.convert_sheet_field(p_field_id uuid, p_kind public.sheet_field_kind, p_force boolean default false)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_field public.sheet_fields := public.sheet_field_to_change(p_field_id);
  v_value jsonb;
  v_config jsonb;
begin
  if p_kind is null or p_kind = v_field.kind
     or p_kind not in ('number', 'resource', 'checkbox', 'text', 'training')
     or v_field.kind not in ('number', 'resource', 'checkbox', 'text', 'training')
     or v_field.config ? 'coin_value' then
    raise exception 'Ese campo no se puede convertir' using errcode = '22023';
  end if;
  if v_field.formula is not null
     or public.sheet_field_in_use(v_field, public.sheet_viewer(v_field.sheet_id) = 'gm') then
    raise exception 'Otra cosa de la ficha depende de este campo' using errcode = '55006';
  end if;

  v_value := public.sheet_converted_value(v_field.kind, p_kind, v_field.value);
  -- Un número no tiene dónde guardar el máximo o el objetivo
  if not coalesce(p_force, false)
     and (v_value is null
          or (p_kind = 'number' and 'number' in (jsonb_typeof(v_field.value -> 'max'),
                                                 jsonb_typeof(v_field.value -> 'target')))) then
    raise exception 'El valor se perdería al convertir' using errcode = '22000';
  end if;
  v_config := v_field.config - array['display', 'negative', 'level'];
  if p_kind = 'resource' and v_field.config ? 'color' then
    v_config := v_config || jsonb_build_object('display', 'bar');
  end if;

  update public.sheet_fields
  set kind = p_kind, config = public.sheet_config_for(p_kind, v_config), value = coalesce(v_value, '{}'),
      updated_by = (select auth.uid()), updated_at = now()
  where id = p_field_id;
  return public.sheet_field_log(v_field, 'convert');
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Mover un campo propio a otro módulo de la misma ficha
-- ---------------------------------------------------------------------------
-- No toca clave, nombre, tipo, valor ni lo oculto: fórmulas, efectos y costos lo buscan por la clave y siguen igual.
create function public.move_sheet_field(p_field_id uuid, p_module_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_field public.sheet_fields := public.sheet_field_to_change(p_field_id);
  v_module public.sheet_modules;
begin
  if v_field.origin <> 'player' or v_field.kind = 'slot' or v_field.config ? 'coin_value' then
    raise exception 'Solo se mueven los campos propios' using errcode = '22023';
  end if;
  select * into v_module from public.sheet_modules
  where id = p_module_id and sheet_id = v_field.sheet_id and archived_at is null;
  if v_module.id is null or v_module.id = v_field.module_id or v_module.key = 'objetos' then
    raise exception 'Ese módulo no puede recibir el campo' using errcode = '22023';
  end if;
  update public.sheet_fields f
  set module_id = v_module.id,
      position = coalesce((select max(o.position) || 'V' from public.sheet_fields o where o.module_id = v_module.id), 'a0'),
      updated_by = (select auth.uid()), updated_at = now()
  where f.id = p_field_id;
  return public.sheet_field_log(v_field, 'move');
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Pasar un campo propio a Notas: su nombre como título y su valor abajo, al final de la página de la ficha
-- ---------------------------------------------------------------------------
-- El campo se archiva, no se borra. Si estaba oculto, la nota nace visible solo para el GM.
create function public.sheet_field_to_notes(p_field_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_field public.sheet_fields := public.sheet_field_to_change(p_field_id);
  v_gm boolean := public.sheet_viewer(v_field.sheet_id) = 'gm';
  v_page uuid := (select s.page_id from public.character_sheets s where s.id = v_field.sheet_id);
  v_text text := public.sheet_field_text(v_field.kind, v_field.value);
  v_last text;
  v_blocks jsonb := '[]';
  v_id uuid;
  v_new record;
begin
  if v_field.origin <> 'player' or v_field.kind in ('slot', 'status') or v_field.config ? 'coin_value' then
    raise exception 'Ese campo no se puede pasar a Notas' using errcode = '22023';
  end if;
  if v_page is null or not (v_gm or public.can_see_page(v_page)) then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  if public.sheet_field_in_use(v_field, v_gm) then
    raise exception 'Otra cosa de la ficha depende de este campo' using errcode = '55006';
  end if;
  if v_field.formula is not null then
    v_text := btrim(v_text || E'\n' || 'Fórmula: ' || v_field.formula, E'\n');
  end if;

  -- La posición sale solo de lo que ve quien lo pasa: no delata notas ocultas
  select coalesce(max(b.position), 'a0') into v_last
  from public.blocks b
  where b.page_id = v_page and b.parent_block_id is null and b.deleted_at is null
    and (v_gm or public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id));
  for v_new in
    select x.type, public.sheet_import_rich(x.body) as content, x.suffix
    from (values (1, 'heading_3', v_field.label, 'G'), (2, 'paragraph', v_text, 'V')) as x (n, type, body, suffix)
    where x.n = 1 or btrim(x.body, E' \t\r\n') <> ''
    order by x.n
  loop
    insert into public.blocks (world_id, page_id, type, content, position, visibility)
    values (v_field.world_id, v_page, v_new.type, v_new.content, v_last || v_new.suffix,
            case when v_field.is_hidden then 'gm' else 'all' end::public.visibility_level)
    returning id into v_id;
    v_blocks := v_blocks || jsonb_build_object('id', v_id, 'type', v_new.type, 'content', v_new.content);
  end loop;

  update public.sheet_fields
  set archived_at = now(), updated_by = (select auth.uid()), updated_at = now()
  where id = p_field_id;
  return public.sheet_field_log(v_field, 'note', jsonb_build_object('blocks', v_blocks));
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Lo que se puede deshacer
-- ---------------------------------------------------------------------------
-- De cada campo, su último cambio: los de antes aparecen al deshacer ese. Al dueño no le llega nada de un campo oculto,
-- ni de lo que pasó mientras estaba oculto aunque después se lo hayan mostrado.
create function public.get_sheet_field_changes(p_sheet_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := coalesce(public.sheet_viewer(p_sheet_id), '');
begin
  if v_viewer not in ('gm', 'owner') then
    return '[]'::jsonb;
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', c.id, 'fieldId', c.field_id, 'label', c.label, 'action', c.action, 'at', c.created_at,
             'who', c.display_name, 'hidden', c.is_hidden,
             'fromModule', c.from_module, 'toModule', c.to_module,
             'fromKind', c.before ->> 'kind', 'toKind', c.after ->> 'kind',
             'was', left(public.sheet_field_text((c.before ->> 'kind')::public.sheet_field_kind, c.before -> 'value'), 200))
             order by c.created_at desc), '[]'::jsonb)
    from (
      select l.*, f.label, f.is_hidden, pr.display_name, m1.label as from_module, m2.label as to_module
      from public.sheet_fields f
      cross join lateral (
        select x.* from public.sheet_field_changes x
        where x.field_id = f.id and x.undone_at is null
        order by x.created_at desc limit 1
      ) l
      left join public.sheet_modules m1 on m1.id = (l.before ->> 'module_id')::uuid
      left join public.sheet_modules m2 on m2.id = (l.after ->> 'module_id')::uuid
      left join public.profiles pr on pr.id = l.created_by
      where f.sheet_id = p_sheet_id and (f.archived_at is null or l.action = 'note')
        and (v_viewer = 'gm' or not (f.is_hidden or (l.before ->> 'is_hidden')::boolean))
      order by l.created_at desc
      limit 100
    ) c);
end;
$$;

-- Deshace el último cambio de un campo. Responde:
--  · done: volvió como estaba;
--  · kept: volvió, y la nota se quedó en Notas porque ya no es la que se creó;
--  · changed: el valor o los ajustes cambiaron después. No se tocó nada; con p_confirm se deshace igual, y lo que había
--    queda anotado en `after`.
create function public.undo_sheet_field_change(p_change_id uuid, p_confirm boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_change public.sheet_field_changes;
  v_field public.sheet_fields;
  v_viewer text;
  v_kept boolean := false;
begin
  select * into v_change from public.sheet_field_changes where id = p_change_id;
  select * into v_field from public.sheet_fields where id = v_change.field_id for update;
  v_viewer := case when v_field.id is null then null else public.sheet_viewer(v_field.sheet_id) end;
  -- Con el campo tomado se vuelve a mirar cuál es el último: dos toques a la vez lo deshacen una sola vez
  if coalesce(v_viewer, '') not in ('gm', 'owner')
     or (v_viewer = 'owner' and (v_field.is_hidden or (v_change.before ->> 'is_hidden')::boolean))
     or (v_field.archived_at is not null and v_change.action <> 'note') -- lo archivó un molde
     or p_change_id is distinct from (select x.id from public.sheet_field_changes x
                                      where x.field_id = v_field.id and x.undone_at is null
                                      order by x.created_at desc limit 1) then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;

  if v_change.action = 'convert' then
    -- Algo pudo empezar a usarlo con el tipo nuevo
    if v_field.formula is not null or public.sheet_field_in_use(v_field, v_viewer = 'gm') then
      raise exception 'Otra cosa de la ficha depende de este campo' using errcode = '55006';
    end if;
    if not coalesce(p_confirm, false)
       and (v_field.value <> v_change.after -> 'value' or v_field.config <> v_change.after -> 'config') then
      return 'changed';
    end if;
    update public.sheet_fields
    set kind = (v_change.before ->> 'kind')::public.sheet_field_kind, config = v_change.before -> 'config',
        value = v_change.before -> 'value', updated_by = (select auth.uid()), updated_at = now()
    where id = v_field.id;
  else
    -- Un molde aplicado después pudo archivar el módulo de donde salió: vuelve con su campo propio, como si no se
    -- hubiera ido (los módulos con campos propios no se archivan)
    update public.sheet_modules set archived_at = null, updated_at = now()
    where id = (v_change.before ->> 'module_id')::uuid and archived_at is not null;
    update public.sheet_fields
    set module_id = (v_change.before ->> 'module_id')::uuid, position = v_change.before ->> 'position',
        archived_at = null, updated_by = (select auth.uid()), updated_at = now()
    where id = v_field.id;
  end if;

  if v_change.action = 'note' then
    -- La nota se va solo si sigue tal como se creó: lo que se escribió después no se pierde
    v_kept := exists (
      select 1 from jsonb_array_elements(v_change.after -> 'blocks') as e
      join public.blocks b on b.id = (e ->> 'id')::uuid and b.deleted_at is null
      where b.content <> e -> 'content' or b.type <> e ->> 'type'
         or b.visibility <> (case when (v_change.before ->> 'is_hidden')::boolean then 'gm' else 'all' end)::public.visibility_level
         or exists (select 1 from public.blocks k where k.parent_block_id = b.id and k.deleted_at is null));
    if not v_kept then
      update public.blocks b set deleted_at = now(), updated_by = (select auth.uid())
      from jsonb_array_elements(v_change.after -> 'blocks') as e
      where b.id = (e ->> 'id')::uuid and b.deleted_at is null;
    end if;
  end if;

  update public.sheet_field_changes
  set undone_at = now(), after = after || (public.sheet_field_snapshot(v_field) - 'is_hidden')
  where id = p_change_id;
  perform public.sheet_touch_session(v_field.sheet_id);
  if not v_field.is_hidden then
    perform public.sheet_notify(v_field.sheet_id);
  end if;
  return case when v_kept then 'kept' else 'done' end;
end;
$$;

revoke all on function public.sheet_field_text(public.sheet_field_kind, jsonb),
  public.sheet_field_snapshot(public.sheet_fields), public.sheet_field_to_change(uuid),
  public.sheet_field_in_use(public.sheet_fields, boolean), public.sheet_field_log(public.sheet_fields, text, jsonb)
  from public, anon, authenticated;
revoke all on function public.convert_sheet_field(uuid, public.sheet_field_kind, boolean),
  public.move_sheet_field(uuid, uuid), public.sheet_field_to_notes(uuid), public.get_sheet_field_changes(uuid),
  public.undo_sheet_field_change(uuid, boolean) from public, anon;
grant execute on function public.convert_sheet_field(uuid, public.sheet_field_kind, boolean),
  public.move_sheet_field(uuid, uuid), public.sheet_field_to_notes(uuid), public.get_sheet_field_changes(uuid),
  public.undo_sheet_field_change(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Restaurar: la tabla nueva vuelve con el mundo
-- ---------------------------------------------------------------------------
-- La lista vive en restore_world_tables() (20261231190000, T9). Si esa migración todavía no está, no hay nada que
-- cambiar. Es la de 20261231234000 con esta tabla al final; conserva sus permisos (nadie la ejecuta desde afuera).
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
    'live_combats', 'roulette_skills', 'roulette_states', 'sheet_todos', 'sheet_gm_notes',
    'sheet_field_changes']);
$$
  $sql$;
end;
$do$;


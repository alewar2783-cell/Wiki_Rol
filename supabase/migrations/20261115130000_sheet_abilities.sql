-- Fichas modulares, parte 4 (Habilidades): las habilidades de una ficha.
--
-- Hechizos, técnicas, pasivas y competencias son la misma cosa con distintos datos. Nadie lee ni escribe la
-- tabla directamente: las funciones bloquean la ficha y la lectura filtra según quien mira. Una habilidad
-- oculta por el GM no le llega nunca al jugador.

-- El módulo «habilidades» tiene su propio grupo, y la ficha puede sumar categorías a las del molde
alter table public.sheet_modules drop constraint sheet_modules_group_check;
alter table public.sheet_modules add constraint sheet_modules_group_check
  check ("group" in ('hud', 'trasfondo', 'stats', 'inventario', 'habilidades'));

alter table public.character_sheets
  add column extra_ability_categories text[] not null default '{}'
    check (cardinality(extra_ability_categories) <= 40);

-- ---------------------------------------------------------------------------
-- La tabla
-- ---------------------------------------------------------------------------
create table public.sheet_abilities (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null,
  sheet_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  -- Texto y no una referencia: borrar una categoría del molde no rompe una habilidad
  category text check (char_length(category) between 1 and 40),
  level integer check (level between 0 and 9999),
  range_text text check (char_length(range_text) <= 120),
  description text not null default '' check (char_length(description) <= 2000),
  page_id uuid references public.pages (id) on delete set null,
  -- Hasta 5: {kind: "resource", key, amount} o {kind: "item", itemId, amount}
  costs jsonb not null default '[]' check (jsonb_typeof(costs) = 'array' and jsonb_array_length(costs) <= 5),
  uses_max integer check (uses_max between 1 and 9999),
  uses_current integer check (uses_current between 0 and 9999),
  recovery text not null default 'manual' check (recovery in ('rest', 'round', 'manual')),
  -- El interruptor de las pasivas
  is_active boolean not null default true,
  starred boolean not null default false,
  is_hidden boolean not null default false,
  notify text not null default 'all' check (notify in ('all', 'gm')),
  -- El efecto temporal que crea al usarla
  use_name text check (char_length(use_name) between 1 and 80),
  use_kind text check (use_kind in ('rounds', 'rest')),
  use_rounds integer check (use_rounds between 0 and 9999),
  use_mode text not null default 'renew' check (use_mode in ('renew', 'stack', 'accumulate')),
  catalog_ability_id uuid,
  position text not null default 'a0',
  deleted_at timestamptz,
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  foreign key (sheet_id, world_id) references public.character_sheets (id, world_id) on delete cascade,
  constraint sheet_abilities_uses check ((uses_max is null) = (uses_current is null)
                                         and (uses_current is null or uses_current <= uses_max)),
  constraint sheet_abilities_use_effect check (
    (use_kind = 'rounds' and use_rounds is not null)
    or (use_kind is null and use_rounds is null)
    or (use_kind = 'rest' and use_rounds is null))
);
create index sheet_abilities_sheet_idx on public.sheet_abilities (sheet_id);
create index sheet_abilities_world_idx on public.sheet_abilities (world_id);

alter table public.sheet_abilities enable row level security;
revoke all on public.sheet_abilities from anon, authenticated;

create trigger sheet_abilities_audit after insert or update or delete on public.sheet_abilities
  for each row execute function public.audit_row();

-- Avisa a quien mira la ficha (sin datos)
create function public.sheet_abilities_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sheet_events (world_id, page_id)
  select s.world_id, s.page_id from public.character_sheets s
  where s.id = case when tg_op = 'DELETE' then old.sheet_id else new.sheet_id end;
  return null;
end;
$$;
create trigger sheet_abilities_notify after insert or update or delete on public.sheet_abilities
  for each row execute function public.sheet_abilities_notify();
revoke execute on function public.sheet_abilities_notify() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reglas que comparten las escrituras
-- ---------------------------------------------------------------------------

-- ¿Un compañero ve la lista de habilidades de esta ficha? Lo decide el módulo «habilidades»
create function public.sheet_abilities_public(p_sheet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.sheet_modules m
                 where m.sheet_id = p_sheet_id and m.key = 'habilidades' and m.is_public and m.archived_at is null);
$$;

-- La habilidad, con la ficha ya bloqueada: lo que se decide después ve el estado final.
-- Una habilidad que el GM ocultó no existe para el dueño.
create function public.sheet_ability_lock(p_id uuid)
returns public.sheet_abilities
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet uuid;
  v_ability public.sheet_abilities;
begin
  select sheet_id into v_sheet from public.sheet_abilities where id = p_id;
  if v_sheet is null then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  perform public.sheet_item_assert_writer(v_sheet);
  perform 1 from public.character_sheets where id = v_sheet for update;
  select * into v_ability from public.sheet_abilities where id = p_id;
  if v_ability.is_hidden and public.sheet_viewer(v_sheet) <> 'gm' then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  return v_ability;
end;
$$;

create function public.sheet_ability_assert_live(p_ability public.sheet_abilities)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_ability.deleted_at is not null then
    raise exception 'ability_gone' using hint = 'Esa habilidad ya no está.';
  end if;
end;
$$;

-- La forma de los costos: hasta 5, cada uno {kind, key|itemId, amount} sin nada más
create function public.sheet_ability_costs_shape_is_valid(p_costs jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_cost jsonb;
  v_amount numeric;
begin
  if jsonb_typeof(p_costs) <> 'array' or jsonb_array_length(p_costs) > 5 then
    return false;
  end if;
  for v_cost in select * from jsonb_array_elements(p_costs) loop
    if jsonb_typeof(v_cost) <> 'object' or jsonb_typeof(v_cost -> 'amount') <> 'number' then
      return false;
    end if;
    v_amount := (v_cost ->> 'amount')::numeric;
    if v_amount <> trunc(v_amount) or v_amount not between 1 and 1000000 then
      return false;
    end if;
    if v_cost ->> 'kind' = 'resource' then
      if exists (select 1 from jsonb_object_keys(v_cost) as k where k not in ('kind', 'key', 'amount'))
         or coalesce(v_cost ->> 'key', '') !~ '^[a-z0-9_]{1,40}$' then
        return false;
      end if;
    elsif v_cost ->> 'kind' = 'item' then
      if exists (select 1 from jsonb_object_keys(v_cost) as k where k not in ('kind', 'itemId', 'amount'))
         or coalesce(v_cost ->> 'itemId', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        return false;
      end if;
    else
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Los costos apuntan a algo que existe en esta ficha: un recurso (que quien edita puede ver) o un objeto vivo
create function public.sheet_ability_costs_are_valid(p_sheet_id uuid, p_costs jsonb, p_is_gm boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cost jsonb;
begin
  if not public.sheet_ability_costs_shape_is_valid(p_costs) then
    return false;
  end if;
  for v_cost in select * from jsonb_array_elements(p_costs) loop
    if v_cost ->> 'kind' = 'resource' then
      if not exists (select 1 from public.sheet_fields f
                     where f.sheet_id = p_sheet_id and f.key = v_cost ->> 'key' and f.kind = 'resource'
                       and f.archived_at is null and (p_is_gm or not f.is_hidden)) then
        return false;
      end if;
    elsif not exists (select 1 from public.sheet_items i
                      where i.id = (v_cost ->> 'itemId')::uuid and i.sheet_id = p_sheet_id
                        and i.deleted_at is null and i.pending_to_sheet_id is null) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- La forma de un cambio: las claves que se admiten y sus límites
create function public.sheet_ability_patch_is_valid(p_patch jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_key text;
  v_value jsonb;
  v_number numeric;
begin
  if jsonb_typeof(p_patch) is distinct from 'object' then
    return false;
  end if;
  for v_key, v_value in select * from jsonb_each(p_patch) loop
    case v_key
      when 'name' then
        if jsonb_typeof(v_value) <> 'string' or char_length(btrim(v_value #>> '{}')) not between 1 and 120 then
          return false;
        end if;
      when 'category' then
        if jsonb_typeof(v_value) <> 'null'
           and (jsonb_typeof(v_value) <> 'string' or char_length(btrim(v_value #>> '{}')) not between 1 and 40) then
          return false;
        end if;
      when 'rangeText' then
        if jsonb_typeof(v_value) not in ('string', 'null') or char_length(v_value #>> '{}') > 120 then
          return false;
        end if;
      when 'description' then
        if jsonb_typeof(v_value) <> 'string' or char_length(v_value #>> '{}') > 2000 then
          return false;
        end if;
      when 'useName' then
        if jsonb_typeof(v_value) not in ('string', 'null') then
          return false;
        end if;
        if jsonb_typeof(v_value) = 'string' and char_length(btrim(v_value #>> '{}')) not between 1 and 80 then
          return false;
        end if;
      when 'level', 'usesMax', 'usesCurrent', 'useRounds' then
        if jsonb_typeof(v_value) = 'null' then
          if v_key = 'usesCurrent' then
            return false;
          end if;
          continue;
        end if;
        if jsonb_typeof(v_value) <> 'number' then
          return false;
        end if;
        v_number := (v_value #>> '{}')::numeric;
        if v_number <> trunc(v_number)
           or v_number < (case v_key when 'usesMax' then 1 else 0 end) or v_number > 9999 then
          return false;
        end if;
      when 'costs' then
        if not public.sheet_ability_costs_shape_is_valid(v_value) then
          return false;
        end if;
      when 'recovery' then
        if jsonb_typeof(v_value) <> 'string' or (v_value #>> '{}') not in ('rest', 'round', 'manual') then
          return false;
        end if;
      when 'notify' then
        if jsonb_typeof(v_value) <> 'string' or (v_value #>> '{}') not in ('all', 'gm') then
          return false;
        end if;
      when 'useKind' then
        if jsonb_typeof(v_value) <> 'null'
           and (jsonb_typeof(v_value) <> 'string' or (v_value #>> '{}') not in ('rounds', 'rest')) then
          return false;
        end if;
      when 'useMode' then
        if jsonb_typeof(v_value) <> 'string' or (v_value #>> '{}') not in ('renew', 'stack', 'accumulate') then
          return false;
        end if;
      when 'isActive', 'starred' then
        if jsonb_typeof(v_value) <> 'boolean' then
          return false;
        end if;
      when 'position' then
        if jsonb_typeof(v_value) <> 'string' or char_length(v_value #>> '{}') not between 1 and 200 then
          return false;
        end if;
      else
        return false;
    end case;
  end loop;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Escrituras
-- ---------------------------------------------------------------------------
create function public.create_sheet_ability(p_sheet_id uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  if not public.sheet_ability_patch_is_valid(jsonb_build_object('name', p_name)) then
    raise exception 'Ese nombre no es válido' using errcode = '22023';
  end if;
  perform 1 from public.character_sheets where id = p_sheet_id for update;
  perform public.sheet_touch_session(p_sheet_id);
  insert into public.sheet_abilities (world_id, sheet_id, name, position)
  select s.world_id, s.id, btrim(p_name),
         coalesce((select max(a.position) || 'V' from public.sheet_abilities a where a.sheet_id = s.id), 'a0')
  from public.character_sheets s where s.id = p_sheet_id
  returning id into v_id;
  return v_id;
end;
$$;

create function public.update_sheet_ability(p_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.sheet_abilities := public.sheet_ability_lock(p_id);
  v_is_gm boolean;
  v_uses_max integer;
  v_uses_current integer;
  v_kind text;
  v_rounds integer;
begin
  perform public.sheet_ability_assert_live(v_a);
  if not public.sheet_ability_patch_is_valid(p_patch) then
    raise exception 'Esos datos no son válidos para una habilidad' using errcode = '22023';
  end if;
  v_is_gm := public.sheet_viewer(v_a.sheet_id) = 'gm';
  if p_patch ? 'costs' and not public.sheet_ability_costs_are_valid(v_a.sheet_id, p_patch -> 'costs', v_is_gm) then
    raise exception 'Esos costos no son válidos para esta ficha' using errcode = '22023';
  end if;

  -- Usos propios: siempre los dos juntos; sin máximo no hay usos
  v_uses_max := case when p_patch ? 'usesMax' then (p_patch ->> 'usesMax')::integer else v_a.uses_max end;
  v_uses_current := case
    when v_uses_max is null then null
    when p_patch ? 'usesCurrent' then (p_patch ->> 'usesCurrent')::integer
    when v_a.uses_current is null then v_uses_max
    else least(v_a.uses_current, v_uses_max) end;
  if v_uses_current > v_uses_max or (p_patch ? 'usesCurrent' and v_uses_max is null) then
    raise exception 'Los usos no son válidos' using errcode = '22023';
  end if;
  -- Efecto al usar: «hasta descansar» y sin efecto no llevan rondas
  v_kind := case when p_patch ? 'useKind' then p_patch ->> 'useKind' else v_a.use_kind end;
  v_rounds := case when p_patch ? 'useRounds' then (p_patch ->> 'useRounds')::integer else v_a.use_rounds end;
  v_rounds := case v_kind when 'rounds' then coalesce(v_rounds, 1) else null end;

  perform public.sheet_touch_session(v_a.sheet_id);
  update public.sheet_abilities
  set name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else name end,
      category = case when p_patch ? 'category' then btrim(p_patch ->> 'category') else category end,
      level = case when p_patch ? 'level' then (p_patch ->> 'level')::integer else level end,
      range_text = case when p_patch ? 'rangeText' then p_patch ->> 'rangeText' else range_text end,
      description = case when p_patch ? 'description' then p_patch ->> 'description' else description end,
      costs = case when p_patch ? 'costs' then p_patch -> 'costs' else costs end,
      uses_max = v_uses_max,
      uses_current = v_uses_current,
      recovery = case when p_patch ? 'recovery' then p_patch ->> 'recovery' else recovery end,
      is_active = case when p_patch ? 'isActive' then (p_patch ->> 'isActive')::boolean else is_active end,
      starred = case when p_patch ? 'starred' then (p_patch ->> 'starred')::boolean else starred end,
      notify = case when p_patch ? 'notify' then p_patch ->> 'notify' else notify end,
      use_name = case when p_patch ? 'useName' then btrim(p_patch ->> 'useName') else use_name end,
      use_kind = v_kind,
      use_rounds = v_rounds,
      use_mode = case when p_patch ? 'useMode' then p_patch ->> 'useMode' else use_mode end,
      position = case when p_patch ? 'position' then p_patch ->> 'position' else position end,
      updated_by = (select auth.uid()),
      updated_at = now()
  where id = p_id;
end;
$$;

create function public.delete_sheet_ability(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.sheet_abilities := public.sheet_ability_lock(p_id);
begin
  perform public.sheet_ability_assert_live(v_a);
  perform public.sheet_touch_session(v_a.sheet_id);
  update public.sheet_abilities
  set deleted_at = now(), updated_by = (select auth.uid()), updated_at = now()
  where id = p_id;
end;
$$;

create function public.restore_sheet_ability(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.sheet_abilities := public.sheet_ability_lock(p_id);
begin
  if v_a.deleted_at is null then
    raise exception 'ability_not_deleted' using hint = 'Esa habilidad no está borrada.';
  end if;
  perform public.sheet_touch_session(v_a.sheet_id);
  update public.sheet_abilities
  set deleted_at = null, updated_by = (select auth.uid()), updated_at = now()
  where id = p_id;
end;
$$;

-- Ocultar a una habilidad del jugador es del GM
create function public.set_sheet_ability_hidden(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.sheet_abilities := public.sheet_ability_lock(p_id);
begin
  if public.sheet_viewer(v_a.sheet_id) <> 'gm' then
    raise exception 'Solo el GM oculta una habilidad' using errcode = '42501';
  end if;
  perform public.sheet_ability_assert_live(v_a);
  perform public.sheet_touch_session(v_a.sheet_id);
  update public.sheet_abilities
  set is_hidden = coalesce(p_hidden, false), updated_by = (select auth.uid()), updated_at = now()
  where id = p_id;
end;
$$;

-- La ficha suma una categoría a las del molde (hasta 40)
create function public.add_sheet_ability_category(p_sheet_id uuid, p_category text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_category, ''));
  v_sheet public.character_sheets;
  v_template jsonb;
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  if char_length(v_name) not between 1 and 40 then
    raise exception 'La categoría debe tener entre 1 y 40 letras' using errcode = '22023';
  end if;
  select * into v_sheet from public.character_sheets where id = p_sheet_id for update;
  select t.definition -> 'abilityOptions' -> 'categories' into v_template
  from public.sheet_templates t where t.id = v_sheet.template_id;
  if v_name = any (v_sheet.extra_ability_categories)
     or coalesce(v_template, '[]'::jsonb) ? v_name then
    return;
  end if;
  if cardinality(v_sheet.extra_ability_categories) >= 40 then
    raise exception 'Ya hay demasiadas categorías' using errcode = '22023';
  end if;
  perform public.sheet_touch_session(p_sheet_id);
  update public.character_sheets
  set extra_ability_categories = array_append(extra_ability_categories, v_name)
  where id = p_sheet_id;
  perform public.sheet_notify(p_sheet_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Leer: lo que quien mira puede ver, listo para dibujar
-- ---------------------------------------------------------------------------

-- Ganchos que las tareas siguientes reemplazan (política del mundo y último uso deshacible)
create function public.sheet_ability_policy(p_world_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$ select 'warn'::text; $$;

create function public.sheet_ability_last_use(p_sheet_id uuid, p_viewer text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$ select null::jsonb; $$;

-- Un compañero recibe solo el resumen; el dueño y el GM, todo. Los renglones de efecto llegan después.
create function public.sheet_ability_json(p_ability public.sheet_abilities, p_viewer text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_viewer = 'mate' then
    jsonb_build_object('id', p_ability.id, 'name', p_ability.name, 'category', p_ability.category,
                       'level', p_ability.level, 'rangeText', p_ability.range_text,
                       'description', p_ability.description)
  else
    jsonb_build_object('id', p_ability.id, 'name', p_ability.name, 'category', p_ability.category,
                       'level', p_ability.level, 'rangeText', p_ability.range_text,
                       'description', p_ability.description, 'pageId', p_ability.page_id,
                       'costs', p_ability.costs, 'usesMax', p_ability.uses_max,
                       'usesCurrent', p_ability.uses_current, 'recovery', p_ability.recovery,
                       'isActive', p_ability.is_active, 'starred', p_ability.starred,
                       'isHidden', p_ability.is_hidden, 'notify', p_ability.notify,
                       'useName', p_ability.use_name, 'useKind', p_ability.use_kind,
                       'useRounds', p_ability.use_rounds, 'useMode', p_ability.use_mode,
                       'catalogAbilityId', p_ability.catalog_ability_id, 'position', p_ability.position,
                       'passiveLines', '[]'::jsonb, 'useLines', '[]'::jsonb)
  end;
$$;

create function public.get_sheet_abilities(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id, p_as_participation);
  v_mate boolean := v_viewer = 'mate';
  v_sheet public.character_sheets;
  v_categories jsonb;
begin
  if v_viewer is null or (v_mate and not public.sheet_abilities_public(p_sheet_id)) then
    return null;
  end if;
  select * into v_sheet from public.character_sheets where id = p_sheet_id;
  -- Los moldes son del GM: las categorías le llegan a quien edita por acá
  select t.definition -> 'abilityOptions' -> 'categories' into v_categories
  from public.sheet_templates t where t.id = v_sheet.template_id and not v_mate;

  return jsonb_build_object(
    'abilities', coalesce((
      select jsonb_agg(public.sheet_ability_json(a, v_viewer) order by a.position, a.id)
      from public.sheet_abilities a
      where a.sheet_id = p_sheet_id and a.deleted_at is null and (v_viewer = 'gm' or not a.is_hidden)), '[]'),
    'deleted', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(public.sheet_ability_json(a, v_viewer) order by a.deleted_at desc, a.id)
      from public.sheet_abilities a
      where a.sheet_id = p_sheet_id and a.deleted_at is not null and (v_viewer = 'gm' or not a.is_hidden)), '[]') end,
    'categories', case when v_mate then '[]'::jsonb else coalesce(v_categories, '[]') end,
    'extraCategories', case when v_mate then '[]'::jsonb else to_jsonb(v_sheet.extra_ability_categories) end,
    'policy', public.sheet_ability_policy(v_sheet.world_id),
    'lastUse', public.sheet_ability_last_use(p_sheet_id, v_viewer));
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
revoke all on function public.sheet_abilities_public(uuid), public.sheet_ability_lock(uuid),
  public.sheet_ability_assert_live(public.sheet_abilities), public.sheet_ability_costs_shape_is_valid(jsonb),
  public.sheet_ability_costs_are_valid(uuid, jsonb, boolean), public.sheet_ability_patch_is_valid(jsonb),
  public.sheet_ability_policy(uuid), public.sheet_ability_last_use(uuid, text),
  public.sheet_ability_json(public.sheet_abilities, text) from public, anon, authenticated;
revoke all on function public.create_sheet_ability(uuid, text), public.update_sheet_ability(uuid, jsonb),
  public.delete_sheet_ability(uuid), public.restore_sheet_ability(uuid),
  public.set_sheet_ability_hidden(uuid, boolean), public.add_sheet_ability_category(uuid, text),
  public.get_sheet_abilities(uuid, uuid) from public, anon;
grant execute on function public.create_sheet_ability(uuid, text), public.update_sheet_ability(uuid, jsonb),
  public.delete_sheet_ability(uuid), public.restore_sheet_ability(uuid),
  public.set_sheet_ability_hidden(uuid, boolean), public.add_sheet_ability_category(uuid, text),
  public.get_sheet_abilities(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- La forma del molde, ahora con las categorías de las habilidades y los recursos en negativo
-- ---------------------------------------------------------------------------

create or replace function public.sheet_definition_is_valid(p_definition jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_module jsonb;
  v_field jsonb;
  v_list text;
  v_keys text[] := '{}';
  v_module_keys text[] := '{}';
  v_identity boolean := false;
  v_inventory boolean;
  v_number numeric;
  v_key_pattern constant text := '^[a-z0-9_]{1,40}$';
begin
  if jsonb_typeof(p_definition) <> 'object' or jsonb_typeof(p_definition -> 'modules') <> 'array' then
    return false;
  end if;
  if p_definition ? 'itemOptions' then
    if jsonb_typeof(p_definition -> 'itemOptions') <> 'object' then
      return false;
    end if;
    foreach v_list in array array['types', 'rarities'] loop
      if jsonb_typeof(p_definition -> 'itemOptions' -> v_list) <> 'array'
         or jsonb_array_length(p_definition -> 'itemOptions' -> v_list) > 40
         or exists (select 1 from jsonb_array_elements(p_definition -> 'itemOptions' -> v_list) as o
                    where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 60) then
        return false;
      end if;
    end loop;
  end if;
  -- Las categorías de las habilidades: hasta 40, de 1 a 40 letras, sin repetir
  if p_definition ? 'abilityOptions' then
    if jsonb_typeof(p_definition -> 'abilityOptions') <> 'object'
       or exists (select 1 from jsonb_object_keys(p_definition -> 'abilityOptions') as k where k <> 'categories')
       or jsonb_typeof(p_definition -> 'abilityOptions' -> 'categories') <> 'array'
       or jsonb_array_length(p_definition -> 'abilityOptions' -> 'categories') > 40
       or exists (select 1 from jsonb_array_elements(p_definition -> 'abilityOptions' -> 'categories') as o
                  where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 40)
       or (select count(distinct btrim(o #>> '{}')) from jsonb_array_elements(p_definition -> 'abilityOptions' -> 'categories') as o)
          <> jsonb_array_length(p_definition -> 'abilityOptions' -> 'categories') then
      return false;
    end if;
  end if;
  for v_module in select * from jsonb_array_elements(p_definition -> 'modules') loop
    if jsonb_typeof(v_module) <> 'object'
       or coalesce(v_module ->> 'key', '') !~ v_key_pattern
       or v_module ->> 'key' = any (v_module_keys)
       or char_length(btrim(coalesce(v_module ->> 'label', ''))) not between 1 and 120
       or coalesce(v_module ->> 'group', '') not in ('hud', 'trasfondo', 'stats', 'inventario', 'habilidades')
       or jsonb_typeof(v_module -> 'fields') <> 'array' then
      return false;
    end if;
    v_inventory := v_module ->> 'group' = 'inventario';
    if v_module ->> 'key' = 'objetos'
       and (not v_inventory or jsonb_array_length(v_module -> 'fields') > 0) then
      return false;
    end if;
    if v_module ->> 'key' = 'habilidades'
       and (v_module ->> 'group' <> 'habilidades' or jsonb_array_length(v_module -> 'fields') > 0) then
      return false;
    end if;
    v_module_keys := v_module_keys || (v_module ->> 'key');
    if v_module ->> 'key' = 'identidad' and coalesce((v_module ->> 'enabled')::boolean, true) then
      v_identity := true;
    end if;
    for v_field in select * from jsonb_array_elements(v_module -> 'fields') loop
      if jsonb_typeof(v_field) <> 'object'
         or coalesce(v_field ->> 'key', '') !~ v_key_pattern
         or v_field ->> 'key' = any (v_keys)
         or char_length(btrim(coalesce(v_field ->> 'label', ''))) not between 1 and 120
         or coalesce(v_field ->> 'kind', '') not in
            ('number', 'dice', 'text', 'checkbox', 'resource', 'training', 'status', 'slot')
         or char_length(coalesce(v_field ->> 'formula', '')) > 500 then
        return false;
      end if;
      if v_field ->> 'kind' = 'resource'
         and coalesce(v_field -> 'config' ->> 'display', '') not in ('bar', 'pips', 'counter') then
        return false;
      end if;
      -- Un recurso puede quedar en negativo; otro tipo de campo no
      if v_field -> 'config' ? 'negative'
         and (v_field ->> 'kind' <> 'resource' or jsonb_typeof(v_field -> 'config' -> 'negative') <> 'boolean') then
        return false;
      end if;
      -- Los efectos de un estado; en otro tipo de campo no se admiten
      if v_field -> 'config' ? 'effects'
         and (v_field ->> 'kind' <> 'status' or not public.status_effects_are_valid(v_field -> 'config' -> 'effects')) then
        return false;
      end if;
      -- Un espacio: solo en inventario, con su cantidad
      if v_field ->> 'kind' = 'slot' then
        if not v_inventory or v_field ? 'formula' then
          return false;
        end if;
        if v_field -> 'default' ? 'capacity' then
          if jsonb_typeof(v_field -> 'default' -> 'capacity') <> 'number' then
            return false;
          end if;
          v_number := (v_field -> 'default' ->> 'capacity')::numeric;
          if v_number <> trunc(v_number) or v_number not between 0 and 999 then
            return false;
          end if;
        end if;
      end if;
      -- Una moneda: un número de inventario con su valor, sin fórmula
      if v_field -> 'config' ? 'coin_value' then
        if not v_inventory or v_field ->> 'kind' <> 'number' or v_field ? 'formula'
           or jsonb_typeof(v_field -> 'config' -> 'coin_value') <> 'number' then
          return false;
        end if;
        v_number := (v_field -> 'config' ->> 'coin_value')::numeric;
        if v_number <> trunc(v_number) or v_number not between 1 and 1000000000000 then
          return false;
        end if;
      end if;
      v_keys := v_keys || (v_field ->> 'key');
    end loop;
  end loop;
  return v_identity;
exception when invalid_text_representation then
  -- "enabled" no era un booleano
  return false;
end;
$$;

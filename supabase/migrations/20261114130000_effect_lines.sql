-- Fichas modulares, parte 3 (Efectos): los renglones.
--
-- Un renglón es un efecto: «FUE, sumar, 2». Pertenece a un objeto de una ficha, a un objeto del catálogo, a
-- un estado de una ficha o a un efecto temporal. El resultado no se guarda: la app lo calcula al mostrar.
-- Nadie lee ni escribe las tablas directamente: la lectura filtra por quien mira (get_sheet_effects) y la
-- escritura valida (set_effect_lines). Lo oculto nunca llega a quien no debe.

-- Claves que las referencias compuestas necesitan (todo cuelga del mismo mundo)
alter table public.sheet_items add constraint sheet_items_id_world_key unique (id, world_id);
alter table public.world_items add constraint world_items_id_world_key unique (id, world_id);
alter table public.sheet_fields add constraint sheet_fields_id_world_key unique (id, world_id);

-- ---------------------------------------------------------------------------
-- Efectos temporales (sus funciones llegan en la tabla siguiente; el renglón los referencia)
-- ---------------------------------------------------------------------------
create table public.sheet_temp_effects (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null,
  sheet_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  duration_kind text not null check (duration_kind in ('rounds', 'rest')),
  rounds_left integer,
  is_active boolean not null default true,
  position text not null default 'a0',
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  foreign key (sheet_id, world_id) references public.character_sheets (id, world_id) on delete cascade,
  -- Con rondas lleva cuántas le quedan; «hasta descansar» no lleva
  constraint sheet_temp_effects_rounds check (
    (duration_kind = 'rounds' and rounds_left between 0 and 9999)
    or (duration_kind = 'rest' and rounds_left is null))
);
create index sheet_temp_effects_sheet_idx on public.sheet_temp_effects (sheet_id);

-- ---------------------------------------------------------------------------
-- Renglones
-- ---------------------------------------------------------------------------
create table public.effect_lines (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null,
  -- Exactamente una de las cuatro: de dónde viene el renglón
  item_id uuid,
  catalog_item_id uuid,
  field_id uuid,
  temp_id uuid,
  -- Texto y no una referencia: borrar o renombrar un campo o un paso no pierde el renglón
  target text not null check (char_length(target) between 1 and 60),
  step text not null check (char_length(step) between 1 and 30),
  value numeric not null check (value between -1000000 and 1000000),
  is_hidden boolean not null default false,
  position text not null default 'a0',
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint effect_lines_one_source check (num_nonnulls(item_id, catalog_item_id, field_id, temp_id) = 1),
  foreign key (item_id, world_id) references public.sheet_items (id, world_id) on delete cascade,
  foreign key (catalog_item_id, world_id) references public.world_items (id, world_id) on delete cascade,
  foreign key (field_id, world_id) references public.sheet_fields (id, world_id) on delete cascade,
  foreign key (temp_id, world_id) references public.sheet_temp_effects (id, world_id) on delete cascade
);
create index effect_lines_item_idx on public.effect_lines (item_id) where item_id is not null;
create index effect_lines_catalog_idx on public.effect_lines (catalog_item_id) where catalog_item_id is not null;
create index effect_lines_field_idx on public.effect_lines (field_id) where field_id is not null;
create index effect_lines_temp_idx on public.effect_lines (temp_id) where temp_id is not null;

alter table public.effect_lines enable row level security;
alter table public.sheet_temp_effects enable row level security;
revoke all on public.effect_lines, public.sheet_temp_effects from anon, authenticated;

create trigger effect_lines_audit after insert or update or delete on public.effect_lines
  for each row execute function public.audit_row();
create trigger sheet_temp_effects_audit after insert or update or delete on public.sheet_temp_effects
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Tiempo real: el aviso sin datos de siempre, a la ficha a la que pertenece
-- ---------------------------------------------------------------------------
create function public.effect_line_sheet(p_item uuid, p_field uuid, p_temp uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select i.sheet_id from public.sheet_items i where i.id = p_item),
                  (select f.sheet_id from public.sheet_fields f where f.id = p_field),
                  (select t.sheet_id from public.sheet_temp_effects t where t.id = p_temp));
$$;

create function public.effect_lines_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sheet_events (world_id, page_id)
  select s.world_id, s.page_id from public.character_sheets s
  where s.id = public.effect_line_sheet(coalesce(new.item_id, old.item_id), coalesce(new.field_id, old.field_id),
                                        coalesce(new.temp_id, old.temp_id));
  return null;
end;
$$;
create trigger effect_lines_notify after insert or update or delete on public.effect_lines
  for each row execute function public.effect_lines_notify();

create function public.sheet_temp_effects_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sheet_events (world_id, page_id)
  select s.world_id, s.page_id from public.character_sheets s where s.id = coalesce(new.sheet_id, old.sheet_id);
  return null;
end;
$$;
create trigger sheet_temp_effects_notify after insert or update or delete on public.sheet_temp_effects
  for each row execute function public.sheet_temp_effects_notify();

revoke execute on function public.effect_line_sheet(uuid, uuid, uuid), public.effect_lines_notify(),
  public.sheet_temp_effects_notify() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reglas que comparten las lecturas y las escrituras
-- ---------------------------------------------------------------------------

-- ¿Qué puede cambiar un efecto en esta ficha? Un número (no una moneda), el máximo de un recurso o un dado.
-- Con p_visible_only, además, solo lo que quien pregunta puede ver (un campo oculto no existe para un jugador).
create function public.effect_target_is_valid(p_sheet_id uuid, p_target text, p_visible_only boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sheet_fields f
    join public.sheet_modules m on m.id = f.module_id
    where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
      and not (p_visible_only and f.is_hidden)
      and ((f.kind = 'number' and not (f.config ? 'coin_value') and f.key = p_target)
        or (f.kind = 'dice' and f.key = p_target)
        or (f.kind = 'resource' and f.key || '_max' = p_target)));
$$;

-- ¿Un campo oculto es el objetivo? Quien no ve ese campo no ve ni toca esos renglones.
create function public.effect_target_is_hidden(p_sheet_id uuid, p_target text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sheet_fields f
    where f.sheet_id = p_sheet_id and f.archived_at is null and f.is_hidden
      and ((f.kind in ('number', 'dice') and f.key = p_target)
        or (f.kind = 'resource' and f.key || '_max' = p_target)));
$$;

-- ¿Existe ese paso en la receta que rige la ficha (o el mundo, en el catálogo)?
create function public.effect_step_exists(p_world_id uuid, p_sheet_id uuid, p_step text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from jsonb_array_elements(coalesce(
      (select s.effect_recipe from public.character_sheets s where s.id = p_sheet_id),
      (select w.effect_recipe from public.worlds w where w.id = p_world_id)) -> 'steps') as step
    where step ->> 'key' = p_step);
$$;

-- La forma de la lista que llega: hasta 20 renglones con objetivo, paso y valor
create function public.effect_lines_shape_is_valid(p_lines jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_line jsonb;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) > 20 then
    return false;
  end if;
  for v_line in select * from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_line) is distinct from 'object'
       or coalesce(v_line ->> 'target', '') !~ '^[a-z0-9_]{1,60}$'
       or coalesce(v_line ->> 'step', '') !~ '^[a-z0-9_]{1,30}$'
       or jsonb_typeof(v_line -> 'value') is distinct from 'number'
       or (v_line ->> 'value')::numeric not between -1000000 and 1000000
       or (v_line ? 'hidden' and jsonb_typeof(v_line -> 'hidden') is distinct from 'boolean') then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- De dónde viene el renglón y si quien llama puede escribir ahí. Devuelve la ficha (nula en el catálogo)
-- y el mundo.
create function public.effect_assert_source(p_kind text, p_id uuid, out o_sheet uuid, out o_world uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items;
  v_field record;
  v_temp record;
begin
  if p_kind = 'item' then
    select * into v_item from public.sheet_items where id = p_id;
    if v_item.id is null then
      raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
    end if;
    perform public.sheet_item_assert_writer(v_item.sheet_id);
    perform public.sheet_item_assert_live(v_item);
    o_sheet := v_item.sheet_id;
    o_world := v_item.world_id;
  elsif p_kind = 'status' then
    select f.sheet_id, f.world_id, f.kind, f.archived_at, f.is_hidden into v_field
    from public.sheet_fields f where f.id = p_id;
    if v_field.sheet_id is null or v_field.kind <> 'status' or v_field.archived_at is not null then
      raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
    end if;
    perform public.sheet_item_assert_writer(v_field.sheet_id);
    -- Un estado que el GM te oculta no existe para ti
    if v_field.is_hidden and public.sheet_viewer(v_field.sheet_id) <> 'gm' then
      raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
    end if;
    o_sheet := v_field.sheet_id;
    o_world := v_field.world_id;
  elsif p_kind = 'temp' then
    select t.sheet_id, t.world_id into v_temp from public.sheet_temp_effects t where t.id = p_id;
    if v_temp.sheet_id is null then
      raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
    end if;
    perform public.sheet_item_assert_writer(v_temp.sheet_id);
    o_sheet := v_temp.sheet_id;
    o_world := v_temp.world_id;
  elsif p_kind = 'catalog' then
    select i.world_id into o_world from public.world_items i where i.id = p_id;
    perform public.catalog_assert_gm(o_world);
    o_sheet := null;
  else
    raise exception 'Ese origen no es válido' using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Escribir
-- ---------------------------------------------------------------------------

-- Reemplaza los renglones de un objeto, estado, temporal u objeto del catálogo. Un jugador reemplaza solo lo
-- que ve: lo oculto por el GM (y lo que apunta a un campo que no ve) se conserva tal cual.
create function public.set_effect_lines(p_source_kind text, p_source_id uuid, p_lines jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_src record;
  v_is_gm boolean;
  v_line jsonb;
begin
  select * into v_src from public.effect_assert_source(p_source_kind, p_source_id);
  if not public.effect_lines_shape_is_valid(p_lines) then
    raise exception 'Los efectos no son válidos' using errcode = '22023';
  end if;
  v_is_gm := v_src.o_world = any (public.my_gm_world_ids());

  for v_line in select * from jsonb_array_elements(p_lines) loop
    if v_src.o_sheet is not null
       and not public.effect_target_is_valid(v_src.o_sheet, v_line ->> 'target', not v_is_gm) then
      raise exception 'Ese número no se puede cambiar con un efecto' using errcode = '22023';
    end if;
    if not public.effect_step_exists(v_src.o_world, v_src.o_sheet, v_line ->> 'step') then
      raise exception 'Ese tipo de efecto no existe en la receta' using errcode = '22023';
    end if;
  end loop;

  delete from public.effect_lines l
  where (v_is_gm or (not l.is_hidden and not (v_src.o_sheet is not null
                                              and public.effect_target_is_hidden(v_src.o_sheet, l.target))))
    and ((p_source_kind = 'item' and l.item_id = p_source_id)
      or (p_source_kind = 'status' and l.field_id = p_source_id)
      or (p_source_kind = 'temp' and l.temp_id = p_source_id)
      or (p_source_kind = 'catalog' and l.catalog_item_id = p_source_id));

  insert into public.effect_lines (world_id, item_id, catalog_item_id, field_id, temp_id, target, step, value,
                                   is_hidden, position)
  select v_src.o_world,
         case when p_source_kind = 'item' then p_source_id end,
         case when p_source_kind = 'catalog' then p_source_id end,
         case when p_source_kind = 'status' then p_source_id end,
         case when p_source_kind = 'temp' then p_source_id end,
         t.line ->> 'target', t.line ->> 'step', (t.line ->> 'value')::numeric,
         -- Ocultar es del GM: lo que mande un jugador se ignora
         v_is_gm and coalesce((t.line ->> 'hidden')::boolean, false),
         public.sheet_position(t.n)
  from jsonb_array_elements(p_lines) with ordinality as t (line, n);

  if (select count(*) from public.effect_lines l
      where (p_source_kind = 'item' and l.item_id = p_source_id)
         or (p_source_kind = 'status' and l.field_id = p_source_id)
         or (p_source_kind = 'temp' and l.temp_id = p_source_id)
         or (p_source_kind = 'catalog' and l.catalog_item_id = p_source_id)) > 20 then
    raise exception 'Son demasiados efectos' using errcode = '22023';
  end if;
  if v_src.o_sheet is not null then
    perform public.sheet_touch_session(v_src.o_sheet);
  end if;
end;
$$;

-- Ocultar o mostrar un renglón (solo el GM, y nunca mirando como otro personaje)
create function public.set_effect_line_hidden(p_line_id uuid, p_hidden boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_line public.effect_lines;
begin
  select * into v_line from public.effect_lines where id = p_line_id;
  if v_line.id is null or not (v_line.world_id = any (public.my_gm_world_ids()))
     or public.view_as_participation(v_line.world_id) is not null then
    raise exception 'Solo el GM oculta o muestra un efecto' using errcode = '42501';
  end if;
  update public.effect_lines
  set is_hidden = coalesce(p_hidden, false), updated_by = (select auth.uid()), updated_at = now()
  where id = p_line_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Leer: la receta, los temporales y los renglones, filtrados por quien mira
-- ---------------------------------------------------------------------------
-- GM: todo, con su origen. Dueño: lo suyo con su origen; lo oculto por el GM llega anónimo (sin id ni
-- origen) y lo que apunta a un campo oculto no llega. Compañero: solo lo activo sobre campos de módulos
-- públicos, anónimo. Cada renglón lleva `active` para que la pantalla recalcule al instante.
create function public.get_sheet_effects(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id, p_as_participation);
  v_sheet record;
begin
  if v_viewer is null or (v_viewer = 'mate' and not public.sheet_has_public_module(p_sheet_id)) then
    return null;
  end if;
  select s.effect_recipe as own_recipe, w.effect_recipe as world_recipe into v_sheet
  from public.character_sheets s join public.worlds w on w.id = s.world_id
  where s.id = p_sheet_id;

  return jsonb_build_object(
    'recipe', coalesce(v_sheet.own_recipe, v_sheet.world_recipe),
    'ownRecipe', v_sheet.own_recipe is not null,
    'lines', coalesce((
      with sources as (
        select 'item'::text as kind, i.id as source_id, i.name as source_name, i.equipped as source_on,
               false as source_hidden, l.id as line_id, l.target, l.step, l.value, l.is_hidden, l.position
        from public.effect_lines l join public.sheet_items i on i.id = l.item_id
        where i.sheet_id = p_sheet_id and i.deleted_at is null and i.pending_to_sheet_id is null
        union all
        select 'status', f.id, f.label, coalesce((f.value ->> 'on')::boolean, false), f.is_hidden,
               l.id, l.target, l.step, l.value, l.is_hidden, l.position
        from public.effect_lines l
        join public.sheet_fields f on f.id = l.field_id
        join public.sheet_modules m on m.id = f.module_id
        where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
        union all
        select 'temp', t.id, t.name, t.is_active, false, l.id, l.target, l.step, l.value, l.is_hidden, l.position
        from public.effect_lines l join public.sheet_temp_effects t on t.id = l.temp_id
        where t.sheet_id = p_sheet_id
        union all
        -- Los efectos de un estado oculto viajan en su configuración, que el dueño no recibe: llegan aparte
        select 'status', f.id, f.label, coalesce((f.value ->> 'on')::boolean, false), true,
               null::uuid, e ->> 'target', e ->> 'step', (e ->> 'value')::numeric, true, f.position
        from public.sheet_fields f
        join public.sheet_modules m on m.id = f.module_id
        cross join lateral jsonb_array_elements(
          case when jsonb_typeof(f.config -> 'effects') = 'array' then f.config -> 'effects' else '[]'::jsonb end) e
        where v_viewer = 'owner' and f.sheet_id = p_sheet_id and f.kind = 'status' and f.is_hidden
          and f.archived_at is null and m.archived_at is null
      ), targets as (
        select t.target, bool_or(t.hidden) as hidden, bool_and(t.is_public) as is_public
        from (
          select f.key as target, f.is_hidden as hidden, m.is_public
          from public.sheet_fields f join public.sheet_modules m on m.id = f.module_id
          where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
            and f.kind in ('number', 'dice')
          union all
          select f.key || '_max', f.is_hidden, m.is_public
          from public.sheet_fields f join public.sheet_modules m on m.id = f.module_id
          where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
            and f.kind = 'resource'
        ) t
        group by t.target
      ), visible as (
        select s.*
        from sources s left join targets t on t.target = s.target
        where case v_viewer
                when 'gm' then s.kind is not null and s.line_id is not null
                when 'owner' then not coalesce(t.hidden, false)
                else s.source_on and t.target is not null and t.is_public and not t.hidden
              end
      )
      select jsonb_agg(
        case
          when v_viewer = 'gm' or (v_viewer = 'owner' and not (v.is_hidden or v.source_hidden)) then
            jsonb_build_object('id', v.line_id, 'sourceKind', v.kind, 'sourceId', v.source_id,
                               'sourceName', v.source_name, 'target', v.target, 'step', v.step,
                               'value', v.value, 'hidden', v.is_hidden, 'active', v.source_on)
          else
            jsonb_build_object('id', null::uuid, 'sourceKind', null::text, 'sourceId', null::uuid,
                               'sourceName', null::text, 'target', v.target, 'step', v.step,
                               'value', v.value, 'hidden', v_viewer <> 'mate', 'active', v.source_on)
        end
        order by v.position, v.line_id)
      from visible v), '[]'::jsonb),
    'temps', case when v_viewer = 'mate' then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'durationKind', t.duration_kind,
                                          'roundsLeft', t.rounds_left, 'isActive', t.is_active)
                       order by t.position, t.created_at)
      from public.sheet_temp_effects t where t.sheet_id = p_sheet_id), '[]'::jsonb) end);
end;
$$;

-- Los renglones de los objetos del catálogo: el GM todos; un jugador solo los no ocultos de lo público
create function public.get_catalog_effect_lines(p_world_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(x.item_id, x.lines), '{}'::jsonb)
  from (
    select l.catalog_item_id::text as item_id,
           jsonb_agg(jsonb_build_object('id', l.id, 'target', l.target, 'step', l.step, 'value', l.value,
                                        'hidden', l.is_hidden) order by l.position, l.id) as lines
    from public.effect_lines l
    join public.world_items i on i.id = l.catalog_item_id
    where l.world_id = p_world_id and p_world_id = any (public.my_world_ids())
      and (p_world_id = any (public.my_gm_world_ids()) or (i.is_public and not l.is_hidden))
    group by l.catalog_item_id
  ) x;
$$;

revoke execute on function public.effect_target_is_valid(uuid, text, boolean),
  public.effect_target_is_hidden(uuid, text), public.effect_step_exists(uuid, uuid, text),
  public.effect_lines_shape_is_valid(jsonb), public.effect_assert_source(text, uuid) from public, anon, authenticated;
revoke all on function public.set_effect_lines(text, uuid, jsonb), public.set_effect_line_hidden(uuid, boolean),
  public.get_sheet_effects(uuid, uuid), public.get_catalog_effect_lines(uuid) from public, anon;
grant execute on function public.set_effect_lines(text, uuid, jsonb), public.set_effect_line_hidden(uuid, boolean),
  public.get_sheet_effects(uuid, uuid), public.get_catalog_effect_lines(uuid) to authenticated;

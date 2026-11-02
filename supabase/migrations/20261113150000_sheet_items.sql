-- Inventario: los objetos de una ficha. Nadie escribe directo: las funciones bloquean la ficha,
-- así dos toques simultáneos no pasan el límite de un espacio.

create table public.sheet_items (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null,
  sheet_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  equipped boolean not null default false,
  quantity integer not null default 1 check (quantity between 0 and 1000000),
  uses integer check (uses between 0 and 1000000),
  types text[] not null default '{}',
  rarity text check (char_length(rarity) <= 60),
  -- Texto y no una referencia: cambiar las listas o el molde no rompe un objeto
  slot_key text check (char_length(slot_key) <= 40),
  slot_cost integer not null default 1 check (slot_cost between 1 and 99),
  description text not null default '' check (char_length(description) <= 2000),
  page_id uuid references public.pages (id) on delete set null,
  catalog_item_id uuid,
  pending_to_sheet_id uuid,
  split_from_item_id uuid references public.sheet_items (id) on delete set null,
  position text not null default 'a0',
  deleted_at timestamptz,
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (sheet_id, world_id) references public.character_sheets (id, world_id) on delete cascade,
  foreign key (pending_to_sheet_id, world_id) references public.character_sheets (id, world_id)
    on delete set null (pending_to_sheet_id)
);
create index sheet_items_sheet_idx on public.sheet_items (sheet_id);
create index sheet_items_pending_idx on public.sheet_items (pending_to_sheet_id);
create index sheet_items_world_idx on public.sheet_items (world_id);

create trigger sheet_items_audit after insert or update or delete on public.sheet_items
  for each row execute function public.audit_row();

-- Avisa a quien mira la ficha que lo tiene y a la que lo recibe
create function public.sheet_items_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sheet_events (world_id, page_id)
  select s.world_id, s.page_id from public.character_sheets s
  where s.id in (
    case when tg_op <> 'INSERT' then old.sheet_id end,
    case when tg_op <> 'INSERT' then old.pending_to_sheet_id end,
    case when tg_op <> 'DELETE' then new.sheet_id end,
    case when tg_op <> 'DELETE' then new.pending_to_sheet_id end);
  return null;
end;
$$;
create trigger sheet_items_notify after insert or update or delete on public.sheet_items
  for each row execute function public.sheet_items_notify();
revoke execute on function public.sheet_items_notify() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Quién lee
-- ---------------------------------------------------------------------------

-- ¿Un compañero ve los objetos de esta ficha? Lo decide el módulo "objetos"
create function public.sheet_objects_public(p_sheet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.sheet_modules m
                 where m.sheet_id = p_sheet_id and m.key = 'objetos' and m.is_public and m.archived_at is null);
$$;

create function public.sheet_items_readable(p_sheet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case public.sheet_viewer(p_sheet_id)
    when 'gm' then true
    when 'owner' then true
    when 'mate' then public.sheet_objects_public(p_sheet_id)
    else false
  end;
$$;

alter table public.sheet_items enable row level security;
create policy sheet_items_select on public.sheet_items for select to authenticated
  using (deleted_at is null and pending_to_sheet_id is null and public.sheet_items_readable(sheet_id));
revoke all on public.sheet_items from anon, authenticated;
grant select on public.sheet_items to authenticated;

-- ---------------------------------------------------------------------------
-- Reglas que comparten las escrituras
-- ---------------------------------------------------------------------------

-- Solo escriben el GM y el dueño, y nunca mientras el GM está en "Ver como…"
create function public.sheet_item_assert_writer(p_sheet_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id);
  v_world uuid;
begin
  select world_id into v_world from public.character_sheets where id = p_sheet_id;
  if v_viewer is null or v_viewer = 'mate' or public.view_as_participation(v_world) is not null then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
end;
$$;

-- El objeto, con la ficha ya bloqueada: lo que se decide después ve el estado final
create function public.sheet_item_lock(p_item_id uuid)
returns public.sheet_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet uuid;
  v_item public.sheet_items;
begin
  select sheet_id into v_sheet from public.sheet_items where id = p_item_id;
  if v_sheet is null then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  perform public.sheet_item_assert_writer(v_sheet);
  perform 1 from public.character_sheets where id = v_sheet for update;
  select * into v_item from public.sheet_items where id = p_item_id;
  return v_item;
end;
$$;

create function public.sheet_item_assert_live(p_item public.sheet_items)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_item.deleted_at is not null then
    raise exception 'item_gone' using hint = 'Ese objeto ya no está.';
  end if;
  if p_item.pending_to_sheet_id is not null then
    raise exception 'item_in_transit' using hint = 'Ese objeto va en camino.';
  end if;
end;
$$;

-- Si no entra, responde slot_full. Un espacio que no existe o está archivado no tiene límite.
create function public.sheet_item_assert_fits(p_item public.sheet_items, p_slot_key text, p_slot_cost integer)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_slot record;
  v_used bigint;
begin
  if p_slot_key is null then
    return;
  end if;
  select f.label, coalesce((f.value ->> 'capacity')::integer, 0) as capacity into v_slot
  from public.sheet_fields f
  join public.sheet_modules m on m.id = f.module_id
  where f.sheet_id = p_item.sheet_id and f.key = p_slot_key and f.kind = 'slot'
    and f.archived_at is null and m.archived_at is null;
  if not found then
    return;
  end if;
  select coalesce(sum(i.slot_cost), 0) into v_used
  from public.sheet_items i
  where i.sheet_id = p_item.sheet_id and i.slot_key = p_slot_key and i.id <> p_item.id
    and i.equipped and i.deleted_at is null and i.pending_to_sheet_id is null;
  if v_used + p_slot_cost > v_slot.capacity then
    raise exception 'slot_full'
      using hint = format('%s está lleno (%s/%s).', v_slot.label, v_used, v_slot.capacity);
  end if;
end;
$$;

-- Lo que se puede cambiar de un objeto. El catálogo usa lo mismo.
create function public.sheet_item_patch_is_valid(p_patch jsonb)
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
      when 'quantity', 'uses', 'slot_cost' then
        if v_key = 'uses' and jsonb_typeof(v_value) = 'null' then
          continue;
        end if;
        if jsonb_typeof(v_value) <> 'number' then
          return false;
        end if;
        v_number := (v_value #>> '{}')::numeric;
        if v_number <> trunc(v_number) or v_number < (case v_key when 'slot_cost' then 1 else 0 end)
           or v_number > (case v_key when 'slot_cost' then 99 else 1000000 end) then
          return false;
        end if;
      when 'types' then
        if jsonb_typeof(v_value) <> 'array' or jsonb_array_length(v_value) > 40
           or exists (select 1 from jsonb_array_elements(v_value) as t
                      where jsonb_typeof(t) <> 'string' or char_length(btrim(t #>> '{}')) not between 1 and 60) then
          return false;
        end if;
      when 'rarity' then
        if jsonb_typeof(v_value) not in ('string', 'null') or char_length(v_value #>> '{}') > 60 then
          return false;
        end if;
      when 'slot_key' then
        if jsonb_typeof(v_value) not in ('string', 'null') or (v_value #>> '{}') !~ '^[a-z0-9_]{1,40}$' then
          return false;
        end if;
      when 'description' then
        if jsonb_typeof(v_value) <> 'string' or char_length(v_value #>> '{}') > 2000 then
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
create function public.create_sheet_item(p_sheet_id uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  if not public.sheet_item_patch_is_valid(jsonb_build_object('name', p_name)) then
    raise exception 'Ese nombre no es válido' using errcode = '22023';
  end if;
  perform 1 from public.character_sheets where id = p_sheet_id for update;
  perform public.sheet_touch_session(p_sheet_id);
  insert into public.sheet_items (world_id, sheet_id, name, position)
  select s.world_id, s.id, btrim(p_name),
         coalesce((select max(i.position) || 'V' from public.sheet_items i where i.sheet_id = s.id), 'a0')
  from public.character_sheets s where s.id = p_sheet_id
  returning id into v_id;
  return v_id;
end;
$$;

create function public.update_sheet_item(p_item_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items := public.sheet_item_lock(p_item_id);
  v_slot_key text;
  v_slot_cost integer;
begin
  perform public.sheet_item_assert_live(v_item);
  if not public.sheet_item_patch_is_valid(p_patch) then
    raise exception 'Esos datos no son válidos para un objeto' using errcode = '22023';
  end if;
  v_slot_key := case when p_patch ? 'slot_key' then p_patch ->> 'slot_key' else v_item.slot_key end;
  v_slot_cost := case when p_patch ? 'slot_cost' then (p_patch ->> 'slot_cost')::integer else v_item.slot_cost end;
  -- Editar otra cosa, o bajar lo que ocupa, nunca queda bloqueado por un límite que el GM bajó
  if v_item.equipped and (v_slot_key is distinct from v_item.slot_key or v_slot_cost > v_item.slot_cost) then
    perform public.sheet_item_assert_fits(v_item, v_slot_key, v_slot_cost);
  end if;

  perform public.sheet_touch_session(v_item.sheet_id);
  update public.sheet_items
  set name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else name end,
      quantity = case when p_patch ? 'quantity' then (p_patch ->> 'quantity')::integer else quantity end,
      uses = case when p_patch ? 'uses' then (p_patch ->> 'uses')::integer else uses end,
      types = case when p_patch ? 'types'
                   then array(select btrim(t) from jsonb_array_elements_text(p_patch -> 'types') as t)
                   else types end,
      rarity = case when p_patch ? 'rarity' then p_patch ->> 'rarity' else rarity end,
      slot_key = v_slot_key,
      slot_cost = v_slot_cost,
      description = case when p_patch ? 'description' then p_patch ->> 'description' else description end,
      position = case when p_patch ? 'position' then p_patch ->> 'position' else position end,
      updated_by = (select auth.uid()),
      updated_at = now()
  where id = p_item_id;
end;
$$;

create function public.set_sheet_item_equipped(p_item_id uuid, p_equipped boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items := public.sheet_item_lock(p_item_id);
begin
  perform public.sheet_item_assert_live(v_item);
  if v_item.equipped = p_equipped then
    return;
  end if;
  if p_equipped then
    perform public.sheet_item_assert_fits(v_item, v_item.slot_key, v_item.slot_cost);
  end if;
  perform public.sheet_touch_session(v_item.sheet_id);
  update public.sheet_items
  set equipped = p_equipped, updated_by = (select auth.uid()), updated_at = now()
  where id = p_item_id;
end;
$$;

create function public.delete_sheet_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items := public.sheet_item_lock(p_item_id);
begin
  perform public.sheet_item_assert_live(v_item);
  perform public.sheet_touch_session(v_item.sheet_id);
  update public.sheet_items
  set deleted_at = now(), updated_by = (select auth.uid()), updated_at = now()
  where id = p_item_id;
end;
$$;

-- Vuelve desequipado: mientras no estuvo, otro pudo ocupar su lugar
create function public.restore_sheet_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items := public.sheet_item_lock(p_item_id);
begin
  if v_item.deleted_at is null then
    raise exception 'item_not_deleted' using hint = 'Ese objeto no está borrado.';
  end if;
  perform public.sheet_touch_session(v_item.sheet_id);
  update public.sheet_items
  set deleted_at = null, equipped = false, updated_by = (select auth.uid()), updated_at = now()
  where id = p_item_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Leer: lo que quien mira puede ver, listo para dibujar
-- ---------------------------------------------------------------------------
create function public.sheet_item_json(p_item public.sheet_items, p_with_page boolean default true)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_item.id, 'sheetId', p_item.sheet_id, 'name', p_item.name, 'equipped', p_item.equipped,
    'quantity', p_item.quantity, 'uses', p_item.uses, 'types', to_jsonb(p_item.types),
    'rarity', p_item.rarity, 'slotKey', p_item.slot_key, 'slotCost', p_item.slot_cost,
    'description', p_item.description, 'pageId', case when p_with_page then p_item.page_id end,
    'position', p_item.position);
$$;

create function public.get_sheet_items(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id, p_as_participation);
  v_mate boolean := v_viewer = 'mate';
  v_options jsonb;
begin
  if v_viewer is null or (v_mate and not public.sheet_objects_public(p_sheet_id)) then
    return null;
  end if;
  -- Los moldes son del GM: las listas le llegan a quien edita por acá
  select t.definition -> 'itemOptions' into v_options
  from public.character_sheets s
  join public.sheet_templates t on t.id = s.template_id
  where s.id = p_sheet_id and not v_mate;

  return jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(public.sheet_item_json(i, not v_mate) order by i.position, i.id)
      from public.sheet_items i
      where i.sheet_id = p_sheet_id and i.deleted_at is null and i.pending_to_sheet_id is null), '[]'),
    'deleted', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(public.sheet_item_json(i) order by i.deleted_at desc, i.id)
      from public.sheet_items i
      where i.sheet_id = p_sheet_id and i.deleted_at is not null), '[]') end,
    'outgoing', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity,
                                          'toCharacter', c.name) order by i.position, i.id)
      from public.sheet_items i
      join public.character_sheets s on s.id = i.pending_to_sheet_id
      join public.participations pa on pa.id = s.participation_id
      join public.characters c on c.id = pa.character_id
      where i.sheet_id = p_sheet_id and i.deleted_at is null), '[]') end,
    'incoming', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity,
                                          'types', to_jsonb(i.types), 'rarity', i.rarity,
                                          'fromCharacter', c.name) order by i.position, i.id)
      from public.sheet_items i
      join public.character_sheets s on s.id = i.sheet_id
      join public.participations pa on pa.id = s.participation_id
      join public.characters c on c.id = pa.character_id
      where i.pending_to_sheet_id = p_sheet_id and i.deleted_at is null), '[]') end,
    'options', jsonb_build_object('types', coalesce(v_options -> 'types', '[]'),
                                  'rarities', coalesce(v_options -> 'rarities', '[]')),
    'mates', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('sheetId', other.id, 'characterName', c.name) order by c.name, other.id)
      from public.character_sheets s
      join public.participations pa on pa.id = s.participation_id
      join public.participations other_pa on other_pa.playthrough_id = pa.playthrough_id and other_pa.id <> pa.id
      join public.character_sheets other on other.participation_id = other_pa.id
      join public.characters c on c.id = other_pa.character_id
      where s.id = p_sheet_id and public.page_is_live(other.page_id)
        and exists (select 1 from public.sheet_modules m
                    where m.sheet_id = other.id and m.key = 'objetos' and m.archived_at is null)), '[]') end);
end;
$$;

revoke all on function public.sheet_objects_public(uuid), public.sheet_items_readable(uuid),
  public.sheet_item_assert_writer(uuid), public.sheet_item_lock(uuid),
  public.sheet_item_assert_live(public.sheet_items),
  public.sheet_item_assert_fits(public.sheet_items, text, integer),
  public.sheet_item_patch_is_valid(jsonb), public.sheet_item_json(public.sheet_items, boolean)
  from public, anon;
revoke all on function public.sheet_item_assert_writer(uuid), public.sheet_item_lock(uuid),
  public.sheet_item_assert_live(public.sheet_items),
  public.sheet_item_assert_fits(public.sheet_items, text, integer),
  public.sheet_item_patch_is_valid(jsonb), public.sheet_item_json(public.sheet_items, boolean)
  from authenticated;
grant execute on function public.sheet_objects_public(uuid), public.sheet_items_readable(uuid) to authenticated;
revoke all on function public.create_sheet_item(uuid, text), public.update_sheet_item(uuid, jsonb),
  public.set_sheet_item_equipped(uuid, boolean), public.delete_sheet_item(uuid),
  public.restore_sheet_item(uuid), public.get_sheet_items(uuid, uuid) from public, anon;
grant execute on function public.create_sheet_item(uuid, text), public.update_sheet_item(uuid, jsonb),
  public.set_sheet_item_equipped(uuid, boolean), public.delete_sheet_item(uuid),
  public.restore_sheet_item(uuid), public.get_sheet_items(uuid, uuid) to authenticated;

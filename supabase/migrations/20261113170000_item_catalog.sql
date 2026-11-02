-- Inventario: el catálogo del mundo. Lo administra el GM, que marca qué objetos ven los jugadores.
-- Tomar un objeto hace una copia independiente: cambiarlo o borrarlo acá no toca las copias.

create table public.world_items (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  quantity integer not null default 1 check (quantity between 0 and 1000000),
  uses integer check (uses between 0 and 1000000),
  types text[] not null default '{}',
  rarity text check (char_length(rarity) <= 60),
  slot_key text check (char_length(slot_key) <= 40),
  slot_cost integer not null default 1 check (slot_cost between 1 and 99),
  description text not null default '' check (char_length(description) <= 2000),
  page_id uuid references public.pages (id) on delete set null,
  position text not null default 'a0',
  is_public boolean not null default false,
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index world_items_world_idx on public.world_items (world_id);

alter table public.sheet_items add constraint sheet_items_catalog_item_fkey
  foreign key (catalog_item_id) references public.world_items (id) on delete set null;
create index sheet_items_catalog_idx on public.sheet_items (catalog_item_id);

create trigger world_items_audit after insert or update or delete on public.world_items
  for each row execute function public.audit_row();

-- Su página sigue al objeto, igual que en una ficha
create trigger world_items_rename_page after update of name on public.world_items
  for each row when (old.name is distinct from new.name and new.page_id is not null)
  execute function public.sheet_items_sync_page();
create trigger world_items_delete_page after delete on public.world_items
  for each row when (old.page_id is not null)
  execute function public.sheet_items_sync_page();

alter table public.world_items enable row level security;
create policy world_items_select on public.world_items for select to authenticated
  using (world_id = any (public.my_gm_world_ids())
         or (is_public and world_id = any (public.my_world_ids())));
revoke all on public.world_items from anon, authenticated;
grant select on public.world_items to authenticated;

-- ---------------------------------------------------------------------------
-- Administrar: solo el GM, y nunca mientras está en "Ver como…"
-- ---------------------------------------------------------------------------
create function public.catalog_assert_gm(p_world_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_world_id is null or not (p_world_id = any (public.my_gm_world_ids()))
     or public.view_as_participation(p_world_id) is not null then
    raise exception 'Solo el GM administra el catálogo' using errcode = '42501';
  end if;
end;
$$;

create function public.create_catalog_item(p_world_id uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.catalog_assert_gm(p_world_id);
  if not public.sheet_item_patch_is_valid(jsonb_build_object('name', p_name)) then
    raise exception 'Ese nombre no es válido' using errcode = '22023';
  end if;
  insert into public.world_items (world_id, name, position)
  values (p_world_id, btrim(p_name),
          coalesce((select max(i.position) || 'V' from public.world_items i where i.world_id = p_world_id), 'a0'))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.update_catalog_item(p_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.catalog_assert_gm((select world_id from public.world_items where id = p_id));
  if not public.sheet_item_patch_is_valid(p_patch) then
    raise exception 'Esos datos no son válidos para un objeto' using errcode = '22023';
  end if;
  update public.world_items
  set name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else name end,
      quantity = case when p_patch ? 'quantity' then (p_patch ->> 'quantity')::integer else quantity end,
      uses = case when p_patch ? 'uses' then (p_patch ->> 'uses')::integer else uses end,
      types = case when p_patch ? 'types'
                   then array(select btrim(t) from jsonb_array_elements_text(p_patch -> 'types') as t)
                   else types end,
      rarity = case when p_patch ? 'rarity' then p_patch ->> 'rarity' else rarity end,
      slot_key = case when p_patch ? 'slot_key' then p_patch ->> 'slot_key' else slot_key end,
      slot_cost = case when p_patch ? 'slot_cost' then (p_patch ->> 'slot_cost')::integer else slot_cost end,
      description = case when p_patch ? 'description' then p_patch ->> 'description' else description end,
      position = case when p_patch ? 'position' then p_patch ->> 'position' else position end,
      updated_by = (select auth.uid()),
      updated_at = now()
  where id = p_id;
end;
$$;

-- Su página se ve mientras el objeto sea público
create function public.set_catalog_item_public(p_id uuid, p_public boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page uuid;
begin
  perform public.catalog_assert_gm((select world_id from public.world_items where id = p_id));
  update public.world_items
  set is_public = p_public, updated_by = (select auth.uid()), updated_at = now()
  where id = p_id
  returning page_id into v_page;
  update public.pages
  set visibility = case when p_public then 'all' else 'gm' end::public.visibility_level
  where id = v_page;
end;
$$;

-- Definitivo: ya hay copias en las fichas que siguen su camino, y la página se va con él
create function public.delete_catalog_item(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.catalog_assert_gm((select world_id from public.world_items where id = p_id));
  delete from public.world_items where id = p_id;
end;
$$;

create function public.ensure_catalog_page(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.world_items;
  v_page uuid;
begin
  perform public.catalog_assert_gm((select world_id from public.world_items where id = p_id));
  select * into v_item from public.world_items where id = p_id for update;
  if v_item.page_id is not null then
    return v_item.page_id;
  end if;
  insert into public.pages (world_id, kind, title, visibility, visible_to)
  values (v_item.world_id, 'item', v_item.name,
          case when v_item.is_public then 'all' else 'gm' end::public.visibility_level, '{}')
  returning id into v_page;
  update public.world_items set page_id = v_page where id = p_id;
  return v_page;
end;
$$;

-- ---------------------------------------------------------------------------
-- De un lado al otro
-- ---------------------------------------------------------------------------

-- Un jugador solo puede tomar lo público: lo oculto responde igual que lo que no existe
create function public.take_catalog_item(p_sheet_id uuid, p_item_id uuid, p_quantity integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet record;
  v_source public.world_items;
  v_page uuid;
  v_id uuid;
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  select s.world_id, s.participation_id, pa.playthrough_id into v_sheet
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  where s.id = p_sheet_id
  for update of s;
  select * into v_source from public.world_items i where i.id = p_item_id and i.world_id = v_sheet.world_id;
  if v_source.id is null or not (v_source.is_public or public.sheet_viewer(p_sheet_id) = 'gm') then
    raise exception 'Ese objeto no está disponible' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity not between 1 and 1000000 then
    raise exception 'Esa cantidad no es válida' using errcode = '22023';
  end if;
  if not exists (select 1 from public.sheet_modules m
                 where m.sheet_id = p_sheet_id and m.key = 'objetos' and m.archived_at is null) then
    raise exception 'Esta ficha no tiene tabla de objetos' using errcode = 'P0001',
      hint = 'Esta ficha todavía no tiene tabla de objetos. El GM la agrega aplicando el molde.';
  end if;

  if v_source.page_id is not null then
    v_page := public.copy_item_page(v_source.page_id, v_sheet.world_id, v_sheet.playthrough_id, v_source.name,
                                    'custom', array[v_sheet.participation_id]);
  end if;
  perform public.sheet_touch_session(p_sheet_id);
  insert into public.sheet_items (world_id, sheet_id, name, quantity, uses, types, rarity, slot_key, slot_cost,
                                  description, page_id, catalog_item_id, position)
  values (v_sheet.world_id, p_sheet_id, v_source.name, p_quantity, v_source.uses, v_source.types, v_source.rarity,
          v_source.slot_key, v_source.slot_cost, v_source.description, v_page, v_source.id,
          coalesce((select max(i.position) || 'V' from public.sheet_items i where i.sheet_id = p_sheet_id), 'a0'))
  returning id into v_id;
  return v_id;
end;
$$;

-- El camino inverso, solo para el GM: queda oculto hasta que lo decida
create function public.save_item_to_catalog(p_item_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items;
  v_page uuid;
  v_id uuid;
begin
  perform public.catalog_assert_gm((select world_id from public.sheet_items where id = p_item_id));
  v_item := public.sheet_item_lock(p_item_id);
  perform public.sheet_item_assert_live(v_item);
  if v_item.page_id is not null then
    v_page := public.copy_item_page(v_item.page_id, v_item.world_id, null, v_item.name, 'gm', '{}');
  end if;
  insert into public.world_items (world_id, name, quantity, uses, types, rarity, slot_key, slot_cost,
                                  description, page_id, position)
  values (v_item.world_id, v_item.name, v_item.quantity, v_item.uses, v_item.types, v_item.rarity,
          v_item.slot_key, v_item.slot_cost, v_item.description, v_page,
          coalesce((select max(i.position) || 'V' from public.world_items i where i.world_id = v_item.world_id), 'a0'))
  returning id into v_id;
  return v_id;
end;
$$;

-- Las listas de tipos y rarezas del molde predeterminado. Los moldes son del GM, y estas listas no.
create function public.get_catalog_options(p_world_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'types', coalesce(o.definition -> 'itemOptions' -> 'types', '[]'),
    'rarities', coalesce(o.definition -> 'itemOptions' -> 'rarities', '[]'),
    'slots', coalesce((
      select jsonb_agg(jsonb_build_object('key', f ->> 'key', 'label', f ->> 'label'))
      from jsonb_array_elements(o.definition -> 'modules') m
      cross join jsonb_array_elements(m -> 'fields') f
      where f ->> 'kind' = 'slot' and coalesce((m ->> 'enabled')::boolean, true)
    ), '[]'))
  from (
    select (select t.definition
            from public.worlds w
            join public.sheet_templates t on t.id = w.default_sheet_template_id
            where w.id = p_world_id and w.id = any (public.my_world_ids())) as definition
  ) o;
$$;

revoke all on function public.catalog_assert_gm(uuid) from public, anon, authenticated;
revoke all on function public.create_catalog_item(uuid, text), public.update_catalog_item(uuid, jsonb),
  public.set_catalog_item_public(uuid, boolean), public.delete_catalog_item(uuid),
  public.ensure_catalog_page(uuid), public.take_catalog_item(uuid, uuid, integer),
  public.save_item_to_catalog(uuid), public.get_catalog_options(uuid) from public, anon;
grant execute on function public.create_catalog_item(uuid, text), public.update_catalog_item(uuid, jsonb),
  public.set_catalog_item_public(uuid, boolean), public.delete_catalog_item(uuid),
  public.ensure_catalog_page(uuid), public.take_catalog_item(uuid, uuid, integer),
  public.save_item_to_catalog(uuid), public.get_catalog_options(uuid) to authenticated;

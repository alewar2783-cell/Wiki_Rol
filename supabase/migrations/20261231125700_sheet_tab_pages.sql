-- Las pestañas propias de la ficha tienen páginas de verdad: el bloque «Página» usa el editor de la
-- wiki (enlaces, menciones, Grafo). La página cuelga de la ficha y la ven solo su jugador y el GM.
-- Aditiva: el código viejo sigue funcionando.

-- Qué páginas son de las pestañas de qué ficha. El jsonb de las pestañas lo escribe el jugador, así
-- que no sirve para dar permisos: esta tabla solo la escriben las funciones de abajo.
create table public.sheet_tab_pages (
  page_id uuid primary key references public.pages (id) on delete cascade,
  sheet_id uuid not null references public.character_sheets (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index sheet_tab_pages_sheet_idx on public.sheet_tab_pages (sheet_id);
alter table public.sheet_tab_pages enable row level security;
revoke all on public.sheet_tab_pages from anon, authenticated;

-- DEFINER en todas: la tabla no tiene permisos directos; el permiso se valida adentro.
-- sheet_viewer devuelve NULL para quien no tiene relación con la ficha: de ahí el coalesce.
create function public.create_sheet_tab_page(p_sheet_id uuid, p_title text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet record;
  v_page uuid;
  v_position text;
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') not in ('gm', 'owner') then
    raise exception 'no puedes cambiar esta ficha' using errcode = '42501';
  end if;
  select s.world_id, s.page_id, pa.id as participation_id, pa.playthrough_id into v_sheet
  from public.character_sheets s
  join public.participations pa on pa.id = s.owner_participation_id
  where s.id = p_sheet_id;
  if v_sheet.world_id is null then
    raise exception 'esta ficha no admite pestañas con páginas' using errcode = '22023';
  end if;
  -- 12 pestañas de 30 bloques como mucho; el tope evita llenar el mundo de páginas
  if (select count(*) from public.sheet_tab_pages t join public.pages p on p.id = t.page_id
      where t.sheet_id = p_sheet_id and p.deleted_at is null) >= 100 then
    raise exception 'demasiadas páginas en esta ficha' using errcode = '22023';
  end if;
  select coalesce(max(p.position) || 'V', 'a0') into v_position
  from public.pages p where p.parent_id = v_sheet.page_id;
  insert into public.pages (world_id, playthrough_id, parent_id, title, position, visibility, visible_to)
  values (v_sheet.world_id, v_sheet.playthrough_id, v_sheet.page_id,
          coalesce(nullif(left(btrim(p_title), 200), ''), 'Página'), v_position,
          'custom', array[v_sheet.participation_id])
  returning id into v_page;
  insert into public.sheet_tab_pages (page_id, sheet_id) values (v_page, p_sheet_id);
  return v_page;
end;
$$;

-- Las páginas vivas de las pestañas de esta ficha; vacío para quien no es el dueño ni el GM.
create function public.get_sheet_tab_page_ids(p_sheet_id uuid)
returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') not in ('gm', 'owner') then
    return '{}';
  end if;
  return coalesce((select array_agg(t.page_id) from public.sheet_tab_pages t
                   join public.pages p on p.id = t.page_id
                   where t.sheet_id = p_sheet_id and p.deleted_at is null), '{}');
end;
$$;

-- Quitar el bloque o la pestaña manda la página a la papelera: el GM la puede restaurar.
-- A quien no es dueño ni GM se le responde igual que si la página no existiera: no pasa nada.
create function public.trash_sheet_tab_page(p_page_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet uuid;
begin
  select t.sheet_id into v_sheet from public.sheet_tab_pages t where t.page_id = p_page_id;
  if v_sheet is null or coalesce(public.sheet_viewer(v_sheet), '') not in ('gm', 'owner') then
    return;
  end if;
  update public.pages set deleted_at = now() where id = p_page_id and deleted_at is null;
end;
$$;

create function public.is_my_sheet_tab_page(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sheet_tab_pages t
    join public.pages p on p.id = t.page_id
    join public.character_sheets s on s.id = t.sheet_id
    join public.participations pa on pa.id = s.owner_participation_id
    join public.characters c on c.id = pa.character_id
    where t.page_id = p_page_id and p.kind = 'page' and p.deleted_at is null
      and c.player_user_id = (select auth.uid()));
$$;

-- Sus bloques son siempre «como la página». Lo que el GM dejó oculto no se puede tocar a ciegas.
create policy blocks_write_sheet_tab_page on public.blocks for all to authenticated
  using (public.is_my_sheet_tab_page(page_id) and visibility = 'all'
         and public.can_see(world_id, eff_visibility, eff_visible_to, eff_owner_user_id))
  with check (public.is_my_sheet_tab_page(page_id) and visibility = 'all' and visible_to = '{}');

-- Igual que antes, y además el título de cada página sigue al del bloque (o al de su pestaña).
create or replace function public.set_sheet_tabs(p_sheet_id uuid, p_tabs jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') not in ('gm', 'owner') then
    raise exception 'no puedes cambiar esta ficha' using errcode = '42501';
  end if;
  if p_tabs is null or jsonb_typeof(p_tabs) <> 'array' or jsonb_array_length(p_tabs) > 12
     or pg_column_size(p_tabs) > 200000 then
    raise exception 'pestañas no válidas' using errcode = '22023';
  end if;
  insert into public.sheet_prefs (sheet_id, tabs) values (p_sheet_id, p_tabs)
  on conflict (sheet_id) do update
    set tabs = excluded.tabs, updated_by = auth.uid(), updated_at = now();

  update public.pages p set title = x.title
  from (
    select b.value ->> 'pageId' as page_id,
           left(coalesce(nullif(btrim(b.value ->> 'title'), ''),
                         nullif(btrim(tab.value ->> 'name'), '')), 200) as title
    from jsonb_array_elements(p_tabs) as tab
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(tab.value -> 'blocks') = 'array' then tab.value -> 'blocks'
           else '[]'::jsonb end) as b
  ) as x
  join public.sheet_tab_pages t on t.page_id::text = x.page_id
  where p.id = t.page_id and t.sheet_id = p_sheet_id and x.title is not null
    and p.title is distinct from x.title;
end;
$$;

revoke all on function public.create_sheet_tab_page(uuid, text), public.get_sheet_tab_page_ids(uuid),
  public.trash_sheet_tab_page(uuid), public.is_my_sheet_tab_page(uuid),
  public.set_sheet_tabs(uuid, jsonb) from public, anon;
grant execute on function public.create_sheet_tab_page(uuid, text), public.get_sheet_tab_page_ids(uuid),
  public.trash_sheet_tab_page(uuid), public.is_my_sheet_tab_page(uuid),
  public.set_sheet_tabs(uuid, jsonb) to authenticated;

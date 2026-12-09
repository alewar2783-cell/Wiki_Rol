-- F10b: posiciones fijas de nodos del grafo.
--
-- El GM arrastra un nodo y queda «fijado»: su posición se guarda aquí y el grafo la respeta al dibujarse.
-- `campaign_id` null = posición global del mundo (la reserva para posiciones por campaña, sin usarla aún).
-- La tabla no tiene políticas ni permisos directos: se escribe solo con las dos funciones de abajo (que exigen ser
-- GM del mundo) y se lee a través de get_graph. Sin auditoría: arrastrar nodos es un gesto muy frecuente y
-- llenaría el historial de ruido sin valor.

create table public.graph_positions (
  world_id uuid not null references public.worlds (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete cascade,
  page_id uuid not null,
  x double precision not null check (x between -100000 and 100000),
  y double precision not null check (y between -100000 and 100000),
  pinned boolean not null default true,
  updated_at timestamptz not null default now(),
  -- la página debe ser de este mundo; si se borra, su posición se va con ella
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete cascade,
  unique nulls not distinct (world_id, campaign_id, page_id)
);

create index graph_positions_page_idx on public.graph_positions (page_id);

alter table public.graph_positions enable row level security;
revoke all on public.graph_positions from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Fijar posiciones: [{"id": uuid, "x": número, "y": número}], hasta 500 por llamada
-- ---------------------------------------------------------------------------
create function public.pin_graph_nodes(p_world_id uuid, p_nodes jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_bad integer;
  v_clean jsonb;
begin
  if p_world_id is null or not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM del mundo puede fijar nodos' using errcode = '42501';
  end if;
  if p_nodes is null or jsonb_typeof(p_nodes) <> 'array' then
    raise exception 'Los nodos deben ser una lista' using errcode = '22023';
  end if;
  if jsonb_array_length(p_nodes) > 500 then
    raise exception 'Se pueden fijar hasta 500 nodos por llamada' using errcode = '22023';
  end if;

  begin
    -- la última aparición de una página repetida en el lote es la que vale
    select coalesce(jsonb_agg(jsonb_build_object('page_id', page_id, 'x', x, 'y', y)), '[]'::jsonb) into v_clean
    from (
      select distinct on (page_id) page_id, x, y
      from (
        select (e.value ->> 'id')::uuid as page_id,
               (e.value ->> 'x')::double precision as x,
               (e.value ->> 'y')::double precision as y,
               e.ordinality
        from jsonb_array_elements(p_nodes) with ordinality as e (value, ordinality)
      ) s
      order by page_id, ordinality desc
    ) d;
  exception when others then
    raise exception 'Cada nodo necesita id, x e y válidos' using errcode = '22023';
  end;

  if exists (select 1 from jsonb_to_recordset(v_clean) as i (page_id uuid, x double precision, y double precision)
             where page_id is null or x is null or y is null
                or x not between -100000 and 100000 or y not between -100000 and 100000) then
    raise exception 'Cada nodo necesita id, x e y dentro de ±100 000' using errcode = '22023';
  end if;

  select count(*) into v_bad
  from jsonb_to_recordset(v_clean) as i (page_id uuid, x double precision, y double precision)
  where not exists (
    select 1 from public.pages p
    where p.id = i.page_id and p.world_id = p_world_id
      and p.kind in ('page', 'folder') and p.deleted_at is null and p.journal_participation_id is null);
  if v_bad > 0 then
    raise exception 'Los nodos deben ser páginas o carpetas de este mundo, fuera de la papelera y sin diario'
      using errcode = '22023';
  end if;

  insert into public.graph_positions (world_id, campaign_id, page_id, x, y, pinned)
  select p_world_id, null, i.page_id, i.x, i.y, true
  from jsonb_to_recordset(v_clean) as i (page_id uuid, x double precision, y double precision)
  on conflict (world_id, campaign_id, page_id)
  do update set x = excluded.x, y = excluded.y, pinned = true, updated_at = now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Soltar posiciones: null = todas las del mundo
-- ---------------------------------------------------------------------------
create function public.unpin_graph_nodes(p_world_id uuid, p_page_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_world_id is null or not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM del mundo puede soltar nodos' using errcode = '42501';
  end if;
  delete from public.graph_positions
  where world_id = p_world_id and campaign_id is null
    and (p_page_ids is null or page_id = any (p_page_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.pin_graph_nodes(uuid, jsonb), public.unpin_graph_nodes(uuid, uuid[])
  from public, anon;
grant execute on function public.pin_graph_nodes(uuid, jsonb), public.unpin_graph_nodes(uuid, uuid[])
  to authenticated;

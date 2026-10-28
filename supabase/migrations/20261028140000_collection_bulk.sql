-- F4.2: cambios en bloque desde la tabla de una colección (DB-07: seleccionar filas → cambiar).
-- Son "security invoker": se ejecutan con los permisos de quien llama, así que las mismas
-- reglas RLS deciden (solo el GM escribe). Reciben la lista de páginas en el cuerpo de la
-- petición (300 ids no caben bien en una URL).

-- El mismo valor en una columna de varias entradas (crea las celdas que falten)
create function public.set_cell_values(p_property_id uuid, p_page_ids uuid[], p_value jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_updated integer;
  v_inserted integer;
begin
  if cardinality(p_page_ids) > 500 then
    raise exception 'Como máximo 500 entradas a la vez' using errcode = '22023';
  end if;
  update public.page_property_values
  set value = p_value
  where property_id = p_property_id and page_id = any (p_page_ids);
  get diagnostics v_updated = row_count;

  insert into public.page_property_values (world_id, page_id, property_id, value)
  select p.world_id, p.id, p_property_id, p_value
  from public.pages p
  where p.id = any (p_page_ids)
    and not exists (select 1 from public.page_property_values v
                    where v.page_id = p.id and v.property_id = p_property_id);
  get diagnostics v_inserted = row_count;
  return v_updated + v_inserted;
end;
$$;

-- Revelar a todos ("all") u ocultar ("gm") varias páginas a la vez
create function public.set_pages_visibility(p_page_ids uuid[], p_visibility public.visibility_level)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_visibility not in ('all', 'gm') then
    raise exception 'Solo se puede revelar a todos u ocultar' using errcode = '22023';
  end if;
  if cardinality(p_page_ids) > 500 then
    raise exception 'Como máximo 500 páginas a la vez' using errcode = '22023';
  end if;
  update public.pages set visibility = p_visibility, visible_to = '{}'
  where id = any (p_page_ids);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.set_cell_values(uuid, uuid[], jsonb),
  public.set_pages_visibility(uuid[], public.visibility_level)
  from public, anon;
grant execute on function public.set_cell_values(uuid, uuid[], jsonb),
  public.set_pages_visibility(uuid[], public.visibility_level)
  to authenticated;

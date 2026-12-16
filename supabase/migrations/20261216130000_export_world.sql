-- F12a: leer filas completas de un mundo para exportarlo. El rol `authenticated` no puede hacer `select *` en muchas
-- tablas (columnas sin permiso: visibilidad, deleted_at, etc.), así que el GM las lee por estas dos funciones.
-- Solo LEEN. Solo el GM del mundo. La tabla debe ser una de la lista de abajo (nunca las de auditoría, avisos, etc.).

create or replace function public.export_world_table_ok(p_table text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_table <> all (array[
      'audit_log', 'change_batches', 'playthrough_invites', 'notifications', 'map_fog_events', 'dungeon_events',
      'roll_events', 'block_search', 'profiles', 'mention_ref_key'])
    and exists (
      select 1 from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
      join pg_catalog.pg_attribute a on a.attrelid = c.oid and not a.attisdropped
        and a.attname = case when p_table = 'worlds' then 'id' else 'world_id' end
      where c.relname = p_table and c.relkind = 'r');
$$;

create or replace function public.export_world_count(p_world_id uuid, p_table text)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_count bigint;
begin
  if p_world_id is null or p_world_id <> all (public.my_gm_world_ids()) then
    raise exception 'solo el GM exporta' using errcode = '42501';
  end if;
  if not public.export_world_table_ok(p_table) then
    raise exception 'tabla no exportable' using errcode = '22023';
  end if;
  execute format('select count(*) from public.%I where %I = $1',
                 p_table, case when p_table = 'worlds' then 'id' else 'world_id' end)
    into v_count using p_world_id;
  return v_count;
end;
$$;

create or replace function public.export_world_rows(
  p_world_id uuid, p_table text, p_order text[], p_offset int, p_limit int
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_order text;
  v_result jsonb;
begin
  if p_world_id is null or p_world_id <> all (public.my_gm_world_ids()) then
    raise exception 'solo el GM exporta' using errcode = '42501';
  end if;
  if not public.export_world_table_ok(p_table) then
    raise exception 'tabla no exportable' using errcode = '22023';
  end if;
  if p_offset < 0 or p_limit < 1 or p_limit > 1000 then
    raise exception 'rango inválido' using errcode = '22023';
  end if;
  -- Las columnas de orden tienen que existir de verdad en la tabla
  if coalesce(array_length(p_order, 1), 0) = 0 or exists (
       select 1 from unnest(p_order) o
       where not exists (
         select 1 from pg_catalog.pg_attribute a
         where a.attrelid = ('public.' || quote_ident(p_table))::regclass and a.attname = o and not a.attisdropped)) then
    raise exception 'orden inválido' using errcode = '22023';
  end if;
  select string_agg(quote_ident(o), ', ' order by ord) into v_order from unnest(p_order) with ordinality as u(o, ord);
  execute format(
    'select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from public.%I where %I = $1 order by %s offset $2 limit $3) t',
    p_table, case when p_table = 'worlds' then 'id' else 'world_id' end, v_order)
    into v_result using p_world_id, p_offset, p_limit;
  return v_result;
end;
$$;

revoke all on function public.export_world_table_ok(text), public.export_world_count(uuid, text),
  public.export_world_rows(uuid, text, text[], int, int) from public, anon, authenticated;
grant execute on function public.export_world_count(uuid, text),
  public.export_world_rows(uuid, text, text[], int, int) to authenticated;

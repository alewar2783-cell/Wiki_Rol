-- «Trabajar mi ficha con mi propia IA», pantalla de importación: la lista de las últimas tandas, para
-- mostrar cuáles se pueden deshacer. Solo el dueño de la ficha; sin cambios de tablas.

-- Las últimas 10 importaciones de la ficha, de la más nueva a la más vieja. Solo cuentas, nunca los
-- valores anteriores. «deshacible» es solo la más nueva sin deshacer: así se deshacen, de a una.
create function public.list_sheet_imports(p_sheet_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.sheet_import_require_owner(p_sheet_id);
  v_newest_open bigint;
begin
  select max(i.seq) into v_newest_open
  from public.sheet_imports i where i.sheet_id = v_sheet.id and i.undone_at is null;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', i.id, 'creada_en', i.created_at, 'deshecha', i.undone_at is not null,
             'deshacible', i.undone_at is null and i.seq = v_newest_open,
             'campos', coalesce((i.resultado ->> 'campos')::integer, 0),
             'nuevos', coalesce((i.resultado ->> 'nuevos')::integer, 0),
             'notas', coalesce((i.resultado ->> 'notas')::integer, 0))
           order by i.seq desc)
    from (select * from public.sheet_imports s where s.sheet_id = v_sheet.id order by s.seq desc limit 10) i
  ), '[]');
end;
$$;

revoke all on function public.list_sheet_imports(uuid) from public, anon;
grant execute on function public.list_sheet_imports(uuid) to authenticated;

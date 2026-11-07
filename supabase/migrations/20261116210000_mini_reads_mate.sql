-- Mini-fichas (FM parte 5), arreglo de la revisión final: a un compañero solo le llegan las tarjetas de mini-fichas que
-- tienen algún módulo público (igual que get_sheet): sin eso, vería el nombre de una que luego no puede abrir.
create or replace function public.get_owned_minis(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_role text;
begin
  select s.participation_id into v_owner from public.character_sheets s
  where s.id = p_sheet_id and s.kind = 'character';
  if v_owner is null then
    return '[]'::jsonb;
  end if;
  v_role := public.sheet_viewer(p_sheet_id, p_as_participation);
  if v_role is null
     or (v_role = 'mate' and not exists (
           select 1 from public.sheet_modules m
           where m.sheet_id = p_sheet_id and m.key = 'minifichas' and m.is_public and m.archived_at is null)) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(public.mini_card(s.id, v_role) order by s.position, s.created_at)
    from public.character_sheets s
    where s.kind = 'mini' and s.owner_participation_id = v_owner
      and (v_role <> 'mate' or (s.dismissed_at is null and public.sheet_has_public_module(s.id)))), '[]'::jsonb);
end;
$$;

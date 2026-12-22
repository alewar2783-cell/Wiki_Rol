-- Activa o Pasiva: un dato propio de cada habilidad de una ficha. Vacío quiere decir «sin decidir»: la
-- ficha lo deduce del texto (al importar se guarda lo deducido). Lo cambia quien puede cambiar la
-- habilidad, con la misma comprobación que el resto (sheet_ability_lock).

alter table public.sheet_abilities
  add column nature text check (nature in ('active', 'passive'));

create function public.set_sheet_ability_nature(p_id uuid, p_nature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.sheet_abilities := public.sheet_ability_lock(p_id);
begin
  perform public.sheet_ability_assert_live(v_a);
  if p_nature is not null and p_nature not in ('active', 'passive') then
    raise exception 'Esos datos no son válidos para una habilidad' using errcode = '22023';
  end if;
  perform public.sheet_touch_session(v_a.sheet_id);
  update public.sheet_abilities
  set nature = p_nature, updated_by = (select auth.uid()), updated_at = now()
  where id = p_id;
end;
$$;

revoke all on function public.set_sheet_ability_nature(uuid, text) from public, anon;
grant execute on function public.set_sheet_ability_nature(uuid, text) to authenticated;

-- El dato viaja con la habilidad (también al compañero: no es secreto)
create or replace function public.sheet_ability_json(p_ability public.sheet_abilities, p_viewer text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_viewer = 'mate' then
    jsonb_build_object('id', p_ability.id, 'name', p_ability.name, 'category', p_ability.category,
                       'level', p_ability.level, 'rangeText', p_ability.range_text,
                       'description', p_ability.description, 'nature', p_ability.nature)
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
                       'combat', p_ability.combat, 'nature', p_ability.nature,
                       'passiveLines', public.sheet_ability_lines(p_ability, 'passive', p_viewer),
                       'useLines', public.sheet_ability_lines(p_ability, 'use', p_viewer))
  end;
$$;

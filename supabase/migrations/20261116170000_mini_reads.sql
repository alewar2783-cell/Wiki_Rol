-- Mini-fichas (FM parte 5), paso 8: las tarjetas. Una tarjeta resume una mini-ficha (nombre, retrato, molde, primer recurso,
-- estados prendidos, duración y dueño) y ya viene filtrada por quien mira: un campo oculto nunca aparece, ni siquiera como
-- primer recurso, y un compañero solo ve lo que está en módulos públicos.

-- La tarjeta de una mini-ficha para un rol de lectura ('gm', 'owner' o 'mate')
create function public.mini_card(p_sheet_id uuid, p_role text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with visible as (
    select f.kind, f.label, f.value, m.position as module_position, f.position as field_position
    from public.sheet_fields f
    join public.sheet_modules m on m.id = f.module_id and m.sheet_id = f.sheet_id
    where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
      and case p_role
            when 'gm' then true
            when 'owner' then not f.is_hidden
            when 'mate' then m.is_public and not f.is_hidden
            else false
          end
  )
  select jsonb_build_object(
    'id', s.id,
    'name', s.name,
    'portraitAssetId', s.portrait_asset_id,
    'templateName', (select t.name from public.sheet_templates t where t.id = s.template_id),
    'starred', s.starred,
    'dismissed', s.dismissed_at is not null,
    'durationKind', s.duration_kind,
    'roundsLeft', s.rounds_left,
    'ownerParticipationId', s.owner_participation_id,
    'ownerName', (select c.name from public.participations pa
                  join public.characters c on c.id = pa.character_id
                  where pa.id = s.owner_participation_id),
    'primaryResource', (select jsonb_build_object('label', v.label,
                                                  'current', coalesce((v.value ->> 'current')::numeric, 0),
                                                  'max', (v.value ->> 'max')::numeric)
                        from visible v where v.kind = 'resource'
                        order by v.module_position, v.field_position limit 1),
    'statuses', coalesce((select jsonb_agg(v.label order by v.module_position, v.field_position)
                          from visible v where v.kind = 'status' and v.value ->> 'on' = 'true'), '[]'),
    'position', s.position
  )
  from public.character_sheets s
  where s.id = p_sheet_id and s.kind = 'mini';
$$;

-- Las mini-fichas de un personaje. Las ve su dueño y el GM; un compañero solo si el módulo «Mini-fichas» es público,
-- y entonces solo las vivas.
create function public.get_owned_minis(p_sheet_id uuid, p_as_participation uuid default null)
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
      and (v_role <> 'mate' or s.dismissed_at is null)), '[]'::jsonb);
end;
$$;

-- Todas las mini-fichas de una partida (asignadas y sueltas, vivas y despedidas): solo para el GM
create function public.get_playthrough_minis(p_playthrough_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.playthroughs pt
                 where pt.id = p_playthrough_id and pt.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM ve todas las mini-fichas de la partida' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(public.mini_card(s.id, 'gm') order by s.position, s.created_at)
    from public.character_sheets s
    where s.kind = 'mini' and s.playthrough_id = p_playthrough_id), '[]'::jsonb);
end;
$$;

revoke all on function public.mini_card(uuid, text) from public, anon, authenticated;
revoke all on function public.get_owned_minis(uuid, uuid), public.get_playthrough_minis(uuid) from public, anon;
grant execute on function public.get_owned_minis(uuid, uuid), public.get_playthrough_minis(uuid) to authenticated;

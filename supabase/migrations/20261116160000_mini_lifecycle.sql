-- Mini-fichas (FM parte 5), paso 5: crear una mini-ficha. Un jugador crea las suyas ya asignadas a su personaje; el GM las
-- crea sueltas o asignadas. Los límites (40 vivas por partida, 20 por personaje) se comprueban con la partida bloqueada,
-- así que dos creaciones al mismo tiempo no pasan del tope. Una despedida no cuenta.

-- Avisa a la ficha del personaje dueño (su pestaña Mini-fichas se vuelve a leer)
create function public.mini_notify_owner(p_participation_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.sheet_events (world_id, page_id)
  select s.world_id, s.page_id from public.character_sheets s where s.participation_id = p_participation_id;
$$;

-- La carpeta oculta de fichas de una partida (si se borró, otra)
create function public.sheets_folder_for(p_playthrough_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pt record;
  v_folder uuid;
begin
  select pt.id, pt.world_id, pt.name, pt.sheets_folder_id into v_pt
  from public.playthroughs pt where pt.id = p_playthrough_id;
  select id into v_folder from public.pages where id = v_pt.sheets_folder_id and deleted_at is null;
  if v_folder is null then
    insert into public.pages (world_id, playthrough_id, kind, title, icon, position)
    values (v_pt.world_id, v_pt.id, 'folder', left('Fichas · ' || v_pt.name, 200), '📋',
            coalesce((select max(p.position) || 'V' from public.pages p
                      where p.world_id = v_pt.world_id and p.parent_id is null), 'a0'))
    returning id into v_folder;
    update public.playthroughs set sheets_folder_id = v_folder where id = v_pt.id;
  end if;
  return v_folder;
end;
$$;

create function public.create_mini_sheet(
  p_playthrough_id uuid,
  p_name text,
  p_template_id uuid default null,
  p_owner_participation_id uuid default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_pt record;
  v_is_gm boolean;
  v_mine uuid[];
  v_owner uuid := p_owner_participation_id;
  v_name text := btrim(coalesce(p_name, ''));
  v_template public.sheet_templates;
  v_folder uuid;
  v_page uuid;
  v_sheet uuid;
begin
  select pt.id, pt.world_id, pt.name into v_pt from public.playthroughs pt where pt.id = p_playthrough_id;
  if v_pt.id is null then
    raise exception 'Esa partida no existe' using errcode = '22023';
  end if;
  v_is_gm := v_pt.world_id = any (public.my_gm_world_ids());
  if not v_is_gm then
    select array_agg(pa.id) into v_mine from public.participations pa
    where pa.playthrough_id = p_playthrough_id and pa.id = any (public.my_participation_ids());
    if v_mine is null then
      raise exception 'Solo juega esa partida quien participa' using errcode = '42501';
    end if;
    if v_owner is null then
      if cardinality(v_mine) <> 1 then
        raise exception 'Elige el personaje de la mini-ficha' using errcode = '22023';
      end if;
      v_owner := v_mine[1];
    elsif not (v_owner = any (v_mine)) then
      raise exception 'Solo puedes crear mini-fichas para tu personaje' using errcode = '42501';
    end if;
  elsif v_owner is not null and not exists (
          select 1 from public.participations pa
          where pa.id = v_owner and pa.playthrough_id = p_playthrough_id) then
    raise exception 'Ese personaje no es de esta partida' using errcode = '22023';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'El nombre va de 1 a 80 letras' using errcode = '22023';
  end if;
  select t.* into v_template from public.sheet_templates t
  where t.world_id = v_pt.world_id and t.kind = 'mini'
    and t.id = coalesce(p_template_id, (select d.id from public.sheet_templates d
                                        where d.world_id = v_pt.world_id and d.preset = 'mini_invocacion'));
  if v_template.id is null then
    raise exception 'Ese molde no sirve para una mini-ficha' using errcode = '22023';
  end if;

  -- Los límites, con la partida bloqueada
  perform pg_advisory_xact_lock(hashtextextended('mini:' || p_playthrough_id::text, 0));
  if (select count(*) from public.character_sheets s
      where s.kind = 'mini' and s.playthrough_id = p_playthrough_id and s.dismissed_at is null) >= 40 then
    raise exception 'mini_limit' using errcode = 'P0001', hint = 'La partida ya tiene 40 mini-fichas.';
  end if;
  if v_owner is not null and (select count(*) from public.character_sheets s
      where s.kind = 'mini' and s.owner_participation_id = v_owner and s.dismissed_at is null) >= 20 then
    raise exception 'mini_limit' using errcode = 'P0001', hint = 'Ese personaje ya tiene 20 mini-fichas.';
  end if;

  v_folder := public.sheets_folder_for(p_playthrough_id);
  insert into public.pages (world_id, playthrough_id, parent_id, title, icon, position)
  values (v_pt.world_id, p_playthrough_id, v_folder, left('Ficha de ' || v_name || ' · ' || v_pt.name, 200), '🐾',
          coalesce((select max(p.position) || 'V' from public.pages p where p.parent_id = v_folder), 'a0'))
  returning id into v_page;
  insert into public.character_sheets (world_id, kind, playthrough_id, owner_participation_id, name, template_id,
                                       applied_version, page_id, position)
  values (v_pt.world_id, 'mini', p_playthrough_id, v_owner, v_name, v_template.id, v_template.version, v_page,
          public.sheet_position((select count(*) + 1 from public.character_sheets s
                                 where s.kind = 'mini' and s.playthrough_id = p_playthrough_id)))
  returning id into v_sheet;
  perform public.sheet_add_from_definition(v_sheet, v_template.definition);
  -- La ficha la ve su dueño (y el GM); suelta, solo el GM
  if v_owner is not null then
    update public.pages set visibility = 'custom', visible_to = array[v_owner] where id = v_page;
  end if;

  perform public.sheet_touch_session(v_sheet);
  perform public.mini_notify_owner(v_owner);
  return v_sheet;
end;
$$;

revoke all on function public.mini_notify_owner(uuid), public.sheets_folder_for(uuid) from public, anon, authenticated;
revoke all on function public.create_mini_sheet(uuid, text, uuid, uuid) from public, anon;
grant execute on function public.create_mini_sheet(uuid, text, uuid, uuid) to authenticated;

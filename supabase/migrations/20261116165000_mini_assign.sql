-- Mini-fichas (FM parte 5), paso 6: asignar, soltar, despedir, traer de vuelta, borrar y editar. Solo el GM asigna; el dueño
-- puede soltar, despedir, traer de vuelta, borrar y editar la suya. Al cambiar de dueño, las páginas de notas, de objetos y de
-- habilidades pasan al nuevo dueño en la misma transacción: el anterior pierde el acceso al instante.

create function public.mini_lock(p_sheet_id uuid)
returns public.character_sheets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets;
begin
  select * into v_sheet from public.character_sheets where id = p_sheet_id and kind = 'mini' for update;
  if v_sheet.id is null then
    raise exception 'Esa mini-ficha no existe' using errcode = '42501';
  end if;
  return v_sheet;
end;
$$;

-- Quien maneja una mini-ficha: su dueño o el GM
create function public.mini_assert_manager(p_sheet_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') not in ('gm', 'owner') then
    raise exception 'Solo quien maneja la mini-ficha puede cambiarla' using errcode = '42501';
  end if;
end;
$$;

-- Las páginas de una mini-ficha las ve su dueño (y el GM); suelta, solo el GM. Las habilidades ocultas siguen solo del GM.
create function public.mini_sync_pages(p_sheet_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets;
  v_audience uuid[];
  v_visibility public.visibility_level;
begin
  select * into v_sheet from public.character_sheets where id = p_sheet_id;
  v_audience := array_remove(array[v_sheet.owner_participation_id], null);
  v_visibility := case when v_sheet.owner_participation_id is null then 'gm'::public.visibility_level
                       else 'custom'::public.visibility_level end;
  update public.pages set visibility = v_visibility, visible_to = v_audience
  where id = v_sheet.page_id
     or id in (select i.page_id from public.sheet_items i where i.sheet_id = p_sheet_id and i.page_id is not null)
     or id in (select a.page_id from public.sheet_abilities a
               where a.sheet_id = p_sheet_id and a.page_id is not null and not a.is_hidden);
end;
$$;

create function public.assign_mini_sheet(p_sheet_id uuid, p_owner_participation_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.mini_lock(p_sheet_id);
  v_old uuid;
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') <> 'gm' then
    raise exception 'Solo el GM asigna una mini-ficha' using errcode = '42501';
  end if;
  if p_owner_participation_id is null or not exists (
       select 1 from public.participations pa
       where pa.id = p_owner_participation_id and pa.playthrough_id = v_sheet.playthrough_id) then
    raise exception 'Ese personaje no es de esta partida' using errcode = '22023';
  end if;
  v_old := v_sheet.owner_participation_id;
  if v_old is not distinct from p_owner_participation_id then
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mini:' || v_sheet.playthrough_id::text, 0));
  if v_sheet.dismissed_at is null and (select count(*) from public.character_sheets s
      where s.kind = 'mini' and s.owner_participation_id = p_owner_participation_id
        and s.dismissed_at is null) >= 20 then
    raise exception 'mini_limit' using errcode = 'P0001', hint = 'Ese personaje ya tiene 20 mini-fichas.';
  end if;
  update public.character_sheets
  set owner_participation_id = p_owner_participation_id, updated_at = now()
  where id = p_sheet_id;
  perform public.mini_sync_pages(p_sheet_id);
  perform public.sheet_touch_session(p_sheet_id);
  perform public.mini_notify_owner(v_old);
  perform public.mini_notify_owner(p_owner_participation_id);
  perform public.sheet_notify(p_sheet_id);
end;
$$;

create function public.release_mini_sheet(p_sheet_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.mini_lock(p_sheet_id);
begin
  perform public.mini_assert_manager(p_sheet_id);
  if v_sheet.owner_participation_id is null then
    return;
  end if;
  update public.character_sheets set owner_participation_id = null, updated_at = now() where id = p_sheet_id;
  perform public.mini_sync_pages(p_sheet_id);
  perform public.sheet_touch_session(p_sheet_id);
  perform public.mini_notify_owner(v_sheet.owner_participation_id);
  perform public.sheet_notify(p_sheet_id);
end;
$$;

create function public.dismiss_mini_sheet(p_sheet_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.mini_lock(p_sheet_id);
begin
  perform public.mini_assert_manager(p_sheet_id);
  if v_sheet.dismissed_at is not null then
    return;
  end if;
  update public.character_sheets set dismissed_at = now(), updated_at = now() where id = p_sheet_id;
  perform public.sheet_touch_session(p_sheet_id);
  perform public.mini_notify_owner(v_sheet.owner_participation_id);
  perform public.sheet_notify(p_sheet_id);
end;
$$;

create function public.restore_mini_sheet(p_sheet_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.mini_lock(p_sheet_id);
begin
  perform public.mini_assert_manager(p_sheet_id);
  if v_sheet.dismissed_at is null then
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mini:' || v_sheet.playthrough_id::text, 0));
  if (select count(*) from public.character_sheets s
      where s.kind = 'mini' and s.playthrough_id = v_sheet.playthrough_id and s.dismissed_at is null) >= 40 then
    raise exception 'mini_limit' using errcode = 'P0001', hint = 'La partida ya tiene 40 mini-fichas.';
  end if;
  if v_sheet.owner_participation_id is not null and (select count(*) from public.character_sheets s
      where s.kind = 'mini' and s.owner_participation_id = v_sheet.owner_participation_id
        and s.dismissed_at is null) >= 20 then
    raise exception 'mini_limit' using errcode = 'P0001', hint = 'Ese personaje ya tiene 20 mini-fichas.';
  end if;
  update public.character_sheets set dismissed_at = null, updated_at = now() where id = p_sheet_id;
  perform public.sheet_touch_session(p_sheet_id);
  perform public.mini_notify_owner(v_sheet.owner_participation_id);
  perform public.sheet_notify(p_sheet_id);
end;
$$;

-- Borrar es definitivo: se va la ficha con todo lo suyo y sus páginas (notas, objetos y habilidades)
create function public.delete_mini_sheet(p_sheet_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.mini_lock(p_sheet_id);
begin
  perform public.mini_assert_manager(p_sheet_id);
  perform public.sheet_touch_session(p_sheet_id);
  perform public.mini_notify_owner(v_sheet.owner_participation_id);
  perform public.sheet_notify(p_sheet_id);
  delete from public.pages
  where id in (select i.page_id from public.sheet_items i where i.sheet_id = p_sheet_id and i.page_id is not null)
     or id in (select a.page_id from public.sheet_abilities a where a.sheet_id = p_sheet_id and a.page_id is not null);
  delete from public.character_sheets where id = p_sheet_id;
  delete from public.pages where id = v_sheet.page_id;
end;
$$;

create function public.update_mini_sheet(p_sheet_id uuid, p_patch jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.mini_lock(p_sheet_id);
  v_name text := v_sheet.name;
  v_starred boolean := v_sheet.starred;
  v_kind text := v_sheet.duration_kind;
  v_rounds integer := v_sheet.rounds_left;
  v_number numeric;
  v_playthrough text;
begin
  perform public.mini_assert_manager(p_sheet_id);
  if jsonb_typeof(p_patch) is distinct from 'object'
     or exists (select 1 from jsonb_object_keys(p_patch) as k
                where k not in ('name', 'starred', 'durationKind', 'roundsLeft')) then
    raise exception 'Ese cambio no es válido' using errcode = '22023';
  end if;
  if p_patch ? 'name' then
    if jsonb_typeof(p_patch -> 'name') <> 'string' or char_length(btrim(p_patch ->> 'name')) not between 1 and 80 then
      raise exception 'El nombre va de 1 a 80 letras' using errcode = '22023';
    end if;
    v_name := btrim(p_patch ->> 'name');
  end if;
  if p_patch ? 'starred' then
    if jsonb_typeof(p_patch -> 'starred') <> 'boolean' then
      raise exception 'Ese cambio no es válido' using errcode = '22023';
    end if;
    v_starred := (p_patch ->> 'starred')::boolean;
  end if;
  if p_patch ? 'durationKind' then
    if jsonb_typeof(p_patch -> 'durationKind') not in ('null', 'string')
       or coalesce(p_patch ->> 'durationKind', 'rounds') not in ('rounds', 'rest') then
      raise exception 'Esa duración no es válida' using errcode = '22023';
    end if;
    v_kind := p_patch ->> 'durationKind';
  end if;
  if p_patch ? 'roundsLeft' then
    if jsonb_typeof(p_patch -> 'roundsLeft') = 'null' then
      v_rounds := null;
    elsif jsonb_typeof(p_patch -> 'roundsLeft') = 'number' then
      v_number := (p_patch ->> 'roundsLeft')::numeric;
      if v_number <> trunc(v_number) or v_number not between 0 and 9999 then
        raise exception 'Las rondas van de 0 a 9.999' using errcode = '22023';
      end if;
      v_rounds := v_number::integer;
    else
      raise exception 'Las rondas van de 0 a 9.999' using errcode = '22023';
    end if;
  end if;
  -- Las rondas solo van con una duración en rondas, y esa duración necesita sus rondas
  if v_kind is distinct from 'rounds' then
    if p_patch ? 'roundsLeft' and jsonb_typeof(p_patch -> 'roundsLeft') <> 'null' then
      raise exception 'Las rondas solo van con una duración en rondas' using errcode = '22023';
    end if;
    v_rounds := null;
  elsif v_rounds is null then
    raise exception 'Falta la cantidad de rondas' using errcode = '22023';
  end if;

  update public.character_sheets
  set name = v_name, starred = v_starred, duration_kind = v_kind, rounds_left = v_rounds, updated_at = now()
  where id = p_sheet_id;
  if v_name is distinct from v_sheet.name then
    select pt.name into v_playthrough from public.playthroughs pt where pt.id = v_sheet.playthrough_id;
    update public.pages set title = left('Ficha de ' || v_name || ' · ' || v_playthrough, 200)
    where id = v_sheet.page_id;
  end if;
  perform public.sheet_touch_session(p_sheet_id);
  perform public.mini_notify_owner(v_sheet.owner_participation_id);
  perform public.sheet_notify(p_sheet_id);
end;
$$;

revoke all on function public.mini_lock(uuid), public.mini_assert_manager(uuid), public.mini_sync_pages(uuid)
  from public, anon, authenticated;
revoke all on function public.assign_mini_sheet(uuid, uuid), public.release_mini_sheet(uuid),
  public.dismiss_mini_sheet(uuid), public.restore_mini_sheet(uuid), public.delete_mini_sheet(uuid),
  public.update_mini_sheet(uuid, jsonb) from public, anon;
grant execute on function public.assign_mini_sheet(uuid, uuid), public.release_mini_sheet(uuid),
  public.dismiss_mini_sheet(uuid), public.restore_mini_sheet(uuid), public.delete_mini_sheet(uuid),
  public.update_mini_sheet(uuid, jsonb) to authenticated;

-- Mini-fichas (FM parte 5), paso 9: la ronda y el descanso llegan a las mini-fichas. «Pasó una ronda» o «Descansé» sobre
-- un personaje también mueven a cada mini-ficha viva que tiene como dueño (sus temporales y sus usos, y la duración de la
-- mini-ficha: la que llega a 0 rondas o la «hasta descansar» se despide sola). Sobre una mini-ficha afecta solo a esa. Una
-- despedida no se mueve; un modelo no pasa rondas.
--
-- Se bloquea primero la ficha del personaje y después sus mini-fichas por id, así dos rondas seguidas se ejecutan una
-- detrás de otra y nunca se esperan entre sí.

drop function public.advance_sheet_round(uuid);
drop function public.rest_sheet(uuid);

-- Los temporales «por rondas» bajan una y las habilidades «cada ronda» recuperan sus usos (de una sola ficha)
create function public.sheet_round_step(p_sheet_id uuid, p_viewer text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_expired text[];
  v_recovered integer;
begin
  with stepped as (
    update public.sheet_temp_effects
    set rounds_left = greatest(rounds_left - 1, 0), is_active = rounds_left - 1 > 0,
        updated_by = (select auth.uid()), updated_at = now()
    where sheet_id = p_sheet_id and duration_kind = 'rounds' and is_active
    returning name, is_active, position, created_at
  )
  select coalesce(array_agg(name order by position, created_at) filter (where not is_active), '{}')
  into v_expired from stepped;
  v_recovered := public.recover_ability_uses(p_sheet_id, array['round'], p_viewer);
  return jsonb_build_object('expired', to_jsonb(v_expired), 'recovered', v_recovered);
end;
$$;

-- Los temporales «hasta descansar» se apagan y las habilidades «al descansar» y «cada ronda» recuperan sus usos
create function public.sheet_rest_step(p_sheet_id uuid, p_viewer text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ended integer;
  v_recovered integer;
begin
  with rested as (
    update public.sheet_temp_effects
    set is_active = false, updated_by = (select auth.uid()), updated_at = now()
    where sheet_id = p_sheet_id and duration_kind = 'rest' and is_active
    returning 1
  )
  select count(*) into v_ended from rested;
  v_recovered := public.recover_ability_uses(p_sheet_id, array['rest', 'round'], p_viewer);
  return jsonb_build_object('ended', v_ended, 'recovered', v_recovered);
end;
$$;

-- Le baja una ronda a la duración de una mini-ficha viva; si llega a 0 se despide. Devuelve su nombre si terminó.
create function public.mini_round_duration(p_sheet_id uuid)
returns text
language sql
volatile
security definer
set search_path = ''
as $$
  update public.character_sheets s
  set rounds_left = greatest(s.rounds_left - 1, 0),
      dismissed_at = case when greatest(s.rounds_left - 1, 0) = 0 then now() end,
      updated_at = now()
  where s.id = p_sheet_id and s.kind = 'mini' and s.dismissed_at is null and s.duration_kind = 'rounds'
  returning case when s.dismissed_at is not null then s.name end;
$$;

-- Despide una mini-ficha viva «hasta descansar». Devuelve su nombre si se despidió.
create function public.mini_rest_duration(p_sheet_id uuid)
returns text
language sql
volatile
security definer
set search_path = ''
as $$
  update public.character_sheets s
  set dismissed_at = now(), updated_at = now()
  where s.id = p_sheet_id and s.kind = 'mini' and s.dismissed_at is null and s.duration_kind = 'rest'
  returning s.name;
$$;

revoke all on function public.sheet_round_step(uuid, text), public.sheet_rest_step(uuid, text),
  public.mini_round_duration(uuid), public.mini_rest_duration(uuid) from public, anon, authenticated;

-- Pasa una ronda. Devuelve {expired: [nombres de temporales que vencieron], recovered: usos recuperados,
-- minisEnded: [nombres de mini-fichas que terminaron]}; con las mini-fichas de un personaje se suman sus temporales y usos.
create function public.advance_sheet_round(p_sheet_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets;
  v_step jsonb;
  v_expired text[];
  v_recovered integer;
  v_ended text[] := '{}';
  v_name text;
  v_mini record;
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  select * into v_sheet from public.character_sheets where id = p_sheet_id for update;
  if v_sheet.kind = 'model' then
    raise exception 'Un modelo no pasa rondas' using errcode = '22023';
  end if;

  v_step := public.sheet_round_step(p_sheet_id, public.sheet_viewer(p_sheet_id));
  v_expired := array(select jsonb_array_elements_text(v_step -> 'expired'));
  v_recovered := (v_step ->> 'recovered')::integer;

  if v_sheet.kind = 'mini' then
    v_name := public.mini_round_duration(p_sheet_id);
    if v_name is not null then
      v_ended := array_append(v_ended, v_name);
    end if;
  else
    for v_mini in
      select m.id from public.character_sheets m
      where m.kind = 'mini' and m.owner_participation_id = v_sheet.participation_id and m.dismissed_at is null
      order by m.id for update
    loop
      v_step := public.sheet_round_step(v_mini.id, public.sheet_viewer(v_mini.id));
      v_expired := v_expired || array(select jsonb_array_elements_text(v_step -> 'expired'));
      v_recovered := v_recovered + (v_step ->> 'recovered')::integer;
      v_name := public.mini_round_duration(v_mini.id);
      if v_name is not null then
        v_ended := array_append(v_ended, v_name);
      end if;
      perform public.sheet_touch_session(v_mini.id);
      perform public.sheet_notify(v_mini.id);
    end loop;
    perform public.mini_notify_owner(v_sheet.participation_id);
  end if;

  perform public.sheet_touch_session(p_sheet_id);
  return jsonb_build_object('expired', to_jsonb(v_expired), 'recovered', v_recovered, 'minisEnded', to_jsonb(v_ended));
end;
$$;

-- Descansar. Devuelve {ended: efectos apagados, recovered: usos recuperados, minisEnded: mini-fichas que terminaron}.
create function public.rest_sheet(p_sheet_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets;
  v_step jsonb;
  v_ended_effects integer;
  v_recovered integer;
  v_ended text[] := '{}';
  v_name text;
  v_mini record;
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  select * into v_sheet from public.character_sheets where id = p_sheet_id for update;
  if v_sheet.kind = 'model' then
    raise exception 'Un modelo no descansa' using errcode = '22023';
  end if;

  v_step := public.sheet_rest_step(p_sheet_id, public.sheet_viewer(p_sheet_id));
  v_ended_effects := (v_step ->> 'ended')::integer;
  v_recovered := (v_step ->> 'recovered')::integer;

  if v_sheet.kind = 'mini' then
    v_name := public.mini_rest_duration(p_sheet_id);
    if v_name is not null then
      v_ended := array_append(v_ended, v_name);
    end if;
  else
    for v_mini in
      select m.id from public.character_sheets m
      where m.kind = 'mini' and m.owner_participation_id = v_sheet.participation_id and m.dismissed_at is null
      order by m.id for update
    loop
      v_step := public.sheet_rest_step(v_mini.id, public.sheet_viewer(v_mini.id));
      v_ended_effects := v_ended_effects + (v_step ->> 'ended')::integer;
      v_recovered := v_recovered + (v_step ->> 'recovered')::integer;
      v_name := public.mini_rest_duration(v_mini.id);
      if v_name is not null then
        v_ended := array_append(v_ended, v_name);
      end if;
      perform public.sheet_touch_session(v_mini.id);
      perform public.sheet_notify(v_mini.id);
    end loop;
    perform public.mini_notify_owner(v_sheet.participation_id);
  end if;

  perform public.sheet_touch_session(p_sheet_id);
  return jsonb_build_object('ended', v_ended_effects, 'recovered', v_recovered, 'minisEnded', to_jsonb(v_ended));
end;
$$;

revoke all on function public.advance_sheet_round(uuid), public.rest_sheet(uuid) from public, anon;
grant execute on function public.advance_sheet_round(uuid), public.rest_sheet(uuid) to authenticated;

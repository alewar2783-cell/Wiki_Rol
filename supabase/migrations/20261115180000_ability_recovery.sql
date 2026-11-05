-- Fichas modulares, parte 4 (Habilidades): los usos propios se recuperan al pasar la ronda o al descansar.
--
-- «Pasó una ronda» devuelve a su máximo los usos de las habilidades que se recuperan cada ronda; «Descansé»
-- devuelve los de las que se recuperan al descansar y los de cada ronda; las de «a mano» no cambian. Las dos
-- funciones ahora cuentan lo recuperado, para avisarlo. Lo que recupera una habilidad oculta no se cuenta para
-- quien no es el GM (el aviso no debe delatarla), pero se recupera igual.

drop function public.advance_sheet_round(uuid);
drop function public.rest_sheet(uuid);

-- Devuelve a su máximo los usos de las habilidades con alguna de esas recuperaciones. Cuenta los usos
-- recuperados que quien mira puede ver.
create function public.recover_ability_uses(p_sheet_id uuid, p_recoveries text[], p_viewer text)
returns integer
language sql
volatile
security definer
set search_path = ''
as $$
  with recovered as (
    update public.sheet_abilities a
    set uses_current = a.uses_max
    from (select id, uses_max - uses_current as gained
          from public.sheet_abilities
          where sheet_id = p_sheet_id and deleted_at is null and uses_max is not null
            and uses_current < uses_max and recovery = any (p_recoveries)
          for update) old
    where a.id = old.id
    returning old.gained, a.is_hidden
  )
  select coalesce(sum(gained) filter (where p_viewer = 'gm' or not is_hidden), 0)::integer from recovered;
$$;
revoke all on function public.recover_ability_uses(uuid, text[], text) from public, anon, authenticated;

-- Pasa una ronda: a los activos por rondas les descuenta una (los que llegan a 0 se apagan) y las habilidades
-- «cada ronda» recuperan sus usos. Devuelve {expired: [nombres que vencieron], recovered: usos recuperados}.
create function public.advance_sheet_round(p_sheet_id uuid)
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
  perform public.sheet_item_assert_writer(p_sheet_id);
  with stepped as (
    update public.sheet_temp_effects
    set rounds_left = greatest(rounds_left - 1, 0), is_active = rounds_left - 1 > 0,
        updated_by = (select auth.uid()), updated_at = now()
    where sheet_id = p_sheet_id and duration_kind = 'rounds' and is_active
    returning name, is_active, position, created_at
  )
  select coalesce(array_agg(name order by position, created_at) filter (where not is_active), '{}')
  into v_expired from stepped;
  v_recovered := public.recover_ability_uses(p_sheet_id, array['round'], public.sheet_viewer(p_sheet_id));
  perform public.sheet_touch_session(p_sheet_id);
  return jsonb_build_object('expired', to_jsonb(v_expired), 'recovered', v_recovered);
end;
$$;

-- Descansar: apaga los efectos «hasta descansar» y las habilidades «al descansar» y «cada ronda» recuperan sus
-- usos. Devuelve {ended: cuántos efectos se apagaron, recovered: usos recuperados}.
create function public.rest_sheet(p_sheet_id uuid)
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
  perform public.sheet_item_assert_writer(p_sheet_id);
  with rested as (
    update public.sheet_temp_effects
    set is_active = false, updated_by = (select auth.uid()), updated_at = now()
    where sheet_id = p_sheet_id and duration_kind = 'rest' and is_active
    returning 1
  )
  select count(*) into v_ended from rested;
  v_recovered := public.recover_ability_uses(p_sheet_id, array['rest', 'round'], public.sheet_viewer(p_sheet_id));
  perform public.sheet_touch_session(p_sheet_id);
  return jsonb_build_object('ended', v_ended, 'recovered', v_recovered);
end;
$$;

revoke all on function public.advance_sheet_round(uuid), public.rest_sheet(uuid) from public, anon;
grant execute on function public.advance_sheet_round(uuid), public.rest_sheet(uuid) to authenticated;

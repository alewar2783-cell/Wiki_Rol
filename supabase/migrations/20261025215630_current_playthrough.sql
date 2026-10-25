-- F1.8: partida en curso del GM (HIER-09). Es el contexto para "Revelar a la partida en curso"
-- (PERM-01b) y, más adelante, para la tirada, la sesión y la niebla de guerra.
-- Las partidas no son secretas para los miembros (W-06), así que no hace falta esconder la columna.

alter table public.world_members add column current_playthrough_id uuid;

alter table public.world_members
  add constraint world_members_current_playthrough_fkey
  foreign key (current_playthrough_id, world_id)
  references public.playthroughs (id, world_id)
  on delete set null (current_playthrough_id);

-- Cada uno elige su propia partida en curso, y solo el GM la usa
create function public.set_current_playthrough(p_world_id uuid, p_playthrough_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM elige la partida en curso' using errcode = '42501';
  end if;

  update public.world_members
  set current_playthrough_id = p_playthrough_id
  where world_id = p_world_id and user_id = (select auth.uid());
end;
$$;

revoke execute on function public.set_current_playthrough(uuid, uuid) from public, anon;
grant execute on function public.set_current_playthrough(uuid, uuid) to authenticated;

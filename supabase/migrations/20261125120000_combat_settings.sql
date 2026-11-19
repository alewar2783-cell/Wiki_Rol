-- Simulador de combate (parte 1): qué sistema de combate usa el mundo y qué campo de la ficha es cada stat.
alter table public.worlds
  add column combat_system text not null default 'none' check (combat_system in ('none', 'rolleandou')),
  add column combat_stat_map jsonb not null default '{}' check (jsonb_typeof(combat_stat_map) = 'object');

create function public.set_world_combat_settings(p_world_id uuid, p_system text, p_stat_map jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_entry record;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM cambia esto' using errcode = '42501';
  end if;
  if p_system is null or p_system not in ('none', 'rolleandou') then
    raise exception 'El sistema de combate no es válido' using errcode = '22023';
  end if;
  if p_stat_map is null or jsonb_typeof(p_stat_map) <> 'object' then
    raise exception 'El mapa de stats no es válido' using errcode = '22023';
  end if;
  for v_entry in select key, value from jsonb_each(p_stat_map) loop
    if v_entry.key not in ('v', 'precision', 'f', 'dmg', 'dmgD', 'dmgM', 'hp', 'mana')
       or jsonb_typeof(v_entry.value) <> 'string'
       or (v_entry.value #>> '{}') !~ '^[a-z0-9_]{1,40}$' then
      raise exception 'El mapa de stats no es válido' using errcode = '22023';
    end if;
  end loop;
  update public.worlds set combat_system = p_system, combat_stat_map = p_stat_map where id = p_world_id;
end;
$$;
revoke all on function public.set_world_combat_settings(uuid, text, jsonb) from public, anon;
grant execute on function public.set_world_combat_settings(uuid, text, jsonb) to authenticated;

-- F4.6: lore de campaña (HIER-10). Una página puede ser del mundo (común a todo), de una
-- campaña (común a sus partidas) o de una partida (pages.campaign_id / playthrough_id, desde
-- F1.5). El ámbito no cambia quién la ve (eso lo decide su visibilidad), pero sí lo que sabe
-- cada personaje: lo de otra campaña u otra partida sale con "¡El personaje no sabe esto!"
-- (PERM-10, known_by_active). Aquí se añade su insignia (las claves foráneas de pages ya
-- obligan a que la campaña o la partida sean de este mundo).

-- Las insignias de una página: su expansión (F4.5) y su ámbito. Las campañas y partidas no son
-- secretas para los miembros del mundo (W-06).
create or replace function public.get_page_badges(p_page_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page public.pages;
begin
  select * into v_page from public.pages where id = p_page_id;
  if v_page.id is null then
    return null;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  if not public.acts_as_gm(v_page.world_id) and (
       v_page.deleted_at is not null
       or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                             v_page.owner_user_id)) then
    return null;
  end if;
  return jsonb_build_object(
    'expansion', (select jsonb_strip_nulls(jsonb_build_object('id', x.id, 'name', x.name, 'icon', x.icon))
                  from public.expansions x where x.id = v_page.expansion_id),
    'scope', coalesce(
      (select jsonb_build_object('kind', 'campaign', 'id', c.id, 'name', c.name)
       from public.campaigns c where c.id = v_page.campaign_id),
      (select jsonb_build_object('kind', 'playthrough', 'id', pt.id, 'name', c.name || ' · ' || pt.name)
       from public.playthroughs pt join public.campaigns c on c.id = pt.campaign_id
       where pt.id = v_page.playthrough_id)));
end;
$$;

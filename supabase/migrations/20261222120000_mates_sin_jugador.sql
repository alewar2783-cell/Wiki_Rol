-- Fuga: la lista de compañeros a quienes dar objetos (`mates` de get_sheet_items) traía también a los personajes sin
-- jugador (los NPC que el GM importa y todavía no asignó): su nombre y el id de su ficha le llegaban a cualquier jugador
-- de la partida. Un jugador no debe saber que existen (spec 2026-12-21-gm-asigna-fichas-design.md).
-- Solo cambia el filtro de `mates`: el GM (sin «Ver como») los sigue viendo; quien juega, solo personajes con jugador.

create or replace function public.get_sheet_items(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id, p_as_participation);
  v_mate boolean := v_viewer = 'mate';
  v_options jsonb;
  v_items jsonb;
  v_types jsonb;
  v_rarities jsonb;
begin
  if v_viewer is null or (v_mate and not public.sheet_objects_public(p_sheet_id)) then
    return null;
  end if;
  -- Los moldes son del GM: las listas le llegan a quien edita por acá
  select t.definition -> 'itemOptions' into v_options
  from public.character_sheets s
  join public.sheet_templates t on t.id = s.template_id
  where s.id = p_sheet_id;

  select coalesce(jsonb_agg(public.sheet_item_json(i, not v_mate) order by i.position, i.id), '[]') into v_items
  from public.sheet_items i
  where i.sheet_id = p_sheet_id and i.deleted_at is null and i.pending_to_sheet_id is null;

  if v_mate then
    -- Solo las opciones en uso, en el orden del molde; lo que ya no está en la lista no tiene color
    select coalesce(jsonb_agg(o), '[]') into v_types
    from jsonb_array_elements_text(coalesce(v_options -> 'types', '[]')) with ordinality as t(o, n)
    where exists (select 1 from jsonb_array_elements(v_items) as it where it -> 'types' ? o);
    select coalesce(jsonb_agg(o), '[]') into v_rarities
    from jsonb_array_elements_text(coalesce(v_options -> 'rarities', '[]')) with ordinality as t(o, n)
    where exists (select 1 from jsonb_array_elements(v_items) as it where it ->> 'rarity' = o);
  else
    v_types := coalesce(v_options -> 'types', '[]');
    v_rarities := coalesce(v_options -> 'rarities', '[]');
  end if;

  return jsonb_build_object(
    'items', v_items,
    'deleted', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(public.sheet_item_json(i) order by i.deleted_at desc, i.id)
      from public.sheet_items i
      where i.sheet_id = p_sheet_id and i.deleted_at is not null), '[]') end,
    'outgoing', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity,
                                          'toCharacter', c.name) order by i.position, i.id)
      from public.sheet_items i
      join public.character_sheets s on s.id = i.pending_to_sheet_id
      join public.participations pa on pa.id = s.participation_id
      join public.characters c on c.id = pa.character_id
      where i.sheet_id = p_sheet_id and i.deleted_at is null), '[]') end,
    'incoming', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity,
                                          'types', to_jsonb(i.types), 'rarity', i.rarity,
                                          'fromCharacter', c.name) order by i.position, i.id)
      from public.sheet_items i
      join public.character_sheets s on s.id = i.sheet_id
      join public.participations pa on pa.id = s.participation_id
      join public.characters c on c.id = pa.character_id
      where i.pending_to_sheet_id = p_sheet_id and i.deleted_at is null), '[]') end,
    'options', jsonb_build_object('types', v_types, 'rarities', v_rarities,
      'colors', coalesce((
        select jsonb_object_agg(c.key, c.value)
        from jsonb_each(coalesce(v_options -> 'colors', '{}')) as c
        where not v_mate or v_types ? c.key or v_rarities ? c.key), '{}')),
    'mates', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('sheetId', other.id, 'characterName', c.name) order by c.name, other.id)
      from public.character_sheets s
      join public.participations pa on pa.id = s.participation_id
      join public.participations other_pa on other_pa.playthrough_id = pa.playthrough_id and other_pa.id <> pa.id
      join public.character_sheets other on other.participation_id = other_pa.id
      join public.characters c on c.id = other_pa.character_id
      where s.id = p_sheet_id and public.page_is_live(other.page_id)
        -- sin jugador todavía: solo el GM sabe que existe (quien mira como un jugador, no)
        and (v_viewer = 'gm' or public.character_has_player(other_pa.character_id))
        and exists (select 1 from public.sheet_modules m
                    where m.sheet_id = other.id and m.key = 'objetos' and m.archived_at is null)), '[]') end);
end;
$$;

revoke all on function public.get_sheet_items(uuid, uuid) from public, anon;
grant execute on function public.get_sheet_items(uuid, uuid) to authenticated;

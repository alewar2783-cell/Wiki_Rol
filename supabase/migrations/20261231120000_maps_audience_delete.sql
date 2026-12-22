-- Borrar una campaña, partida, personaje o participación nombrada en la audiencia de un mapa, una capa
-- o un pin fallaba con 23514 (lo que 20261216120000 arregló en las demás tablas).
-- La visibilidad sigue siendo "custom": si la lista queda vacía, solo la ve el GM. Borrar nunca abre nada.
-- Autorizado por el dueño el 2026-12-22 (docs/ROADMAP.md, punto 8): toca visible_to en maps / map_layers / map_pins. No toca map_fog.

-- 1) Igual que en 20261220120000, más las tres tablas de mapas
-- y la salida si el mundo ya se borró (antes, una página con dos audiencias impedía borrar su mundo)
-- DEFINER: la llama un disparador y tiene que alcanzar todas las filas del mundo.
create or replace function public.prune_deleted_audience()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Si se está borrando el mundo entero, sus filas se van solas: reescribirlas daría 23503
  if not exists (select 1 from public.worlds where id = old.world_id) then
    return old;
  end if;
  update public.pages set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.blocks set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.property_definitions set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.page_property_values set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.infobox_images set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.links set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.timelines set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.timeline_events set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.boards set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.anchors set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.board_nodes set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.board_edges set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.maps set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.map_layers set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.map_pins set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  return old;
end;
$$;

-- 2) Limpieza única (solo con la opción A): saca los ids que ya no existen.
-- De abajo hacia arriba: un cambio en el mapa revalida sus capas y pines, que ya tienen que estar limpios.
update public.map_pins t
set visible_to = array(select a.id from unnest(t.visible_to) as a(id)
                       where public.audiences_belong_to_world(t.world_id, array[a.id]))
where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);

update public.map_layers t
set visible_to = array(select a.id from unnest(t.visible_to) as a(id)
                       where public.audiences_belong_to_world(t.world_id, array[a.id]))
where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);

update public.maps t
set visible_to = array(select a.id from unnest(t.visible_to) as a(id)
                       where public.audiences_belong_to_world(t.world_id, array[a.id]))
where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);

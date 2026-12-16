-- Borrar una campaña, partida, personaje o participación que está nombrada en una audiencia
-- "custom" fallaba con 23514: al borrarla, el disparador que recalcula quién ve cada cosa volvía a
-- validar la lista, y esa lista todavía nombraba a algo que ya no existe.
--
-- Regla: ANTES de borrar una audiencia, su id sale de todas las listas "visible_to". La visibilidad
-- sigue siendo "custom": si la lista queda vacía, solo la ve el GM. Borrar nunca abre nada.
--
-- No toca maps / map_layers / map_pins (tienen el mismo problema; queda para otra tarea).

create function public.prune_deleted_audience()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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
  return old;
end;
$$;

create trigger campaigns_before_delete_prune_audience before delete on public.campaigns
  for each row execute function public.prune_deleted_audience();
create trigger playthroughs_before_delete_prune_audience before delete on public.playthroughs
  for each row execute function public.prune_deleted_audience();
create trigger characters_before_delete_prune_audience before delete on public.characters
  for each row execute function public.prune_deleted_audience();
create trigger participations_before_delete_prune_audience before delete on public.participations
  for each row execute function public.prune_deleted_audience();

revoke all on function public.prune_deleted_audience() from public, anon, authenticated;

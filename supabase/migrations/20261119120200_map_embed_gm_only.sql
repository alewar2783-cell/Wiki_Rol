-- F8b, Tarea 9: el bloque `map_embed` («Mapa» en una página) es solo del GM, igual que el de audio.
-- Los jugadores sí escriben bloques en sus diarios y notas: sin esto uno podría pegar en su entrada un bloque `map_embed`
-- con el id de un mapa oculto que alguna vez vio. Ocultar «Mapa» del menú «/» del jugador es solo cosmético; esto lo hace
-- valer en la base. Se extiende el disparador de F8a (`blocks_audio_gm_only`, que ya está puesto en `public.blocks`)
-- reemplazando solo la función; el tipo de bloque es `text`, así que no hace falta tocar ningún enum.
-- (auth.uid() nulo = el propio servidor, p. ej. el seed o las migraciones.)

create or replace function public.blocks_audio_gm_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.type in ('audio', 'map_embed')
     and (select auth.uid()) is not null
     and not (new.world_id = any (public.my_gm_world_ids())) then
    raise exception 'solo el GM puede poner audios y mapas' using errcode = '42501';
  end if;
  return new;
end;
$$;

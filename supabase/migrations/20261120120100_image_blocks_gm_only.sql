-- F9a, Tarea 6: el bloque `image` también es solo del GM (hueco de F8: audio y mapa ya lo eran).
-- Los jugadores escriben bloques en sus diarios, notas y páginas de objetos. Ocultar «Imagen» del menú «/» del jugador
-- es solo cosmético; esto lo hace valer en la base. Se reemplaza la función del disparador de F8a
-- (`blocks_audio_gm_only`, ya puesto en `public.blocks`); el tipo de bloque es `text`, no hay enum que tocar.
--
-- Diferencia con audio y mapa: las imágenes que escribe el GM en páginas de objetos, habilidades y plantillas de ficha
-- SÍ se copian a los jugadores (copy_item_page, sheet_copy_content, build_participation_sheet, join_playthrough...).
-- Esas funciones son `security definer`, pero `auth.uid()` sigue siendo el del jugador, así que mirar solo `auth.uid()`
-- rompería al jugador que toma un objeto con ilustración. Por eso la rama de `image` solo bloquea las escrituras del
-- CLIENTE: apply_block_ops (security invoker) y PostgREST corren como el rol `authenticated` (current_user =
-- 'authenticated'), mientras que dentro de una función `security definer` current_user es su dueño.
--
-- Pendiente conocido (NO se arregla aquí): las ramas de `audio` y `map_embed` siguen mirando solo `auth.uid()`, así que
-- en teoría una copia security definer de un bloque de audio o de mapa del GM fallaría para un jugador. Se dejan
-- byte a byte como estaban (sus tests simulan al jugador con el rol `postgres`).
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
    raise exception 'solo el GM puede poner audios, mapas e imágenes' using errcode = '42501';
  end if;
  if new.type = 'image'
     and (select auth.uid()) is not null
     and current_user = 'authenticated'
     and not (new.world_id = any (public.my_gm_world_ids())) then
    raise exception 'solo el GM puede poner audios, mapas e imágenes' using errcode = '42501';
  end if;
  return new;
end;
$$;

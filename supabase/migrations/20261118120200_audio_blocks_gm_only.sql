-- F8a, revisión final: solo el GM del mundo pone bloques de audio.
-- Los jugadores sí escriben bloques en sus diarios y notas, y sin esto uno podría pegar en su entrada de diario un bloque
-- `audio` que apunte al id de un audio oculto que alguna vez vio: ese bloque, visible para él, le abriría el archivo
-- (can_read_asset). Ocultar «Audio» del menú de bloques del jugador es solo cosmético; esto lo hace valer en la base.
-- (auth.uid() nulo = el propio servidor, p. ej. el seed o las migraciones.)

create function public.blocks_audio_gm_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.type = 'audio'
     and (select auth.uid()) is not null
     and not (new.world_id = any (public.my_gm_world_ids())) then
    raise exception 'solo el GM puede poner audios' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger blocks_audio_gm_only
  before insert or update of type, content on public.blocks
  for each row execute function public.blocks_audio_gm_only();

-- Mazmorras, etapa 1: el bloque `dungeon_embed` («Mazmorra» en una página) es solo del GM, igual que `audio`,
-- `map_embed` e `image`.
--
-- Los jugadores escriben bloques en sus diarios, notas y páginas de objetos. Sin esto uno podría pegar en su página un
-- bloque `dungeon_embed` con el id de una mazmorra del GM (el bloque se dibuja con la sesión de quien lo lee y a un
-- jugador le llega «Mazmorra no disponible», pero el bloque no debería poder existir). Se reemplazan las dos funciones
-- de 20261120120100 (`block_restore_is_identical` y el disparador `blocks_audio_gm_only`, ya puesto en `public.blocks`)
-- con el cuerpo entero vigente más el tipo nuevo. `blocks.type` es `text` con una validación por patrón (no hay enum
-- ni lista cerrada de tipos que extender).
--
-- La regla es la de siempre: solo se bloquean las escrituras del CLIENTE (rol `authenticated`) que no es GM del mundo;
-- el servidor, las migraciones y las copias hechas por funciones `security definer` (copy_item_page, etc.) no se
-- bloquean. Excepciones inofensivas para un no-GM: (a) un UPDATE que deja el tipo igual y no cambia `dungeon_id`;
-- (b) un INSERT que es un RESTORE idéntico (el «Deshacer» tras borrar el bloque).
--
-- El mensaje del error no cambia (los tests de las etapas anteriores lo comparan tal cual).

create or replace function public.block_restore_is_identical(p_id uuid, p_page_id uuid, p_type text, p_content jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.blocks b
    where b.id = p_id
      and b.page_id = p_page_id
      and b.type = p_type
      -- no sirve para sondear bloques de mundos ajenos
      and b.world_id = any (public.my_world_ids())
      and (
        select coalesce(bool_and((b.content ->> k.key) is not distinct from (p_content ->> k.key)), true)
        from unnest(case p_type
          when 'audio' then array['asset_id', 'cover_asset_id']
          when 'map_embed' then array['map_id']
          when 'dungeon_embed' then array['dungeon_id']
          else array['asset_id']
        end) as k(key)
      )
  );
$$;

-- El disparador es security invoker: lo ejecuta quien escribe, así que necesita poder llamar al helper.
revoke execute on function public.block_restore_is_identical(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.block_restore_is_identical(uuid, uuid, text, jsonb) to authenticated;

create or replace function public.blocks_audio_gm_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.type in ('audio', 'map_embed', 'image', 'dungeon_embed')
     and (select auth.uid()) is not null
     and current_user = 'authenticated'
     and not (new.world_id = any (public.my_gm_world_ids())) then
    -- (a) editar el resto del contenido (pie de foto, etc.) sin cambiar a qué archivo/mapa/mazmorra apunta
    if tg_op = 'UPDATE'
       and new.type = old.type
       and (
         select coalesce(bool_and((new.content ->> k.key) is not distinct from (old.content ->> k.key)), true)
         from unnest(case new.type
           when 'audio' then array['asset_id', 'cover_asset_id']
           when 'map_embed' then array['map_id']
           when 'dungeon_embed' then array['dungeon_id']
           else array['asset_id']
         end) as k(key)
       ) then
      return new;
    end if;
    -- (b) deshacer un borrado: reinsertar exactamente la fila que ya existe
    if tg_op = 'INSERT'
       and public.block_restore_is_identical(new.id, new.page_id, new.type, new.content) then
      return new;
    end if;
    raise exception 'solo el GM puede poner audios, mapas e imágenes' using errcode = '42501';
  end if;
  return new;
end;
$$;

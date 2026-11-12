-- F9a, Tarea 6: el bloque `image` también es solo del GM (hueco de F8: audio y mapa ya lo eran), y la regla de los tres
-- tipos (`audio`, `map_embed`, `image`) se afina para que no rompa las copias ni el deshacer.
--
-- Los jugadores escriben bloques en sus diarios, notas y páginas de objetos. Ocultar «Audio», «Mapa» e «Imagen» del menú
-- «/» del jugador es solo cosmético; esto lo hace valer en la base. Se reemplaza la función del disparador de F8a
-- (`blocks_audio_gm_only`, ya puesto en `public.blocks`); el tipo de bloque es `text`, no hay enum que tocar.
--
-- Regla (la misma para los tres tipos): solo se bloquean las escrituras del CLIENTE que no es GM del mundo. El cliente
-- (apply_block_ops es security invoker; PostgREST) corre como el rol `authenticated` (current_user = 'authenticated'),
-- mientras que dentro de una función `security definer` current_user es su dueño, y el propio servidor (seed,
-- migraciones) no tiene sesión (auth.uid() nulo).
--
-- Por qué NO basta con mirar `auth.uid()` (como hacían las ramas de audio y mapa): las copias que se hacen en nombre de un
-- jugador (copy_item_page, sheet_copy_content, take_catalog_item, build_participation_sheet...) son `security definer`
-- pero `auth.uid()` sigue siendo el del jugador, y copian bloques de CUALQUIER tipo escritos por el GM. Con la regla
-- vieja, tomar un objeto de catálogo con un audio, un mapa o una imagen fallaba.
--
-- Excepciones inofensivas (aun siendo escritura del cliente por un no-GM):
--  (a) UPDATE que deja el tipo igual y NO cambia a qué archivo/mapa apunta el bloque (`asset_id` para imagen;
--      `asset_id` y `cover_asset_id` para audio; `map_id` para mapa). Así la jugadora puede editar el pie de foto de una
--      imagen del GM copiada a su página: apply_block_ops manda siempre type+content en `update`, y si esto fallara se
--      detendría el guardado de toda su página (el lote es atómico). Lo que el disparador protege es el ARCHIVO, no el texto.
--  (b) INSERT que es un RESTORE idéntico: ya existe una fila con el mismo id, página, tipo y mismas referencias (aunque
--      esté en la papelera). Es lo que hace «Deshacer» tras borrar ese bloque (la operación `restore` es
--      INSERT ... ON CONFLICT DO UPDATE). RLS le oculta a la jugadora las filas borradas, por eso la búsqueda la hace un
--      helper `security definer`.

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
  if new.type in ('audio', 'map_embed', 'image')
     and (select auth.uid()) is not null
     and current_user = 'authenticated'
     and not (new.world_id = any (public.my_gm_world_ids())) then
    -- (a) editar el resto del contenido (pie de foto, etc.) sin cambiar a qué archivo/mapa apunta
    if tg_op = 'UPDATE'
       and new.type = old.type
       and (
         select coalesce(bool_and((new.content ->> k.key) is not distinct from (old.content ->> k.key)), true)
         from unnest(case new.type
           when 'audio' then array['asset_id', 'cover_asset_id']
           when 'map_embed' then array['map_id']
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

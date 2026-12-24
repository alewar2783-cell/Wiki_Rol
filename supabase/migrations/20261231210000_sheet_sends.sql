-- Cambiar la ficha sin internet (T6c, NFR-04c): lo que el jugador cambió en el celular llega cuando vuelve la conexión y lo
-- confirma. Cada cambio trae un identificador propio y `sheet_sends` recuerda cuáles ya se aplicaron: repetir la lista no
-- aplica nada dos veces. La tabla no guarda el cambio, y nadie la lee ni la escribe directamente.

create table public.sheet_sends (
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- lo elige el dispositivo; la clave lleva la cuenta: nadie puede ocupar ni sondear los de otra persona
  id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  -- el objeto o la habilidad que creó: lo que se le cambió después sin conexión lo nombra por `id`
  made_id uuid,
  received_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index sheet_sends_world_idx on public.sheet_sends (world_id);
alter table public.sheet_sends enable row level security;
revoke all on public.sheet_sends from public, anon, authenticated;

-- En la auditoría del GM, «Sin conexión»
alter table public.change_batches drop constraint change_batches_via_check;
alter table public.change_batches add constraint change_batches_via_check
  check (via in ('web', 'ai', 'system', 'restore', 'offline'));

-- Aplica UN cambio llamando a la misma función que usa la web, que es la que decide si se puede y con qué topes: acá no hay
-- reglas propias. Los números llegan como diferencia y se suman a lo que haya ahora. Lo demás trae lo que se vio (`seen`): si
-- en la web ya es otra cosa, no se aplica (sheet_send_changed).
-- Primero se escribe y después se compara, a propósito: sobre algo que el jugador no puede cambiar (oculto, archivado,
-- borrado o ajeno) falla la función de siempre, y nunca se llega a decir si cambió. Quien llama deshace lo escrito.
create function public.sheet_send_apply(p_sheet_id uuid, p_change jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_do text := p_change ->> 'do';
  v_part text := p_change ->> 'part';
  v_value jsonb := p_change -> 'value';
  v_delta numeric := (p_change ->> 'delta')::numeric;
  v_target uuid := (p_change ->> 'target')::uuid;
  v_sheet uuid;
  v_old jsonb;
  v_new numeric;
  v_top numeric;
  v_coin boolean := false;
  v_made uuid;
begin
  if v_do = 'add-item' then
    v_made := public.create_sheet_item(p_sheet_id, p_change ->> 'name');
    if p_change -> 'patch' <> '{}' then
      perform public.update_sheet_item(v_made, p_change -> 'patch');
    end if;
    return v_made;
  elsif v_do = 'add-ability' then
    v_made := public.create_sheet_ability(p_sheet_id, p_change ->> 'name');
    if p_change -> 'patch' <> '{}' then
      perform public.update_sheet_ability(v_made, p_change -> 'patch');
    end if;
    return v_made;
  end if;

  -- Lo que se creó sin conexión se nombra por el identificador de su envío
  v_target := coalesce((select s.made_id from public.sheet_sends s
                        where s.user_id = (select auth.uid()) and s.id = v_target), v_target);
  if v_do = 'field' then
    select f.sheet_id, f.value -> v_part, f.config ? 'coin_value' into v_sheet, v_old, v_coin
    from public.sheet_fields f where f.id = v_target for update;
  elsif v_do in ('item', 'delete-item') then
    select i.sheet_id, to_jsonb(i) -> v_part into v_sheet, v_old
    from public.sheet_items i where i.id = v_target;
  elsif v_do in ('ability', 'delete-ability', 'use') then
    -- la app dice usesCurrent; la columna es uses_current
    select a.sheet_id, to_jsonb(a) -> lower(regexp_replace(v_part, '([A-Z])', '_\1', 'g')),
           case when v_part = 'usesCurrent' then a.uses_max end
    into v_sheet, v_old, v_top
    from public.sheet_abilities a where a.id = v_target;
  else
    raise exception 'Cambio no válido' using errcode = '22023';
  end if;
  if v_sheet is distinct from p_sheet_id then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;

  if v_do = 'delete-item' then
    perform public.delete_sheet_item(v_target);
    return null;
  elsif v_do = 'delete-ability' then
    perform public.delete_sheet_ability(v_target);
    return null;
  elsif v_do = 'use' then
    -- quedaría bajo 0 y nadie lo confirmó: no se usa, y se pregunta
    if public.use_sheet_ability(v_target, coalesce((p_change ->> 'confirm')::boolean, false),
                                coalesce(p_change -> 'maxes', '{}')) ->> 'status' = 'confirm' then
      raise exception 'sheet_send_confirm';
    end if;
    return null;
  end if;

  if v_delta is not null then
    v_new := v_delta + case when jsonb_typeof(v_old) = 'number' then (v_old #>> '{}')::numeric else 0 end;
    -- No hay monedas, cantidades ni usos negativos: gastar de más deja en cero
    if v_coin or v_do <> 'field' then
      v_new := greatest(v_new, 0);
    end if;
    v_new := least(v_new, v_top); -- recuperar usos no pasa del máximo (sin máximo, `least` lo ignora)
    v_value := to_jsonb(v_new);
  end if;
  if v_part is null or v_value is null then
    raise exception 'Cambio no válido' using errcode = '22023';
  end if;
  if v_do = 'field' then
    perform public.change_sheet_field(v_target, jsonb_build_object(v_part, v_value));
  elsif v_do = 'ability' then
    perform public.update_sheet_ability(v_target, jsonb_build_object(v_part, v_value));
  elsif v_part = 'equipped' then
    perform public.set_sheet_item_equipped(v_target, v_value = 'true');
  else
    perform public.update_sheet_item(v_target, jsonb_build_object(v_part, v_value));
  end if;
  if v_delta is null and coalesce(v_old, 'null') <> coalesce(p_change -> 'seen', 'null')
     and coalesce(v_old, 'null') <> v_value then
    raise exception 'sheet_send_changed';
  end if;
  return null;
end;
$$;

-- Recibe la lista de cambios que el jugador confirmó, en el orden en que los hizo, y responde por cada uno:
--  · applied: se aplicó, ahora o en un intento anterior;
--  · changed: en la web dice otra cosa, y hay que elegir;
--  · confirm: usar esa habilidad dejaría algo bajo 0, y hay que confirmarlo;
--  · failed: no se pudo aplicar. Nunca se dice por qué: oculto, archivado, borrado o de otro responden lo mismo.
-- Uno que no se aplica no frena a los demás. Un error que no es del cambio (un bloqueo, un corte) deshace la lista entera, y
-- el celular la repite.
create function public.receive_sheet_sends(p_sheet_id uuid, p_changes jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_world uuid;
  v_headers text := current_setting('request.headers', true);
  v_batch uuid;
  v_change jsonb;
  v_id uuid;
  v_made uuid;
  v_result text;
  v_results jsonb := '[]';
begin
  -- Solo el jugador, en la ficha de su personaje: el GM y «Ver como…» no usan la app sin conexión
  select s.world_id into v_world from public.character_sheets s where s.id = p_sheet_id and s.kind = 'character';
  if v_world is null or public.sheet_viewer(p_sheet_id) is distinct from 'owner' then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  if jsonb_typeof(p_changes) is distinct from 'array' then
    raise exception 'Lista no válida' using errcode = '22023';
  end if;
  if jsonb_array_length(p_changes) not between 1 and 500 or octet_length(p_changes::text) > 1000000
     or exists (select 1 from jsonb_array_elements(p_changes) as c
                where jsonb_typeof(c) <> 'object' or c ->> 'id' is null) then
    raise exception 'Lista no válida' using errcode = '22023';
  end if;
  -- La ficha queda tomada hasta terminar: la misma lista dos veces a la vez se aplica una sola
  perform 1 from public.character_sheets where id = p_sheet_id for update;

  -- Todo junto en la auditoría, como «Sin conexión»
  insert into public.change_batches (world_id, actor_user_id, via, kind, label)
  values (v_world, v_user, 'offline', 'system', 'Cambios hechos sin conexión')
  returning id into v_batch;
  perform set_config('request.headers',
    (coalesce(nullif(v_headers, ''), '{}')::jsonb || jsonb_build_object('x-batch-id', v_batch))::text, true);

  for v_change in select * from jsonb_array_elements(p_changes) loop
    v_id := (v_change ->> 'id')::uuid;
    if exists (select 1 from public.sheet_sends s where s.user_id = v_user and s.id = v_id) then
      v_result := 'applied';
    else
      begin
        v_made := public.sheet_send_apply(p_sheet_id, v_change);
        insert into public.sheet_sends (user_id, id, world_id, made_id) values (v_user, v_id, v_world, v_made);
        v_result := 'applied';
      exception when others then
        if sqlstate !~ '^(22|23|42501|P0001)' then
          raise;
        end if;
        v_result := case sqlerrm when 'sheet_send_changed' then 'changed' when 'sheet_send_confirm' then 'confirm'
                                 else 'failed' end;
      end;
    end if;
    v_results := v_results || jsonb_build_object('id', v_id, 'result', v_result);
  end loop;

  perform set_config('request.headers', coalesce(v_headers, ''), true);
  -- Si nada cambió no queda un lote vacío
  delete from public.change_batches b
  where b.id = v_batch and not exists (select 1 from public.audit_log a where a.batch_id = b.id);
  return v_results;
end;
$$;

revoke all on function public.sheet_send_apply(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.receive_sheet_sends(uuid, jsonb) from public, anon;
grant execute on function public.receive_sheet_sends(uuid, jsonb) to authenticated;

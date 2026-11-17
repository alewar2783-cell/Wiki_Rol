-- Mazmorras 1b: contenido generado de las salas (peligro, luz, medidas, textos y pines).
--
-- 1) `replace_floor_content` (misma firma y mismo comportamiento con los datos de siempre) acepta ahora claves
--    opcionales en cada sala: danger, light, length_text, width_text, height_text, read_aloud, description y
--    `pins` (arreglo de {dx, dy, kind, label, quantity, notes}). Sigue siendo una sola transacción, `security
--    invoker` y solo del GM: los valores fuera de rango los rechazan las restricciones y los disparadores de las
--    tablas (23514) y no se guarda nada.
-- 2) `replace_room_content(p_room_id, p_content)`: cambia el contenido de UNA sala (los mismos campos, nunca el
--    nombre, el tipo, las notas del GM ni el rectángulo) y reemplaza sus pines. Un campo que no viene no se toca;
--    la clave `pins` ausente deja los pines como están (con `[]` se borran todos). Una sala que no existe o es de
--    un mundo ajeno responde 42501, igual que `replace_floor_content` con un piso ajeno.

create or replace function public.replace_floor_content(p_floor_id uuid, p_rooms jsonb, p_doors jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_world uuid;
  v_room record;
  v_room_id uuid;
begin
  -- (bloquea el piso: dos reemplazos a la vez no se mezclan)
  select f.world_id into v_world from public.dungeon_floors f where f.id = p_floor_id for update;
  -- un piso que no existe responde igual que uno ajeno
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede reemplazar el contenido de un piso de su mundo' using errcode = '42501';
  end if;

  -- los pines se van en cascada con sus salas
  delete from public.dungeon_doors where floor_id = p_floor_id;
  delete from public.dungeon_rooms where floor_id = p_floor_id;

  -- una sala por vez, para poder colgarle sus pines (las claves que faltan toman los valores de siempre)
  for v_room in
    select r.*
    from jsonb_to_recordset(coalesce(p_rooms, '[]'::jsonb))
      as r(x integer, y integer, w integer, h integer, name text, room_type text, danger text, light text,
           length_text text, width_text text, height_text text, read_aloud text, description text, pins jsonb)
  loop
    insert into public.dungeon_rooms (world_id, floor_id, x, y, w, h, name, room_type, danger, light,
                                      length_text, width_text, height_text, read_aloud, description)
    values (v_world, p_floor_id, v_room.x, v_room.y, v_room.w, v_room.h, coalesce(v_room.name, ''),
            coalesce(v_room.room_type, 'chamber'), coalesce(v_room.danger, 'safe'), coalesce(v_room.light, 'dim'),
            coalesce(v_room.length_text, ''), coalesce(v_room.width_text, ''), coalesce(v_room.height_text, ''),
            coalesce(v_room.read_aloud, ''), coalesce(v_room.description, ''))
    returning id into v_room_id;

    insert into public.dungeon_pins (world_id, room_id, dx, dy, kind, label, quantity, notes)
    select v_world, v_room_id, q.dx, q.dy, q.kind, coalesce(q.label, ''), coalesce(q.quantity, 1), coalesce(q.notes, '')
    from jsonb_to_recordset(coalesce(v_room.pins, '[]'::jsonb))
      as q(dx integer, dy integer, kind text, label text, quantity integer, notes text);
  end loop;

  insert into public.dungeon_doors (world_id, floor_id, x, y, side, kind)
  select v_world, p_floor_id, d.x, d.y, d.side, coalesce(d.kind, 'normal')
  from jsonb_to_recordset(coalesce(p_doors, '[]'::jsonb))
    as d(x integer, y integer, side text, kind text);
end;
$$;

create function public.replace_room_content(p_room_id uuid, p_content jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_world uuid;
  v_content jsonb := coalesce(p_content, '{}'::jsonb);
begin
  -- (bloquea la sala: dos reemplazos a la vez no se mezclan)
  select r.world_id into v_world from public.dungeon_rooms r where r.id = p_room_id for update;
  -- una sala que no existe (o que no se ve) responde igual que una ajena
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede reemplazar el contenido de una sala de su mundo' using errcode = '42501';
  end if;

  update public.dungeon_rooms r
  set danger = coalesce(v_content ->> 'danger', r.danger),
      light = coalesce(v_content ->> 'light', r.light),
      length_text = coalesce(v_content ->> 'length_text', r.length_text),
      width_text = coalesce(v_content ->> 'width_text', r.width_text),
      height_text = coalesce(v_content ->> 'height_text', r.height_text),
      read_aloud = coalesce(v_content ->> 'read_aloud', r.read_aloud),
      description = coalesce(v_content ->> 'description', r.description)
  where r.id = p_room_id;

  -- con la clave «pins» (aunque sea vacía) se reemplazan todos los pines; sin ella quedan como están
  if jsonb_typeof(v_content -> 'pins') = 'array' then
    delete from public.dungeon_pins where room_id = p_room_id;
    insert into public.dungeon_pins (world_id, room_id, dx, dy, kind, label, quantity, notes)
    select v_world, p_room_id, q.dx, q.dy, q.kind, coalesce(q.label, ''), coalesce(q.quantity, 1), coalesce(q.notes, '')
    from jsonb_to_recordset(v_content -> 'pins')
      as q(dx integer, dy integer, kind text, label text, quantity integer, notes text);
  end if;
end;
$$;

revoke execute on function public.replace_floor_content(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.replace_floor_content(uuid, jsonb, jsonb) to authenticated;
revoke execute on function public.replace_room_content(uuid, jsonb) from public, anon;
grant execute on function public.replace_room_content(uuid, jsonb) to authenticated;

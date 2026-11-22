-- Mazmorras 3: la vista para JUGADORES. Es la ÚNICA puerta por la que un jugador ve algo de una mazmorra.
--
-- Los jugadores nunca leen las tablas de mazmorras (todas son solo del GM por RLS). Las dos funciones de abajo son
-- `security definer` (búsqueda de esquemas vacía), solo las ejecuta `authenticated` y devuelven ÚNICAMENTE lo que el
-- GM mostró en esa partida: nunca la descripción de la mazmorra o de una sala, las notas del GM, el peligro, las
-- medidas, las notas ni los destinos de los pines, las salas ocultas ni nada de otra partida u otro mundo.
--
-- Esto SOLO agrega objetos de mazmorras: no toca `maps`, `map_fog` ni `map_fog_events`, ni ninguna tabla anterior.
--
-- «Casilla visible» (la definición única está en `src/lib/dungeons/fog.ts`, `visibleGrid`, y aquí se reproduce):
--   · `dungeon_fog.cells[i] = '1'`            → visible (mostrada a la fuerza);
--   · `dungeon_fog.cells[i] = '0'`            → visible solo dentro de una sala con `revealed = true` en esa partida;
--   · `dungeon_fog.cells[i] = '2'`            → nunca (tapada a la fuerza, aunque su sala esté revelada);
--   · sin fila de niebla en el piso           → todo `'0'`; una niebla que no mide lo mismo que el piso también cuenta
--                                               como «sin niebla» (los disparadores ya lo impiden; es solo una red).
--
-- Quién puede llamar: quien juega en esa partida (`my_playthrough_ids()`) o el GM del mundo (vista previa). Cualquier
-- otra persona, una partida que no existe o está en la papelera, o un mundo en la papelera: 42501, sin decir nada más.
-- Una mazmorra que no es del mundo de la partida, que no existe o que no tiene nada visible responde `null` (igual
-- en los tres casos, para que nadie pueda sondear). Un `p_floor_id` que no es de esa mazmorra: 22023, pero solo si la
-- mazmorra tiene algo visible (si no, null).
--
-- Decisiones conscientes:
--   · una sala revelada pero PARCIALMENTE tapada con el pincel manda su rectángulo completo (x, y, w, h), su nombre y su
--     texto: basta una casilla visible para que se vea que la sala existe; las casillas tapadas se ven por `visible`;
--   · `dungeon_events` (los avisos del tiempo real, que ya leen quienes juegan en la partida) lleva `dungeon_id`: no
--     trae datos, solo dice qué mazmorra cambió.

-- ---------------------------------------------------------------------------
-- Ayudantes internos (nadie los ejecuta desde afuera)
-- ---------------------------------------------------------------------------

-- Verifica quién llama y devuelve el mundo de la partida. 42501 en cualquier otro caso. Un jugador entra solo con una
-- participación ACTIVA en esa partida (una que se fue o murió no da acceso); el GM del mundo siempre entra.
create function public.dungeon_player_access(p_playthrough_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select pt.world_id into v_world
  from public.playthroughs pt
  where pt.id = p_playthrough_id and pt.deleted_at is null;

  if v_world is null
     or not (v_world = any (public.my_world_ids()))
     or not (
       v_world = any (public.my_gm_world_ids())
       or (p_playthrough_id = any (public.my_playthrough_ids())
           and exists (
             select 1
             from public.participations pa
             join public.characters c on c.id = pa.character_id
             where pa.playthrough_id = p_playthrough_id and pa.status = 'active'
               and c.player_user_id = (select auth.uid())))) then
    raise exception 'No tenés acceso a esa partida' using errcode = '42501';
  end if;
  return v_world;
end;
$$;

-- Las casillas de un piso que ven los jugadores de una partida: un texto de `cols * rows` símbolos '0'/'1' (fila mayor
-- primero, índice `row * cols + col`). Reproduce `visibleGrid`. Devuelve `null` si el piso no existe.
create function public.dungeon_floor_visible(p_playthrough_id uuid, p_floor_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  with fl as (
    select f.cols, f.rows from public.dungeon_floors f where f.id = p_floor_id
  ),
  -- la niebla solo vale si mide lo mismo que el piso
  fog as (
    select g.cells
    from public.dungeon_fog g
    join fl on g.cols = fl.cols and g.rows = fl.rows
    where g.playthrough_id = p_playthrough_id and g.floor_id = p_floor_id
      and char_length(g.cells) = fl.cols * fl.rows
  ),
  -- las casillas de las salas reveladas de ESTA partida (las salas caben siempre en el piso; igual se recorta)
  inside_revealed as (
    select distinct (r.y + yy) * fl.cols + (r.x + xx) as i
    from fl
    join public.dungeon_rooms r on r.floor_id = p_floor_id
    join public.dungeon_room_states s
      on s.room_id = r.id and s.playthrough_id = p_playthrough_id and s.revealed
    cross join lateral generate_series(0, r.h - 1) as yy
    cross join lateral generate_series(0, r.w - 1) as xx
    where r.x + xx < fl.cols and r.y + yy < fl.rows
  )
  select string_agg(
           case
             when k.sym = '1' then '1'
             when k.sym = '0' and ins.i is not null then '1'
             else '0'
           end, '' order by k.i)
  from (
    -- con niebla usable: un símbolo por casilla (se parte el texto una sola vez; un `substr` por casilla sería O(n²))
    select (u.ord - 1)::int as i, u.sym
    from fog, unnest(string_to_array(fog.cells, null)) with ordinality as u(sym, ord)
    union all
    -- sin niebla usable: todo '0'
    select c.i, '0'
    from fl, generate_series(0, fl.cols * fl.rows - 1) as c(i)
    where not exists (select 1 from fog)
  ) k
  left join inside_revealed ins on ins.i = k.i;
$$;

-- ---------------------------------------------------------------------------
-- get_player_dungeon: lo que ve un jugador de una mazmorra, en una partida y un piso
-- ---------------------------------------------------------------------------
-- Forma del jsonb (claves en camelCase; es la de `src/lib/dungeons/player-types.ts`):
--   dungeon {id, name}, playthroughId,
--   floors  [{id, name, cols, rows, position}]   pisos con alguna casilla visible (por posición),
--   floorId                                      el pedido si tiene algo visible; si no, el piso del grupo (si su sala
--                                                está revelada); si no, el primero con algo visible,
--   cols, rows, visible                          del piso elegido ('0'/'1', fila mayor primero),
--   rooms   [{id, x, y, w, h, name, roomType, light, readAloud}]  solo salas reveladas con alguna casilla visible,
--   doors   [{id, x, y, side, kind, open}]       una puerta se ve si alguna de sus dos casillas es visible y, si es
--                                                secreta, el GM la reveló o la abrió (entonces llega como 'normal'),
--   pins    [{id, x, y, pinType, label, quantity, resolved}]  `player_visible` y casilla visible; los sin lugar fijo,
--                                                solo si su sala se ve (x, y nulos); x, y son casillas del piso,
--   tokens  [{id, label, col, row, colorIndex}]  fichas del piso sobre casillas visibles; `colorIndex` = orden (desde 0)
--                                                de la participación activa por `joined_at`; -1 si la ficha es suelta
--                                                o de una participación que ya no está activa (color apagado),
--   partyRoomId                                  la sala del grupo, solo si es una de `rooms` (revelada y a la vista).
create function public.get_player_dungeon(p_dungeon_id uuid, p_playthrough_id uuid, p_floor_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.dungeon_player_access(p_playthrough_id);
  v_dungeon record;
  v_floor record;
  v_each record;
  v_vis text;
  v_floors jsonb := '[]'::jsonb;
  v_floor_ids uuid[] := '{}';
  v_floor_id uuid;
  v_room_ids uuid[];
  v_party uuid;
begin
  -- una mazmorra de otro mundo, que no existe o sin nada visible: la misma respuesta (null)
  select d.id, d.name into v_dungeon
  from public.dungeons d
  where d.id = p_dungeon_id and d.world_id = v_world;
  if not found then
    return null;
  end if;

  -- los pisos con alguna casilla visible, en orden
  for v_each in
    select f.id, f.name, f.cols, f.rows, f.position
    from public.dungeon_floors f
    where f.dungeon_id = p_dungeon_id
    order by f.position collate "C", f.id
  loop
    if strpos(coalesce(public.dungeon_floor_visible(p_playthrough_id, v_each.id), ''), '1') > 0 then
      v_floors := v_floors || jsonb_build_array(jsonb_build_object(
        'id', v_each.id, 'name', v_each.name, 'cols', v_each.cols, 'rows', v_each.rows, 'position', v_each.position));
      v_floor_ids := v_floor_ids || v_each.id;
    end if;
  end loop;

  -- sin nada visible: null, pase lo que pase con el piso pedido (así un piso inválido no distingue una mazmorra de otra)
  if cardinality(v_floor_ids) = 0 then
    return null;
  end if;

  -- un piso pedido tiene que ser de esta mazmorra (uno de otra mazmorra, de otro mundo o inexistente: error igual)
  if p_floor_id is not null and not exists (
       select 1 from public.dungeon_floors f where f.id = p_floor_id and f.dungeon_id = p_dungeon_id) then
    raise exception 'Ese piso no es de esta mazmorra' using errcode = '22023';
  end if;

  -- el piso: el pedido (si tiene algo visible); si no, el del grupo (si su sala está revelada); si no, el primero
  if p_floor_id = any (v_floor_ids) then
    v_floor_id := p_floor_id;
  else
    select r.floor_id into v_floor_id
    from public.dungeon_parties pa
    join public.dungeon_rooms r on r.id = pa.room_id
    join public.dungeon_room_states s
      on s.room_id = r.id and s.playthrough_id = pa.playthrough_id and s.revealed
    where pa.playthrough_id = p_playthrough_id and pa.dungeon_id = p_dungeon_id
      and r.floor_id = any (v_floor_ids);
    if v_floor_id is null then
      v_floor_id := v_floor_ids[1];
    end if;
  end if;

  select f.cols, f.rows into v_floor from public.dungeon_floors f where f.id = v_floor_id;
  v_vis := public.dungeon_floor_visible(p_playthrough_id, v_floor_id);

  -- salas reveladas con alguna casilla visible (sin la descripción, las notas, el peligro ni las medidas)
  select coalesce(array_agg(r.id), '{}') into v_room_ids
  from public.dungeon_rooms r
  join public.dungeon_room_states s
    on s.room_id = r.id and s.playthrough_id = p_playthrough_id and s.revealed
  where r.floor_id = v_floor_id
    and exists (
      select 1
      from generate_series(0, r.h - 1) as yy, generate_series(0, r.w - 1) as xx
      where substr(v_vis, (r.y + yy) * v_floor.cols + r.x + xx + 1, 1) = '1');

  -- la sala del grupo: solo si es una de las salas que se ven en este piso
  select pa.room_id into v_party
  from public.dungeon_parties pa
  where pa.playthrough_id = p_playthrough_id and pa.dungeon_id = p_dungeon_id;
  if v_party is not null and not (v_party = any (v_room_ids)) then
    v_party := null;
  end if;

  return jsonb_build_object(
    'dungeon', jsonb_build_object('id', v_dungeon.id, 'name', v_dungeon.name),
    'playthroughId', p_playthrough_id,
    'floors', v_floors,
    'floorId', v_floor_id,
    'cols', v_floor.cols,
    'rows', v_floor.rows,
    'visible', v_vis,
    'rooms', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', r.id, 'x', r.x, 'y', r.y, 'w', r.w, 'h', r.h, 'name', r.name,
               'roomType', r.room_type, 'light', r.light, 'readAloud', r.read_aloud)
             order by r.y, r.x, r.id), '[]'::jsonb)
      from public.dungeon_rooms r
      where r.id = any (v_room_ids)),
    'doors', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', d.id, 'x', d.x, 'y', d.y, 'side', d.side,
               'kind', case when d.kind = 'secret' then 'normal' else d.kind end,
               'open', coalesce(ds.state = 'open', false))
             order by d.y, d.x, d.side, d.id), '[]'::jsonb)
      from public.dungeon_doors d
      left join public.dungeon_door_states ds
        on ds.door_id = d.id and ds.playthrough_id = p_playthrough_id
      where d.floor_id = v_floor_id
        -- una puerta secreta no se ve hasta que el GM la revela o la abre
        and (d.kind <> 'secret' or ds.state is not null)
        -- y tiene que dar a una casilla visible (a cualquiera de sus dos lados)
        and (substr(v_vis, (d.y - (d.side = 'n')::int) * v_floor.cols + d.x - (d.side = 'w')::int + 1, 1) = '1'
             or substr(v_vis, d.y * v_floor.cols + d.x + 1, 1) = '1')),
    'pins', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', p.id,
               'x', case when p.dx is null then null else r.x + p.dx end,
               'y', case when p.dy is null then null else r.y + p.dy end,
               'pinType', p.kind, 'label', p.label, 'quantity', p.quantity,
               'resolved', coalesce(ps.resolved, false))
             order by r.y, r.x, p.id), '[]'::jsonb)
      from public.dungeon_pins p
      join public.dungeon_rooms r on r.id = p.room_id
      left join public.dungeon_pin_states ps
        on ps.pin_id = p.id and ps.playthrough_id = p_playthrough_id
      where r.floor_id = v_floor_id and p.player_visible
        and (case
               when p.dx is null then r.id = any (v_room_ids)
               else substr(v_vis, (r.y + p.dy) * v_floor.cols + r.x + p.dx + 1, 1) = '1'
             end)),
    'tokens', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'label', t.label, 'col', t.col, 'row', t."row",
               'colorIndex', coalesce(ci.idx, -1))
             order by t.created_at, t.id), '[]'::jsonb)
      from public.dungeon_tokens t
      left join (
        select pa.id, (row_number() over (order by pa.joined_at, pa.id) - 1)::int as idx
        from public.participations pa
        where pa.playthrough_id = p_playthrough_id and pa.status = 'active'
      ) ci on ci.id = t.participation_id
      where t.playthrough_id = p_playthrough_id and t.dungeon_id = p_dungeon_id and t.floor_id = v_floor_id
        and substr(v_vis, t."row" * v_floor.cols + t.col + 1, 1) = '1'),
    'partyRoomId', v_party);
end;
$$;

-- ---------------------------------------------------------------------------
-- list_player_dungeons: las mazmorras del mundo de la partida con alguna casilla visible
-- ---------------------------------------------------------------------------
create function public.list_player_dungeons(p_playthrough_id uuid)
returns table (id uuid, name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.dungeon_player_access(p_playthrough_id);
begin
  return query
  select d.id, d.name
  from public.dungeons d
  where d.world_id = v_world
    and exists (
      select 1
      from public.dungeon_floors f
      where f.dungeon_id = d.id
        and case
              -- un filtro barato antes de armar la grilla: hay algún '1' pintado o alguna sala revelada en el piso
              when exists (select 1 from public.dungeon_fog g
                           where g.playthrough_id = p_playthrough_id and g.floor_id = f.id
                             and strpos(g.cells, '1') > 0)
                or exists (select 1 from public.dungeon_rooms r
                           join public.dungeon_room_states s
                             on s.room_id = r.id and s.playthrough_id = p_playthrough_id and s.revealed
                           where r.floor_id = f.id)
              then strpos(coalesce(public.dungeon_floor_visible(p_playthrough_id, f.id), ''), '1') > 0
              else false
            end)
  order by d.name, d.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos: solo `authenticated` ejecuta las dos funciones públicas; los ayudantes no los ejecuta nadie desde afuera
-- ---------------------------------------------------------------------------
revoke execute on function public.dungeon_player_access(uuid), public.dungeon_floor_visible(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.get_player_dungeon(uuid, uuid, uuid), public.list_player_dungeons(uuid)
  from public, anon;
grant execute on function public.get_player_dungeon(uuid, uuid, uuid), public.list_player_dungeons(uuid)
  to authenticated;

comment on function public.get_player_dungeon(uuid, uuid, uuid) is
  'Mazmorras 3: lo que ven los jugadores de una mazmorra en una partida y un piso (solo lo revelado). Única puerta de los jugadores.';
comment on function public.list_player_dungeons(uuid) is
  'Mazmorras 3: las mazmorras con alguna casilla visible para los jugadores de esa partida.';

-- Escribir el diario sin internet (T6b, NFR-04c): lo que se escribió en el celular llega cuando vuelve la conexión.
-- Cada cosa escrita trae un identificador propio y `journal_sends` recuerda cuáles ya llegaron: repetir un envío no duplica
-- nada. La tabla no guarda el texto, y nadie la lee ni la escribe directamente.

create table public.journal_sends (
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- lo elige el dispositivo; la clave lleva la cuenta: nadie puede ocupar ni sondear los de otra persona
  id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  -- el capítulo donde se escribió y donde quedó (sin clave foránea: pueden haberse borrado del todo)
  asked_page_id uuid,
  page_id uuid,
  -- en la web decía otra cosa: quedaron los dos textos
  clash boolean not null default false,
  received_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index journal_sends_world_idx on public.journal_sends (world_id);
alter table public.journal_sends enable row level security;
revoke all on public.journal_sends from public, anon, authenticated;

-- Recibe UNA cosa escrita sin conexión, entera o nada. Tres casos:
--  · una nota nueva (sin p_page_id ni p_block_id): va al capítulo de cuando se escribió, o abre uno;
--  · seguir un capítulo (p_page_id): va al final;
--  · cambiar un párrafo (p_block_id, con p_seen = la versión que se vio): lo cambia si en la web sigue igual; si no, queda el
--    de la web y debajo el escrito sin conexión, con p_mark.
-- Si el capítulo ya no está, va a uno nuevo. TODO lo que se agrega nace privado, también en un capítulo compartido: quien
-- escribió sin conexión no podía saber con quién estaba compartido al llegar.
-- DEFINER, como add_journal_note: solo el jugador de ese personaje, en las secciones vivas de su propio diario (lo mismo que
-- deja blocks_write_journal), y solo texto, títulos y listas.
create function public.receive_journal_send(
  p_id uuid,
  p_participation_id uuid,
  p_written_at timestamptz,
  p_title text,
  p_mark text,
  p_blocks jsonb,
  p_page_id uuid default null,
  p_block_id uuid default null,
  p_seen timestamptz default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_types constant text[] := array['paragraph', 'heading_1', 'heading_2', 'heading_3', 'quote',
                                   'bulleted_item', 'numbered_item', 'todo_item'];
  v_user uuid := (select auth.uid());
  -- un reloj adelantado no manda nada al futuro
  v_at timestamptz := least(coalesce(p_written_at, now()), now());
  v_part public.journal_owner;
  v_folder record;
  v_session uuid;
  v_block public.blocks;
  v_blocks jsonb := p_blocks;
  v_page uuid;
  v_clash boolean := false;
  v_saved boolean := false;
  v_parent uuid;
  v_prev text collate "C";
  v_next text collate "C";
  v_base text collate "C";
  v_zeros text := '';
begin
  select s.page_id, s.clash into v_page, v_clash
  from public.journal_sends s where s.user_id = v_user and s.id = p_id;
  if found then
    return jsonb_build_object('page_id', v_page, 'clash', v_clash);
  end if;

  v_part := public.journal_participation(p_participation_id, true);
  if jsonb_typeof(p_blocks) is distinct from 'array' then
    raise exception 'Envío no válido' using errcode = '22023';
  end if;
  if p_id is null
     or jsonb_array_length(p_blocks) not between 1 and 1000
     or (p_block_id is not null and jsonb_array_length(p_blocks) <> 1)
     or octet_length(p_blocks::text) > 400000
     or char_length(coalesce(p_mark, '')) > 200
     or exists (select 1 from jsonb_array_elements(p_blocks) as t(b)
                where not coalesce(b ->> 'type' = any (v_types), false)
                   or b #>> '{rich,type}' is distinct from 'doc')
     -- las menciones se ven sin conexión, pero no se escriben
     or p_blocks @? '$.** ? (@.type == "mention")' then
    raise exception 'Envío no válido' using errcode = '22023';
  end if;

  -- El cuaderno queda tomado hasta terminar: dos dispositivos a la vez no abren dos capítulos
  select id, created_at into v_folder
  from public.pages where id = v_part.journal_page_id and deleted_at is null for update;
  if v_folder.id is null then
    raise exception 'no_journal' using errcode = 'P0001', hint = 'Abre primero el diario.';
  end if;
  insert into public.journal_sends (user_id, id, world_id, asked_page_id)
  values (v_user, p_id, v_part.world_id, p_page_id)
  on conflict do nothing;
  if not found then
    -- el mismo envío llegó dos veces a la vez y el otro terminó primero
    select s.page_id, s.clash into v_page, v_clash
    from public.journal_sends s where s.user_id = v_user and s.id = p_id;
    return jsonb_build_object('page_id', v_page, 'clash', v_clash);
  end if;

  v_clash := false;
  if p_block_id is not null then
    -- por su id y no por su capítulo: si movió el día a otro, el párrafo sigue siendo el mismo
    select b.* into v_block
    from public.blocks b join public.pages p on p.id = b.page_id
    where b.id = p_block_id and p.journal_participation_id = v_part.id
      and p.kind = 'page' and p.deleted_at is null
    for update of b;
    if v_block.id is not null then
      v_page := v_block.page_id;
      if v_block.deleted_at is null and v_block.content -> 'rich' = p_blocks #> '{0,rich}' then
        v_saved := true; -- en la web ya dice lo mismo
      elsif v_block.deleted_at is null and v_block.updated_at = p_seen
            and v_block.type = any (v_types) then
        update public.blocks
        set content = content || jsonb_build_object('rich', p_blocks #> '{0,rich}'),
            updated_by = v_user
        where id = v_block.id;
        v_saved := true;
      end if;
    end if;
    if not v_saved then
      v_clash := true;
      v_blocks := jsonb_build_array(jsonb_build_object('type', 'paragraph', 'rich',
        jsonb_build_object('type', 'doc', 'content',
          jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
            jsonb_build_object('type', 'text', 'text', coalesce(nullif(btrim(p_mark), ''), '…'),
                               'marks', jsonb_build_array(jsonb_build_object('type', 'italic'))))))
          || coalesce(p_blocks #> '{0,rich,content}', '[]'))));
    end if;
  end if;

  if not v_saved then
    -- Dónde va: el capítulo del párrafo, el que se pidió, o el que lo reemplazó en un envío anterior
    if v_page is null and p_page_id is not null then
      select p.id into v_page from public.pages p
      where p.journal_participation_id = v_part.id and p.kind = 'page' and p.deleted_at is null
        and (p.id = p_page_id
             or p.id in (select s.page_id from public.journal_sends s
                         where s.user_id = v_user and s.asked_page_id = p_page_id))
      order by p.id = p_page_id desc, p.position desc
      limit 1;
    end if;

    if v_page is null then
      perform public.close_idle_sessions(v_part.playthrough_id);
      select g.id into v_session from public.game_sessions g
      where g.playthrough_id = v_part.playthrough_id and g.started_at <= v_at
        and (g.ended_at is null or g.ended_at >= v_at)
      order by g.started_at desc limit 1;
      if p_page_id is null and p_block_id is null then
        -- «El capítulo de cuando se escribió»: el de esa sesión o el de las 12 horas de antes, como la nota rápida
        select p.id into v_page from public.pages p
        where p.parent_id = v_folder.id and p.journal_participation_id = v_part.id
          and p.kind = 'page' and p.deleted_at is null
          and (p.session_id = v_session
               or (v_session is null and p.created_at <= v_at
                   and p.created_at > v_at - interval '12 hours'))
        order by p.position desc limit 1;
      end if;
      if v_page is null then
        v_page := public.create_journal_entry(p_participation_id, left(btrim(p_title), 200));
        -- con la fecha y la sesión de cuando se escribió: la nota siguiente de esa noche lo encuentra
        update public.pages
        set created_at = greatest(v_at, v_folder.created_at), session_id = v_session
        where id = v_page;
      end if;
    end if;

    -- En qué lugar: debajo del párrafo que chocó (si sigue habiendo dónde) o al final del capítulo
    if v_block.id is not null and (v_block.parent_block_id is null or exists (
         select 1 from public.blocks b
         where b.id = v_block.parent_block_id and b.deleted_at is null)) then
      v_parent := v_block.parent_block_id;
      v_prev := v_block.position;
      select min(b.position) into v_next from public.blocks b
      where b.page_id = v_page and b.parent_block_id is not distinct from v_parent
        and b.position > v_prev;
    else
      select max(b.position) into v_prev from public.blocks b
      where b.page_id = v_page and b.parent_block_id is null;
    end if;
    -- Una clave entre las dos: la anterior más «V», con los ceros que hagan falta para no pasar a la siguiente
    v_prev := coalesce(v_prev, 'a0');
    loop
      v_base := v_prev || v_zeros || 'V';
      exit when v_next is null
        or (v_base < v_next and left(v_next, length(v_base)) <> v_base);
      v_zeros := v_zeros || '0';
    end loop;

    insert into public.blocks (world_id, page_id, parent_block_id, type, content, position,
                               visibility, visible_to)
    select v_part.world_id, v_page, v_parent, b ->> 'type', jsonb_build_object('rich', b -> 'rich'),
           v_base || case when jsonb_array_length(v_blocks) = 1 then ''
                          else lpad(n::text, 4, '0') || 'V' end,
           'private', '{}'
    from jsonb_array_elements(v_blocks) with ordinality as t(b, n)
    order by n;
  end if;

  update public.journal_sends set page_id = v_page, clash = v_clash
  where user_id = v_user and id = p_id;
  return jsonb_build_object('page_id', v_page, 'clash', v_clash);
end;
$$;

revoke all on function public.receive_journal_send(uuid, uuid, timestamptz, text, text, jsonb, uuid,
  uuid, timestamptz) from public, anon;
grant execute on function public.receive_journal_send(uuid, uuid, timestamptz, text, text, jsonb, uuid,
  uuid, timestamptz) to authenticated;

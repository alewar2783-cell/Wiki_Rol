-- T10b: lo que puede leer la IA conectada (docs/PLAN-IA.md, PERMISSIONS §5.1).
-- Las funciones para la IA corren con los permisos de quien la conectó (`security invoker`): la RLS vale igual que en la web.
-- Lo que un jugador no puede leer directo de una tabla (ficha, misiones, línea de tiempo) sale de las mismas funciones que usa la web.

-- ---------------------------------------------------------------------------
-- 1. EL INTERRUPTOR: ¿la IA del GM lee los secretos? Está en un solo lugar.
--    Para apagarlo alcanza con una migración que cambie `true` por `false`: la IA del GM pasa a leer solo lo que ven todos,
--    en todas partes, y la pantalla del permiso deja de avisar que los lee.
-- ---------------------------------------------------------------------------
create function public.ai_gm_reads_secrets()
returns boolean
language sql
stable -- no «immutable»: una conexión ya abierta a la base podría seguir usando el valor viejo después de apagarlo
set search_path = ''
as $$
  select true;
$$;
revoke execute on function public.ai_gm_reads_secrets() from public, anon;
grant execute on function public.ai_gm_reads_secrets() to authenticated;

-- Toda regla del GM (RLS y funciones) pregunta acá. Apagado el interruptor, para su IA no es GM de ningún mundo.
create or replace function public.my_gm_world_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(m.world_id), '{}')
  from public.world_members m
  join public.worlds w on w.id = m.world_id
  where m.user_id = (select auth.uid()) and m.role = 'gm' and w.deleted_at is null
    and (public.ai_gm_reads_secrets() or not public.is_ai_request());
$$;

-- ---------------------------------------------------------------------------
-- 2. Topes: 60 pedidos por minuto y 300 por conversación, por conexión.
--    La base no sabe cuándo empieza un chat: una conversación es lo que se pide sin una pausa de 30 minutos.
-- ---------------------------------------------------------------------------
alter table public.agent_connections
  add column minute_started_at timestamptz,
  add column minute_requests int not null default 0,
  add column conversation_requests int not null default 0;

create or replace function public.ai_allowed_functions()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['ai_connection_status', 'ai_search', 'ai_list_pages', 'ai_read_page', 'ai_collections', 'ai_timelines',
               'ai_quests', 'ai_rolls', 'ai_my_sheet', 'ai_my_journal'];
$$;

create or replace function public.check_ai_request()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_path text := current_setting('request.path', true);
  v_connection uuid;
  v_minute int;
  v_conversation int;
begin
  -- Prueba de que el portero corrió en este pedido: sin ella no se conecta ninguna IA
  perform set_config('app.request_checked', '1', true);
  if not public.is_ai_request() then
    return;
  end if;
  if v_path = any (select unnest(array['/rpc/' || f, 'rpc/' || f]) from unnest(public.ai_allowed_functions()) as f) then
    v_connection := (public.ai_connection()).id;
  end if;
  -- Una sola respuesta para todo: no permitido, cortada, vencida o inexistente.
  -- Un pedido de solo lectura (GET) no se puede contar: tampoco pasa
  if v_connection is null or current_setting('transaction_read_only') = 'on' then
    raise insufficient_privilege using message = 'AI_NOT_ALLOWED';
  end if;

  update public.agent_connections c set
    last_used_at = now(),
    minute_started_at = case when c.minute_started_at > now() - interval '1 minute' then c.minute_started_at else now() end,
    minute_requests = case when c.minute_started_at > now() - interval '1 minute' then c.minute_requests else 0 end + 1,
    conversation_requests = case when c.last_used_at > now() - interval '30 minutes' then c.conversation_requests else 0 end + 1
  where c.id = v_connection
  returning c.minute_requests, c.conversation_requests into v_minute, v_conversation;
  -- Al pasarse se deshace lo anotado: la cuenta queda en el tope hasta que se cumpla el minuto o la pausa
  if v_minute > 60 then
    raise exception using errcode = 'PT429', message = 'AI_TOO_FAST';
  elsif v_conversation > 300 then
    raise exception using errcode = 'PT429', message = 'AI_CONVERSATION_LIMIT';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Lo que comparten todas las herramientas.
-- ---------------------------------------------------------------------------
-- El mundo de esta conexión; nulo para una persona. Es lo único que decide de qué mundo se lee.
create function public.ai_world_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select (public.ai_connection()).world_id;
$$;

-- Las páginas que puede leer la IA: las que ve la persona (RLS), en el mundo de la conexión, fuera de la papelera.
-- Sin los diarios de los demás: ni los compartidos, ni los que ve el GM. Quien los escribió no eligió mandarlos a una IA.
create function public.ai_pages()
returns table (id uuid, title text, kind public.page_kind, parent_id uuid, collection_id uuid,
               journal_participation_id uuid, page_position text, created_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, p.title, p.kind, p.parent_id, p.collection_id, p.journal_participation_id, p.position::text, p.created_at
  from public.pages p
  where p.world_id = (select public.ai_world_id())
    and p.kind in ('page', 'folder')
    and (p.journal_participation_id is null
         or p.journal_participation_id = any ((select public.my_participation_ids())::uuid[]))
    and public.page_is_live(p.id);
$$;

-- Las mismas, como {id: título}: para nombrar la página de un evento o de una misión sin buscarlas de a una.
create function public.ai_page_titles()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(a.id, a.title), '{}') from public.ai_pages() a;
$$;

-- Una página nombrada en otra parte: su id y título, o que hay algo que no se ve («???»).
create function public.ai_page_ref(p_page jsonb, p_titles jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when p_page is null or jsonb_typeof(p_page) <> 'object' then null
    when p_titles ? (p_page ->> 'id') then jsonb_build_object('id', p_page ->> 'id', 'title', p_titles ->> (p_page ->> 'id'))
    else '{"hidden": true}' end;
$$;

-- El tamaño máximo de una respuesta: hasta 60 000 letras o 200 cosas desde `p_from`. `next` dice desde dónde seguir.
create function public.ai_slice(p_items jsonb, p_from int)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  with item as (
    select value, (ordinality - 1)::int as n, length(value::text) as size
    from jsonb_array_elements(coalesce(p_items, '[]')) with ordinality
    where ordinality > greatest(coalesce(p_from, 0), 0)
  ), measured as (
    select item.*, sum(size) over (order by n) as total, row_number() over (order by n) as rn from item
  ), kept as (
    -- la primera va siempre, para poder avanzar; si sola ya se pasa, se dice que es muy larga
    select n, case when size > 60000 then '{"too_long": true}'::jsonb else value end as value
    from measured where rn = 1 or (total <= 60000 and rn <= 200)
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(value order by n) from kept), '[]'),
    'next', (select min(n) from measured where n > (select max(n) from kept)));
$$;

-- El valor de una propiedad en palabras. Una fecha va como viene ({day, precision}): el servidor la escribe con el calendario.
create function public.ai_property_value(p_type text, p_config jsonb, p_value jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case p_type
    when 'checkbox' then to_jsonb(case when p_value -> 'checked' = 'true' then 'sí' else 'no' end)
    when 'relation' then (
      select to_jsonb(string_agg(coalesce(x ->> 'title', '???'), ', '))
      from jsonb_array_elements(coalesce(p_value -> 'pages', '[]')) x)
    when 'date' then p_value
    when 'image' then null
    when 'audio' then null
    else to_jsonb(public.property_value_text(p_type::public.property_type, p_config, p_value)) end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Las herramientas. Todas: solo el mundo de la conexión; lo oculto, lo ajeno y lo inexistente dan nulo por igual;
--    y ninguna es «stable», porque PostgREST la correría en solo lectura y el portero no podría contar el pedido.
-- ---------------------------------------------------------------------------
create function public.ai_search(p_query text)
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $$
  select jsonb_build_object('items', coalesce(jsonb_agg(
           jsonb_build_object('id', f.id, 'title', f.title, 'text', f.text) order by f.rank desc, f.title), '[]'))
  from (
    select a.id, a.title, translate(s.snippet, '⟦⟧', '') as text, s.rank
    from public.search_world(public.ai_world_id(), left(p_query, 200), null, 50) s
    join public.ai_pages() a on a.id = s.page_id
    order by s.rank desc, a.title
    limit 20
  ) f;
$$;

-- El índice: lo que hay en una carpeta, o en el primer nivel. Una página dentro de algo que no se ve sale en el primer nivel.
create function public.ai_list_pages(p_folder_id uuid default null, p_from int default 0)
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $$
  with visible as materialized (select * from public.ai_pages())
  select case when p_folder_id is null or exists (select 1 from visible v where v.id = p_folder_id) then
    jsonb_build_object('folder', (select v.title from visible v where v.id = p_folder_id))
    || public.ai_slice((
      select jsonb_agg(jsonb_build_object('id', v.id, 'title', v.title, 'folder', v.kind = 'folder',
                                          'has_more', exists (select 1 from visible c where c.parent_id = v.id
                                                              and c.collection_id is null))
                       order by v.page_position collate "C", v.id)
      from visible v
      where v.collection_id is null and v.journal_participation_id is null
        and case when p_folder_id is null
                 then not exists (select 1 from visible up where up.id = v.parent_id)
                 else v.parent_id = p_folder_id end), p_from) end;
$$;

create function public.ai_read_page(p_page_id uuid, p_from int default 0)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_page record;
  v_view record;
  v_infobox jsonb;
  v_properties jsonb;
  v_blocks jsonb;
begin
  select * into v_page from public.ai_pages() a where a.id = p_page_id;
  if v_page.id is null then
    return null;
  end if;
  select * into v_view from public.get_page_view(p_page_id);

  v_infobox := public.get_page_infobox(p_page_id);
  select jsonb_agg(jsonb_build_object('kind', 'property', 'label', d ->> 'label', 'value', x.value) order by n)
  into v_properties
  from jsonb_array_elements(v_infobox -> 'properties') with ordinality as t(d, n)
  cross join lateral (select public.ai_property_value(d ->> 'type', d -> 'config', nullif(d -> 'value', 'null')) as value) x
  where x.value is not null
    and exists (select 1 from public.property_definitions pd where pd.id = (d ->> 'id')::uuid); -- RLS

  -- En el orden en que se leen: cada bloque y después lo que tiene adentro
  with recursive shown as materialized (
    select b.* from public.get_page_blocks(p_page_id) b
    where exists (select 1 from public.blocks x where x.id = b.id) -- RLS
  ), tree as (
    select s.*, 0 as depth, array[s.block_position || ' ' || s.id] collate "C" as path from shown s where s.parent_block_id is null
    union all
    select s.*, t.depth + 1, t.path || (s.block_position || ' ' || s.id) from shown s join tree t on s.parent_block_id = t.id
    where t.depth < 20
  )
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'kind', 'block', 'type', t.type, 'depth', t.depth, 'content', t.content,
           'unknown', case when not t.known_by_active then true end,
           -- solo al GM: esto no lo ven todos los jugadores
           'secret', case when t.visibility <> 'all' then true end)) order by t.path)
  into v_blocks
  from tree t;

  return jsonb_build_object('id', v_page.id, 'title', v_page.title,
      'unknown', not v_view.known_by_active,
      'secret', coalesce(v_view.visibility <> 'all', false),
      'mine', v_page.journal_participation_id is not null,
      'calendar', case when v_infobox @? '$.properties[*] ? (@.type == "date")' then public.get_calendars(public.ai_world_id()) -> 0 end)
    || public.ai_slice(coalesce(v_properties, '[]') || coalesce(v_blocks, '[]'), p_from);
end;
$$;

-- Sin id: las colecciones que hay. Con id: sus entradas, con cada columna en palabras.
create function public.ai_collections(p_collection_id uuid default null, p_from int default 0)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_title text;
  v_data jsonb;
  v_columns jsonb;
begin
  if p_collection_id is null then
    return public.ai_slice((
      select jsonb_agg(jsonb_build_object('id', c.id, 'title', a.title) order by a.title, c.id)
      from public.collections c join public.ai_pages() a on a.id = c.root_page_id), p_from);
  end if;
  select a.title into v_title
  from public.collections c join public.ai_pages() a on a.id = c.root_page_id
  where c.id = p_collection_id;
  if v_title is null then
    return null;
  end if;
  v_data := public.get_collection_entries(p_collection_id);
  v_columns := v_data -> 'columns';
  return jsonb_build_object('title', v_title,
      'calendar', case when v_columns @? '$[*] ? (@.type == "date")' then public.get_calendars(public.ai_world_id()) -> 0 end)
    || public.ai_slice((
    select jsonb_agg(jsonb_build_object('id', e ->> 'id', 'title', e ->> 'title', 'cells', (
             select jsonb_agg(jsonb_build_object('label', c ->> 'label', 'value', x.value) order by cn)
             from jsonb_array_elements(v_columns) with ordinality as cols(c, cn)
             cross join lateral (select public.ai_property_value(
               c ->> 'type', c -> 'config', nullif(e -> 'cells' -> (c ->> 'id'), 'null')) as value
                                 offset 0) x -- (offset 0: que no la calcule dos veces)
             where x.value is not null)) order by n)
    from jsonb_array_elements(v_data -> 'entries') with ordinality as entries(e, n)
    where (e ->> 'id')::uuid in (select a.id from public.ai_pages() a)), p_from);
end;
$$;

-- Sin id: las líneas de tiempo que hay. Con id: sus eventos en orden, y el calendario para escribir las fechas.
create function public.ai_timelines(p_timeline_id uuid default null, p_from int default 0)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_world uuid := public.ai_world_id();
  v_lines jsonb := public.list_timelines(v_world);
  v_data jsonb;
  v_titles jsonb;
begin
  if p_timeline_id is null then
    return public.ai_slice((
      select jsonb_agg(jsonb_build_object('id', l ->> 'id', 'title', l ->> 'name', 'text', l ->> 'description') order by n)
      from jsonb_array_elements(v_lines) with ordinality as t(l, n)), p_from);
  end if;
  -- (la de otro mundo de la misma persona no está en la lista)
  if not exists (select 1 from jsonb_array_elements(v_lines) l where l ->> 'id' = p_timeline_id::text) then
    return null;
  end if;
  v_data := public.get_timeline(p_timeline_id);
  v_titles := public.ai_page_titles();
  return jsonb_build_object(
      'title', v_data #>> '{timeline,name}',
      'calendar', (select c from jsonb_array_elements(public.get_calendars(v_world)) c
                   where c ->> 'id' = v_data #>> '{timeline,calendarId}'))
    || public.ai_slice((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'title', e ->> 'title', 'text', nullif(e ->> 'summary', ''), 'start', e -> 'startDay', 'end', e -> 'endDay',
               'precision', e ->> 'precision', 'playthrough', e ->> 'playthroughName',
               'page', public.ai_page_ref(e -> 'page', v_titles),
               'secret', case when e ->> 'visibility' <> 'all' then true end)) order by n)
      from jsonb_array_elements(v_data -> 'events') with ordinality as t(e, n)), p_from);
end;
$$;

-- Las misiones: al jugador, las reveladas en sus partidas; al GM, todas con su estado en cada partida.
create function public.ai_quests(p_from int default 0)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_world uuid := public.ai_world_id();
  v_titles jsonb := public.ai_page_titles();
begin
  if v_world = any (public.my_gm_world_ids()) then
    return public.ai_slice((
      select jsonb_agg(jsonb_build_object(
               'title', q.title, 'campaign', c.name, 'requirements', q.requirements, 'rewards', q.rewards,
               'page', case when q.page_id is not null then public.ai_page_ref(jsonb_build_object('id', q.page_id), v_titles) end,
               'states', (select jsonb_agg(jsonb_build_object('playthrough', pt.name, 'status', coalesce(pq.status, 'hidden'))
                                           order by pt.name, pt.id)
                          from public.playthroughs pt
                          left join public.playthrough_quests pq on pq.playthrough_id = pt.id and pq.quest_id = q.id
                          where pt.campaign_id = c.id))
             order by c.position, c.name, q.position, q.title, q.id)
      from public.quests q join public.campaigns c on c.id = q.campaign_id
      where q.world_id = v_world), p_from); -- RLS: solo el GM
  end if;
  return public.ai_slice((
    select jsonb_agg(jsonb_build_object(
             'title', q ->> 'title', 'campaign', d ->> 'campaignName', 'requirements', q ->> 'requirements',
             'rewards', q ->> 'rewards', 'page', public.ai_page_ref(q -> 'page', v_titles),
             'states', jsonb_build_array(jsonb_build_object('playthrough', d ->> 'playthroughName', 'status', q ->> 'status')))
           order by dn, qn)
    from jsonb_array_elements(public.get_quest_diary(v_world)) with ordinality as t(d, dn)
    cross join lateral jsonb_array_elements(d -> 'quests') with ordinality as u(q, qn)), p_from);
end;
$$;

-- Las últimas tiradas de la partida en curso. Una tirada secreta del GM no se nombra: es como si no existiera.
create function public.ai_rolls()
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $$
  select public.ai_slice((
    select jsonb_agg(jsonb_build_object(
             'at', r.created_at, 'who', case when r.by_gm then 'GM' else r.character_name end, 'label', r.source_label,
             'expression', r.expression, 'modifiers', r.modifiers, 'dice', r.dice, 'kind', r.kind, 'text', r.message,
             'undone', r.undone_at is not null) order by r.created_at desc, r.id)
    from public.get_roll_log(public.ai_world_id(), null, 50) r
    where not r.secret), 0);
$$;

-- La ficha propia (con varias y sin id, cuáles hay). Los campos van juntos, porque unos se calculan con otros.
create function public.ai_my_sheet(p_sheet_id uuid default null, p_from int default 0)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_mine jsonb;
  v_id uuid;
  v_sheet jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', c.name, 'playthrough', pt.name) order by c.name, pt.name), '[]')
  into v_mine
  from public.character_sheets s -- RLS
  join public.participations pa on pa.id = s.participation_id
  join public.characters c on c.id = pa.character_id
  join public.playthroughs pt on pt.id = pa.playthrough_id
  where s.world_id = public.ai_world_id() and s.kind = 'character'
    and s.participation_id = any (public.my_participation_ids())
    and public.page_is_live(s.page_id);
  if p_sheet_id is null and jsonb_array_length(v_mine) <> 1 then
    return jsonb_build_object('sheets', v_mine);
  end if;
  select (m ->> 'id')::uuid into v_id from jsonb_array_elements(v_mine) m
  where p_sheet_id is null or m ->> 'id' = p_sheet_id::text;
  if v_id is null then
    return null;
  end if;

  v_sheet := public.get_sheet(v_id);
  return jsonb_build_object('id', v_id, 'title', v_sheet #>> '{character,name}', 'notes_page', v_sheet ->> 'pageId')
    || case when coalesce(p_from, 0) > 0 then '{}'
            when length((v_sheet -> 'fields')::text) > 300000 then '{"too_long": true}'
            else jsonb_build_object('modules', v_sheet -> 'modules', 'fields', v_sheet -> 'fields',
                                    'locked', to_jsonb(public.get_sheet_locked_variables(v_id))) end
    || public.ai_slice(coalesce((
         select jsonb_agg(jsonb_build_object('kind', 'item', 'title', i ->> 'name', 'text', i ->> 'description',
                            'quantity', i -> 'quantity', 'equipped', i -> 'equipped', 'rarity', i ->> 'rarity') order by n)
         from jsonb_array_elements(public.get_sheet_items(v_id) -> 'items') with ordinality as t(i, n)), '[]')
       || coalesce((
         select jsonb_agg(jsonb_build_object('kind', 'ability', 'title', a ->> 'name', 'text', a ->> 'description',
                            'category', a ->> 'category', 'level', a -> 'level') order by n)
         from jsonb_array_elements(public.get_sheet_abilities(v_id) -> 'abilities') with ordinality as t(a, n)), '[]'), p_from);
end;
$$;

-- Las secciones del diario propio, de la más nueva a la más vieja. Su texto se lee con `ai_read_page`.
create function public.ai_my_journal(p_from int default 0)
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $$
  select public.ai_slice((
    select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'at', a.created_at) order by a.created_at desc, a.id)
    from public.ai_pages() a
    where a.journal_participation_id is not null and a.kind = 'page'), p_from);
$$;

do $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname in ('ai_world_id', 'ai_pages', 'ai_page_titles', 'ai_page_ref', 'ai_slice', 'ai_property_value', 'ai_search',
                               'ai_list_pages',
                               'ai_read_page', 'ai_collections', 'ai_timelines', 'ai_quests', 'ai_rolls', 'ai_my_sheet',
                               'ai_my_journal') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

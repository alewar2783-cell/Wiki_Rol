-- Lo que propone la IA de un jugador (T10c, AI-03 y AI-04; PERMISSIONS §5.1, docs/PLAN-IA.md).
-- La IA solo guarda una propuesta: nada cambia hasta que la persona la aprueba en la web, entera o en parte. Ahí se aplica con
-- SUS permisos y con las reglas de siempre (la ficha, con `import_sheet`). Si algo cambió desde que se propuso, no se pisa.
-- Van dos: su ficha y su diario. La de la ficha avisa al GM recién al aprobarse, y puede deshacerla; la del diario no le avisa.

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  -- de quién es la IA: la única persona que ve la propuesta y la decide
  author_user_id uuid not null references public.profiles (id) on delete cascade,
  agent_connection_id uuid references public.agent_connections (id) on delete set null,
  connection_name text not null,
  target text not null check (target in ('sheet', 'journal')),
  sheet_id uuid references public.character_sheets (id) on delete cascade,
  participation_id uuid references public.participations (id) on delete cascade,
  -- el capítulo del diario (null = uno nuevo)
  page_id uuid references public.pages (id) on delete cascade,
  -- lo escribió la IA: se muestra como tal, nunca en lugar del cambio
  summary text not null check (char_length(summary) between 1 and 500),
  -- los cambios, y lo que había al proponerlos. Se vacían al decidir: no quedan copias de más
  ops jsonb not null,
  seen jsonb not null default '{}',
  status public.request_status not null default 'pending',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  applied_batch_id uuid references public.change_batches (id) on delete set null,
  gm_verified_by uuid references public.profiles (id) on delete set null,
  gm_verified_at timestamptz,
  check (case target when 'sheet' then sheet_id is not null else participation_id is not null end)
);
create index proposals_author_idx on public.proposals (author_user_id, status);
create index proposals_world_idx on public.proposals (world_id, created_at desc);
alter table public.proposals enable row level security;
revoke all on public.proposals from public, anon, authenticated;
comment on table public.proposals is
  'Cambios que propuso una IA (T10c). Nadie la lee ni la escribe directo. No se exporta ni se restaura.';

-- Los avisos: a la persona, que su IA propuso algo o que el GM lo deshizo; al GM, que la IA cambió una ficha
alter table public.notifications add column proposal_id uuid references public.proposals (id) on delete cascade;
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('knowledge_request', 'request_resolved', 'revealed', 'note_shared',
                  'ai_proposal', 'ai_sheet_change', 'ai_change_undone'));

-- ---------------------------------------------------------------------------
-- Leer: con qué nombre se propone un cambio
-- ---------------------------------------------------------------------------
-- Un párrafo del diario, si es de los que se pueden cambiar (los de solo texto)
create function public.ai_paragraph_ref(p_block_id uuid, p_type text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_type in ('paragraph', 'heading_1', 'heading_2', 'heading_3', 'quote',
                              'bulleted_item', 'numbered_item', 'todo_item') then right(p_block_id::text, 12) end;
$$;

-- Igual que en 20261231231000, y además `ref` en los párrafos del diario propio
create or replace function public.ai_read_page(p_page_id uuid, p_from int default 0)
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
           -- en el diario propio, cómo nombrar el párrafo para proponer un cambio
           'ref', case when v_page.journal_participation_id is not null then public.ai_paragraph_ref(t.id, t.type::text) end,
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

-- Igual que en 20261231231000, y además `ref` en los objetos
create or replace function public.ai_my_sheet(p_sheet_id uuid default null, p_from int default 0)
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
         select jsonb_agg(jsonb_build_object('kind', 'item', 'ref', i ->> 'id', 'title', i ->> 'name', 'text', i ->> 'description',
                            'quantity', i -> 'quantity', 'equipped', i -> 'equipped', 'rarity', i ->> 'rarity') order by n)
         from jsonb_array_elements(public.get_sheet_items(v_id) -> 'items') with ordinality as t(i, n)), '[]')
       || coalesce((
         select jsonb_agg(jsonb_build_object('kind', 'ability', 'title', a ->> 'name', 'text', a ->> 'description',
                            'category', a ->> 'category', 'level', a -> 'level') order by n)
         from jsonb_array_elements(public.get_sheet_abilities(v_id) -> 'abilities') with ordinality as t(a, n)), '[]'), p_from);
end;
$$;

-- ---------------------------------------------------------------------------
-- Proponer (lo que llama la IA)
-- ---------------------------------------------------------------------------
-- ¿Sigue siendo suya la ficha o el diario? Si no, la propuesta no se muestra ni ocupa lugar en el tope
create function public.proposal_reachable(p public.proposals)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p.world_id = any (public.my_world_ids())
    and case p.target
          when 'sheet' then coalesce(public.sheet_viewer(p.sheet_id), '') = 'owner'
          else p.participation_id = any (public.my_participation_ids())
               and (p.page_id is null and p.status <> 'pending' or coalesce(public.page_is_live(coalesce(p.page_id,
                    (select pa.journal_page_id from public.participations pa where pa.id = p.participation_id))), false)) end;
$$;

-- Un error que la IA puede corregir se contesta, no se lanza: lanzarlo desharía la cuenta de pedidos.
create function public.ai_save_proposal(
  p_conn public.agent_connections, p_target text, p_sheet_id uuid, p_participation_id uuid, p_page_id uuid,
  p_notice_page_id uuid, p_summary text, p_ops jsonb, p_seen jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_pending int;
begin
  if char_length(btrim(coalesce(p_summary, ''))) not between 1 and 500 then
    return '{"error": "summary"}';
  end if;
  -- Dos pedidos a la vez se ponen en fila: el tope se cuenta bien
  perform pg_advisory_xact_lock(hashtextextended('proposals ' || p_conn.user_id, 0));
  -- La misma propuesta dos veces (un reintento) es una sola
  select p.id into v_id from public.proposals p
  where p.author_user_id = p_conn.user_id and p.status = 'pending' and p.world_id = p_conn.world_id and p.target = p_target
    and p.sheet_id is not distinct from p_sheet_id and p.participation_id is not distinct from p_participation_id
    and p.page_id is not distinct from p_page_id and p.ops = p_ops and p.seen = p_seen;
  select count(*) into v_pending from public.proposals p
  where p.author_user_id = p_conn.user_id and p.status = 'pending' and public.proposal_reachable(p);
  if v_id is null then
    if v_pending >= 20 then
      return '{"error": "too_many"}';
    end if;
    insert into public.proposals (world_id, author_user_id, agent_connection_id, connection_name, target, sheet_id,
                                  participation_id, page_id, summary, ops, seen)
    values (p_conn.world_id, p_conn.user_id, p_conn.id, p_conn.name, p_target, p_sheet_id,
            p_participation_id, p_page_id, btrim(p_summary), p_ops, p_seen)
    returning id into v_id;
    v_pending := v_pending + 1;
    insert into public.notifications (world_id, user_id, kind, page_id, proposal_id)
    values (p_conn.world_id, p_conn.user_id, 'ai_proposal', p_notice_page_id, v_id);
  end if;
  return jsonb_build_object('id', v_id, 'pending', v_pending);
end;
$$;

-- Cambios en la ficha propia, con el mismo formato que «Importar desde mi IA»: {valores, nuevos, notas, objetos}
create function public.ai_propose_sheet(p_summary text, p_data jsonb, p_sheet_id uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_conn public.agent_connections := public.ai_connection();
  v_mine jsonb;
  v_sheet public.character_sheets;
  v_data jsonb;
  v_plan jsonb;
  v_bad jsonb;
  v_ops jsonb;
  v_seen jsonb;
begin
  if v_conn.id is null or not 'propose_sheet' = any (v_conn.scopes) then
    return '{"error": "not_allowed"}';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', c.name, 'playthrough', pt.name) order by c.name, pt.name), '[]')
  into v_mine
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  join public.characters c on c.id = pa.character_id
  join public.playthroughs pt on pt.id = pa.playthrough_id
  where s.world_id = v_conn.world_id and s.kind = 'character' and public.sheet_viewer(s.id) = 'owner';
  if p_sheet_id is null and jsonb_array_length(v_mine) <> 1 then
    return jsonb_build_object('error', 'which_sheet', 'options', v_mine);
  end if;
  select s.* into v_sheet from public.character_sheets s
  where s.id = coalesce(p_sheet_id, (v_mine #>> '{0,id}')::uuid)
    and exists (select 1 from jsonb_array_elements(v_mine) m where m ->> 'id' = s.id::text);
  if v_sheet.id is null then
    return '{"error": "not_found"}';
  end if;
  if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text) > 200000 then
    return '{"error": "invalid"}';
  end if;
  v_data := jsonb_strip_nulls(jsonb_build_object('valores', p_data -> 'valores', 'nuevos', p_data -> 'nuevos',
                                                 'notas', p_data -> 'notas', 'objetos', p_data -> 'objetos'));

  -- Un objeto que ya está en la ficha se nombra por su id: la importación los busca por «ref»
  if jsonb_typeof(v_data -> 'objetos') = 'array' then
    insert into public.sheet_import_refs (sheet_id, world_id, tipo, ref, destino)
    select v_sheet.id, v_sheet.world_id, 'objeto', i.id::text, i.id
    from public.sheet_items i
    where i.sheet_id = v_sheet.id and i.deleted_at is null and i.pending_to_sheet_id is null
      and i.id::text in (select btrim(o ->> 'ref') from jsonb_array_elements(v_data -> 'objetos') o)
    on conflict (sheet_id, tipo, ref) do nothing;
  end if;

  begin
    v_plan := public.sheet_import_plan(v_sheet, v_data);
  exception when sqlstate '22023' then
    return jsonb_build_object('error', 'invalid', 'detail', sqlerrm);
  end;
  -- Oculto, archivado, calculado o inexistente: la misma respuesta, la de la importación
  select jsonb_agg(jsonb_build_object('name', coalesce(l ->> 'clave', l ->> 'nombre', l ->> 'titulo', ''),
                                      'reason', case l ->> 'estado' when 'no_reconocido' then 'desconocido' else l ->> 'motivo' end))
  into v_bad
  from jsonb_array_elements((v_plan -> 'valores') || (v_plan -> 'nuevos') || (v_plan -> 'notas') || (v_plan -> 'objetos')) l
  where l ->> 'estado' in ('no_reconocido', 'revisar');
  if v_bad is not null then
    return jsonb_build_object('error', 'lines', 'lines', v_bad);
  end if;

  -- Solo lo que cambia algo
  select jsonb_build_object(
    'valores', (select coalesce(jsonb_object_agg(l ->> 'clave', v_data -> 'valores' -> (l ->> 'clave')), '{}')
                from jsonb_array_elements(v_plan -> 'valores') l where l ->> 'estado' <> 'igual'),
    'nuevos', (select coalesce(jsonb_agg(v_data -> 'nuevos' -> (l ->> 'indice')::int order by (l ->> 'indice')::int), '[]')
               from jsonb_array_elements(v_plan -> 'nuevos') l where l ->> 'estado' <> 'igual'),
    'notas', (select coalesce(jsonb_agg(v_data -> 'notas' -> (l ->> 'indice')::int order by (l ->> 'indice')::int), '[]')
              from jsonb_array_elements(v_plan -> 'notas') l where l ->> 'estado' <> 'igual'),
    'objetos', (select coalesce(jsonb_agg(v_data -> 'objetos' -> (l ->> 'indice')::int order by (l ->> 'indice')::int), '[]')
                from jsonb_array_elements(v_plan -> 'objetos') l where l ->> 'estado' <> 'igual'))
  into v_ops;
  if v_ops = '{"valores": {}, "nuevos": [], "notas": [], "objetos": []}' then
    return '{"error": "nothing"}';
  end if;
  -- Lo que hay hoy en cada cosa que cambia: al aprobar tiene que seguir igual
  select coalesce(jsonb_object_agg(coalesce(l ->> 'clave', 'objeto:' || (l ->> 'ref')), l -> 'actual'), '{}') into v_seen
  from jsonb_array_elements((v_plan -> 'valores') || (v_plan -> 'nuevos') || (v_plan -> 'objetos')) l
  where l ->> 'estado' <> 'igual' and l ? 'actual' and coalesce(l ->> 'clave', l ->> 'ref') is not null;

  return public.ai_save_proposal(v_conn, 'sheet', v_sheet.id, null, null, v_sheet.page_id, p_summary, v_ops, v_seen);
end;
$$;

-- Cambios en el diario propio: un capítulo nuevo (título y texto), texto al final de uno que ya está, o párrafos cambiados o
-- borrados (texto vacío). p_changes = [{"parrafo": ref, "texto": "…"}]
create function public.ai_propose_journal(
  p_summary text, p_text text default null, p_page_id uuid default null, p_title text default null,
  p_changes jsonb default '[]', p_journal_id uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_conn public.agent_connections := public.ai_connection();
  v_mine jsonb;
  v_part uuid;
  v_notice uuid := p_page_id;
  v_text text := nullif(btrim(coalesce(p_text, ''), E' \t\r\n'), '');
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_change jsonb;
  v_block public.blocks;
  v_new text;
  v_bad jsonb := '[]';
  v_changes jsonb := '[]';
  v_seen jsonb := '{}';
begin
  if v_conn.id is null or not 'propose_journal' = any (v_conn.scopes) then
    return '{"error": "not_allowed"}';
  end if;
  if p_page_id is not null then
    select p.journal_participation_id into v_part from public.pages p
    where p.id = p_page_id and p.world_id = v_conn.world_id and public.is_my_journal_entry(p.id) and public.page_is_live(p.id);
    if v_part is null then
      return '{"error": "not_found"}';
    end if;
  else
    select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'part', pa.id) order by f.title), '[]') into v_mine
    from public.participations pa
    join public.pages f on f.id = pa.journal_page_id and public.page_is_live(f.id)
    where pa.world_id = v_conn.world_id and pa.id = any (public.my_participation_ids());
    if jsonb_array_length(v_mine) = 0 then
      return '{"error": "no_journal"}';
    elsif p_journal_id is null and jsonb_array_length(v_mine) > 1 then
      return jsonb_build_object('error', 'which_journal',
        'options', (select jsonb_agg(m - 'part') from jsonb_array_elements(v_mine) m));
    end if;
    select (m ->> 'part')::uuid, (m ->> 'id')::uuid into v_part, v_notice from jsonb_array_elements(v_mine) m
    where p_journal_id is null or m ->> 'id' = p_journal_id::text;
    if v_part is null then
      return '{"error": "not_found"}';
    elsif v_title is null or v_text is null or char_length(v_title) > 200 then
      return '{"error": "chapter"}';
    end if;
  end if;
  if char_length(coalesce(v_text, '')) > 20000 or jsonb_typeof(coalesce(p_changes, '[]')) <> 'array'
     or jsonb_array_length(coalesce(p_changes, '[]')) > 50 or octet_length(p_changes::text) > 200000 then
    return '{"error": "invalid"}';
  end if;

  for v_change in select * from jsonb_array_elements(coalesce(p_changes, '[]')) loop
    v_block := null;
    v_new := btrim(coalesce(v_change ->> 'texto', ''), E' \t\r\n');
    select b.* into v_block from public.blocks b
    where b.page_id = p_page_id and b.deleted_at is null
      and public.ai_paragraph_ref(b.id, b.type::text) = v_change ->> 'parrafo'
      -- uno con otros adentro no se borra: se llevaría lo de adentro
      and (v_new <> '' or not exists (select 1 from public.blocks c where c.parent_block_id = b.id and c.deleted_at is null));
    if v_block.id is null or v_seen ? v_block.id::text or char_length(v_new) > 20000 then
      v_bad := v_bad || jsonb_build_object('name', coalesce(v_change ->> 'parrafo', ''), 'reason', 'parrafo');
    else
      -- (la huella y no el texto: no queda otra copia del diario)
      v_seen := v_seen || jsonb_build_object(v_block.id, md5(v_block.content::text));
      if public.sheet_import_rich(v_new) -> 'rich' is distinct from v_block.content -> 'rich' then
        v_changes := v_changes || jsonb_build_object('id', v_block.id, 'text', v_new);
      end if;
    end if;
  end loop;
  if v_bad <> '[]' then
    return jsonb_build_object('error', 'lines', 'lines', v_bad);
  end if;
  if v_changes = '[]' and v_text is null then
    return '{"error": "nothing"}';
  end if;
  return public.ai_save_proposal(v_conn, 'journal', null, v_part, p_page_id, v_notice, p_summary,
    jsonb_strip_nulls(jsonb_build_object('title', case when p_page_id is null then v_title end, 'text', v_text, 'changes', v_changes)),
    v_seen);
end;
$$;

-- ---------------------------------------------------------------------------
-- Revisar (solo la persona, en la web)
-- ---------------------------------------------------------------------------
-- Una llave de IA ya no pasa el portero; acá se vuelve a rechazar por si alguna vez se la suma a la lista
create function public.require_person()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public.is_ai_request() then
    raise insufficient_privilege using message = 'NOT_ALLOWED';
  end if;
end;
$$;

-- Las propuestas de mi IA en un mundo: las que esperan (con lo que hay hoy, para mostrar el cambio real) y las últimas 20
create function public.my_proposals(p_world_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.require_person();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', p.id, 'target', p.target, 'status', p.status, 'summary', p.summary, 'connection', p.connection_name,
        'created_at', p.created_at, 'reviewed_at', p.reviewed_at, 'sheet_id', p.sheet_id, 'page_id', p.page_id,
        'title', coalesce(t.title, j.title),
        'ops', p.ops, 'seen', case when p.target = 'sheet' then p.seen end,
        'plan', case when p.status = 'pending' and p.target = 'sheet' then public.sheet_import_plan(s, p.ops) end,
        'paragraphs', case when p.status = 'pending' and p.target = 'journal' then (
           select coalesce(jsonb_object_agg(c ->> 'id', jsonb_build_object(
                    'text', public.block_plain_text(b.content, b.world_id),
                    'changed', md5(b.content::text) is distinct from p.seen ->> (c ->> 'id'),
                    'shared', b.eff_visibility <> 'private',
                    'formatted', b.content @? '$.rich.** ? (@.type == "mention" || exists (@.marks))')), '{}')
           from jsonb_array_elements(p.ops -> 'changes') c
           join public.blocks b on b.id = (c ->> 'id')::uuid and b.page_id = p.page_id and b.deleted_at is null) end,
        'verified', p.gm_verified_at is not null,
        'undone', i.undone_at is not null,
        'undoable', i.id is not null and i.undone_at is null and not exists (
           select 1 from public.sheet_imports n where n.sheet_id = i.sheet_id and n.undone_at is null and n.seq > i.seq))
      order by p.status <> 'pending', coalesce(p.reviewed_at, p.created_at) desc)
    from (select x.*, row_number() over (partition by x.status = 'pending' order by coalesce(x.reviewed_at, x.created_at) desc) as n
          from public.proposals x
          where x.world_id = p_world_id and x.author_user_id = (select auth.uid()) and public.proposal_reachable(x)) p
    left join public.character_sheets s on s.id = p.sheet_id
    left join public.pages t on t.id = coalesce(s.page_id, p.page_id)
    left join public.participations pa on pa.id = p.participation_id
    left join public.pages j on j.id = pa.journal_page_id
    left join public.sheet_imports i on i.id = p.id
    where p.n <= 20
  ), '[]');
end;
$$;

-- Cuántas esperan, para el cartel de la ficha y del diario
create function public.my_pending_proposals(p_world_id uuid, p_sheet_id uuid default null)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.proposals p
  where p.world_id = p_world_id and p.author_user_id = (select auth.uid()) and p.status = 'pending'
    and not public.is_ai_request() and public.proposal_reachable(p)
    and case when p_sheet_id is null then p.target = 'journal' else p.sheet_id = p_sheet_id end;
$$;

-- La propuesta mía que espera, tomada hasta terminar. Ajena, ya decidida o inexistente: lo mismo
create function public.take_proposal(p_id uuid)
returns public.proposals
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  p public.proposals;
begin
  perform public.require_person();
  select x.* into p from public.proposals x
  where x.id = p_id and x.author_user_id = (select auth.uid()) and x.status = 'pending' and public.proposal_reachable(x)
  for update;
  if p.id is null then
    raise no_data_found using message = 'proposal_gone';
  end if;
  return p;
end;
$$;

create function public.reject_proposal(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  p public.proposals := public.take_proposal(p_id);
begin
  update public.proposals set status = 'rejected', reviewed_at = now(), ops = '{}', seen = '{}' where id = p.id;
  update public.notifications set read_at = coalesce(read_at, now()) where proposal_id = p.id and kind = 'ai_proposal';
end;
$$;

-- Aplica lo elegido y nada más, todo junto o nada. p_picks usa los nombres de la pantalla: `v:clave`, `n:0`, `t:0`, `o:0` en la
-- ficha; `text` y `c:<id del párrafo>` en el diario. Si algo de lo elegido cambió desde la propuesta: proposal_changed.
create function public.approve_proposal(p_id uuid, p_picks text[])
returns public.request_status
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  p public.proposals := public.take_proposal(p_id);
  v_user uuid := (select auth.uid());
  v_headers text := current_setting('request.headers', true);
  v_all text[];
  v_batch uuid;
  v_status public.request_status;
  v_change jsonb;
  v_block public.blocks;
  v_page uuid := p.page_id;
  v_position text;
begin
  v_all := array(
    select 'v:' || k from jsonb_object_keys(coalesce(p.ops -> 'valores', '{}')) k
    union all select x.prefix || (e.n - 1)
              from (values ('n:', 'nuevos'), ('t:', 'notas'), ('o:', 'objetos')) as x (prefix, section),
                   jsonb_array_elements(coalesce(p.ops -> x.section, '[]')) with ordinality as e (value, n)
    union all select 'text' where p.ops ? 'text'
    union all select 'c:' || (c ->> 'id') from jsonb_array_elements(coalesce(p.ops -> 'changes', '[]')) c);
  if coalesce(cardinality(p_picks), 0) = 0 or not p_picks <@ v_all then
    raise exception 'Elección no válida' using errcode = '22023';
  end if;
  v_status := case when v_all <@ p_picks then 'approved' else 'partially_approved' end;

  -- En la auditoría, como hecho por IA y con el nombre de la conexión
  insert into public.change_batches (world_id, actor_user_id, via, kind, label)
  values (p.world_id, v_user, 'ai', 'proposal', p.connection_name)
  returning id into v_batch;
  perform set_config('request.headers',
    (coalesce(nullif(v_headers, ''), '{}')::jsonb || jsonb_build_object('x-batch-id', v_batch))::text, true);

  if p.target = 'sheet' then
    begin
      -- Con el id de la propuesta: así se deshace después
      perform public.import_sheet(p.sheet_id, p.id, jsonb_build_object(
        'valores', (select coalesce(jsonb_object_agg(k, value), '{}') from jsonb_each(p.ops -> 'valores') as e (k, value)
                    where 'v:' || k = any (p_picks)),
        'nuevos', (select coalesce(jsonb_agg(e order by n), '[]') from jsonb_array_elements(p.ops -> 'nuevos') with ordinality as t (e, n)
                   where 'n:' || (n - 1) = any (p_picks)),
        'notas', (select coalesce(jsonb_agg(e order by n), '[]') from jsonb_array_elements(p.ops -> 'notas') with ordinality as t (e, n)
                  where 't:' || (n - 1) = any (p_picks)),
        'objetos', (select coalesce(jsonb_agg(e order by n), '[]') from jsonb_array_elements(p.ops -> 'objetos') with ordinality as t (e, n)
                    where 'o:' || (n - 1) = any (p_picks)),
        'vistos', p.seen));
    exception when others then
      if sqlerrm in ('sheet_import_changed', 'sheet_import_invalid') then
        raise exception 'proposal_changed' using errcode = 'P0001';
      end if;
      raise;
    end;
    insert into public.notifications (world_id, user_id, kind, page_id, proposal_id)
    select p.world_id, m.user_id, 'ai_sheet_change', s.page_id, p.id
    from public.world_members m, public.character_sheets s
    where m.world_id = p.world_id and m.role = 'gm' and m.user_id <> v_user and s.id = p.sheet_id;
  else
    -- Solo en el diario propio y vivo, como `blocks_write_journal`
    perform public.journal_participation(p.participation_id, true);
    if v_page is not null then
      perform 1 from public.pages g where g.id = v_page for update;
      if not (public.is_my_journal_entry(v_page) and public.page_is_live(v_page)) then
        raise exception 'proposal_changed' using errcode = 'P0001';
      end if;
    end if;
    for v_change in select c from jsonb_array_elements(p.ops -> 'changes') c where 'c:' || (c ->> 'id') = any (p_picks) loop
      select b.* into v_block from public.blocks b where b.id = (v_change ->> 'id')::uuid and b.page_id = v_page for update;
      if v_block.id is null or v_block.deleted_at is not null
         or md5(v_block.content::text) is distinct from p.seen ->> (v_change ->> 'id')
         or (v_change ->> 'text' = '' and exists (
               select 1 from public.blocks c where c.parent_block_id = v_block.id and c.deleted_at is null)) then
        raise exception 'proposal_changed' using errcode = 'P0001';
      end if;
      -- Quién lo ve no se toca nunca
      update public.blocks
      set content = case when v_change ->> 'text' = '' then content
                         else content || public.sheet_import_rich(v_change ->> 'text') end,
          deleted_at = case when v_change ->> 'text' = '' then now() end,
          updated_by = v_user
      where id = v_block.id;
    end loop;
    if 'text' = any (p_picks) then
      v_page := coalesce(v_page, public.create_journal_entry(p.participation_id, p.ops ->> 'title'));
      select coalesce(max(b.position), 'a0') into v_position from public.blocks b
      where b.page_id = v_page and b.parent_block_id is null;
      -- Lo que se agrega nace privado, también en un capítulo compartido (como lo escrito sin conexión)
      insert into public.blocks (world_id, page_id, type, content, position, visibility, visible_to)
      select p.world_id, v_page, 'paragraph', public.sheet_import_rich(line), v_position || lpad(n::text, 4, '0') || 'V', 'private', '{}'
      from regexp_split_to_table(replace(p.ops ->> 'text', E'\r', ''), '\n[ \t]*\n\s*') with ordinality as t (line, n)
      where btrim(line) <> '';
    end if;
  end if;

  perform set_config('request.headers', coalesce(v_headers, ''), true);
  update public.proposals
  set status = v_status, reviewed_at = now(), applied_batch_id = v_batch, page_id = v_page, ops = '{}', seen = '{}'
  where id = p.id;
  update public.notifications set read_at = coalesce(read_at, now()) where proposal_id = p.id and kind = 'ai_proposal';
  return v_status;
end;
$$;

-- ---------------------------------------------------------------------------
-- El GM: ver lo que la IA cambió en las fichas, darlo por visto o deshacerlo
-- ---------------------------------------------------------------------------
-- Solo lo aprobado y solo de fichas: lo que espera, lo rechazado y todo lo del diario no le llegan
create function public.ai_sheet_changes(p_world_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.require_person();
  if not coalesce(p_world_id = any (public.my_gm_world_ids()), false) then
    return '[]';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', p.id, 'sheet_id', p.sheet_id, 'title', t.title, 'connection', p.connection_name, 'reviewed_at', p.reviewed_at,
        'verified', p.gm_verified_at is not null, 'undone', i.undone_at is not null,
        'undoable', i.id is not null and i.undone_at is null and not exists (
           select 1 from public.sheet_imports n where n.sheet_id = i.sheet_id and n.undone_at is null and n.seq > i.seq),
        -- el cambio real, no el resumen de la IA
        'fields', (select coalesce(jsonb_agg(jsonb_build_object('label', f.label, 'kind', f.kind,
                                     'before', e -> 'antes', 'after', coalesce(e -> 'despues', e -> 'value'))), '[]')
                   from jsonb_array_elements((i.antes -> 'campos') || (i.creado -> 'campos')) e
                   join public.sheet_fields f on f.id = (e ->> 'id')::uuid),
        'items', coalesce(i.antes -> 'objetos', '[]') || coalesce(i.creado -> 'objetos', '[]'),
        'notes', (select coalesce(jsonb_agg(public.block_plain_text(e -> 'content', p.world_id)), '[]')
                  from jsonb_array_elements(i.creado -> 'bloques') e))
      order by p.reviewed_at desc)
    from (select * from public.proposals x
          where x.world_id = p_world_id and x.target = 'sheet' and x.status in ('approved', 'partially_approved')
          order by x.reviewed_at desc limit 50) p
    join public.character_sheets s on s.id = p.sheet_id
    join public.pages t on t.id = s.page_id and public.page_is_live(t.id)
    left join public.sheet_imports i on i.id = p.id
  ), '[]');
end;
$$;

create function public.verify_ai_change(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.require_person();
  update public.proposals p set gm_verified_by = (select auth.uid()), gm_verified_at = coalesce(p.gm_verified_at, now())
  where p.id = p_id and p.target = 'sheet' and p.status in ('approved', 'partially_approved')
    and p.world_id = any (public.my_gm_world_ids());
  if not found then
    raise no_data_found using message = 'proposal_gone';
  end if;
  update public.notifications set read_at = coalesce(read_at, now())
  where proposal_id = p_id and user_id = (select auth.uid());
end;
$$;

-- Deshacer una importación, sin mirar quién lo pide: igual que en 20261221150000, separado para que también lo use el GM
create function public.sheet_import_undo(p_sheet public.character_sheets, p_import_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := p_sheet;
  p_sheet_id uuid := p_sheet.id;
  v_import public.sheet_imports;
  v_entry jsonb;
  v_field public.sheet_fields;
  v_block public.blocks;
  v_row public.sheet_items;
  v_ok boolean;
begin
  perform 1 from public.character_sheets where id = p_sheet_id for no key update;
  select * into v_import from public.sheet_imports where id = p_import_id and sheet_id = p_sheet_id;
  if v_import.id is null then
    raise exception 'Solo puedes importar en tu propia ficha' using errcode = '42501';
  end if;
  if v_import.undone_at is not null then
    return v_import.resultado || '{"deshecha": true}';
  end if;
  -- De la más nueva a la más vieja
  v_ok := not exists (select 1 from public.sheet_imports i
                      where i.sheet_id = p_sheet_id and i.undone_at is null and i.seq > v_import.seq);

  -- Primero se comprueba todo, con las filas bloqueadas. Cambiado, borrado, oculto o archivado: lo mismo
  for v_entry in
    select e from jsonb_array_elements((v_import.antes -> 'campos') || (v_import.creado -> 'campos')) as e
    order by e ->> 'id'
  loop
    exit when not v_ok;
    select f.* into v_field
    from public.sheet_fields f
    join public.sheet_modules m on m.id = f.module_id
    where f.id = (v_entry ->> 'id')::uuid and f.sheet_id = p_sheet_id and not f.is_hidden
      and f.archived_at is null and m.archived_at is null
    for update of f;
    if not found then
      v_ok := false;
    elsif v_entry ? 'despues' then
      v_ok := v_field.value = v_entry -> 'despues';
    else
      v_ok := v_field.value = v_entry -> 'value' and v_field.label = v_entry ->> 'label'
              and v_field.config = v_entry -> 'config' and v_field.formula is null;
    end if;
  end loop;
  for v_entry in select e from jsonb_array_elements(v_import.creado -> 'bloques') as e loop
    exit when not v_ok;
    select * into v_block from public.blocks
    where id = (v_entry ->> 'id')::uuid and page_id = v_sheet.page_id for update;
    v_ok := found and v_block.deleted_at is null and v_block.parent_block_id is null
            and v_block.visibility = 'all' and v_block.type = v_entry ->> 'type'
            and v_block.content = v_entry -> 'content'
            and not exists (select 1 from public.blocks c
                            where c.parent_block_id = v_block.id and c.deleted_at is null);
  end loop;

  -- Objetos: siguen como los dejó la importación, y los nuevos sin efectos ni cambios en su página
  for v_entry in
    select e from jsonb_array_elements(coalesce(v_import.antes -> 'objetos', '[]') || coalesce(v_import.creado -> 'objetos', '[]')) as e
    order by e ->> 'id'
  loop
    exit when not v_ok;
    select * into v_row from public.sheet_items where id = (v_entry ->> 'id')::uuid and sheet_id = p_sheet_id for update;
    v_ok := found and v_row.deleted_at is null and v_row.pending_to_sheet_id is null
            and public.sheet_import_object_snapshot(v_row) = v_entry -> 'despues';
    if v_ok and not (v_entry ? 'antes') then
      v_ok := not exists (select 1 from public.effect_lines el where el.item_id = v_row.id);
    end if;
  end loop;
  for v_entry in select e from jsonb_array_elements(coalesce(v_import.creado -> 'paginas', '[]')) as e loop
    exit when not v_ok;
    v_ok := (select count(*) from public.blocks b
             where b.page_id = (v_entry ->> 'page_id')::uuid and b.deleted_at is null)
            = jsonb_array_length(v_entry -> 'bloques')
            and not exists (
              select 1 from jsonb_array_elements(v_entry -> 'bloques') as x
              where not exists (select 1 from public.blocks b
                                where b.id = (x ->> 'id')::uuid and b.page_id = (v_entry ->> 'page_id')::uuid
                                  and b.deleted_at is null and md5(b.content::text) = x ->> 'md5'));
  end loop;
  if not v_ok then
    raise exception 'sheet_import_undo_rejected' using errcode = 'P0001',
      hint = 'No se puede deshacer esta importación.';
  end if;

  perform public.sheet_touch_session(p_sheet_id);
  -- El valor anterior exacto, sin volver a mezclar
  update public.sheet_fields f
  set value = e -> 'antes', updated_by = (select auth.uid()), updated_at = now()
  from jsonb_array_elements(v_import.antes -> 'campos') as e
  where f.id = (e ->> 'id')::uuid and f.sheet_id = p_sheet_id;
  delete from public.sheet_fields f
  using jsonb_array_elements(v_import.creado -> 'campos') as e
  where f.id = (e ->> 'id')::uuid and f.sheet_id = p_sheet_id and f.origin = 'player';
  update public.blocks b set deleted_at = now(), updated_by = (select auth.uid())
  from jsonb_array_elements(v_import.creado -> 'bloques') as e
  where b.id = (e ->> 'id')::uuid and b.page_id = v_sheet.page_id;

  update public.sheet_items i
  set name = e -> 'antes' ->> 'nombre', quantity = (e -> 'antes' ->> 'cantidad')::integer,
      uses = (e -> 'antes' ->> 'usos')::integer, types = array(select jsonb_array_elements_text(e -> 'antes' -> 'tipos')),
      rarity = e -> 'antes' ->> 'rareza', equipped = (e -> 'antes' ->> 'equipado')::boolean,
      slot_key = e -> 'antes' ->> 'espacio', slot_cost = (e -> 'antes' ->> 'costo_espacio')::integer,
      description = coalesce(e -> 'antes' ->> 'efectos', ''), updated_by = (select auth.uid()), updated_at = now()
  from jsonb_array_elements(coalesce(v_import.antes -> 'objetos', '[]')) as e
  where i.id = (e ->> 'id')::uuid and i.sheet_id = p_sheet_id;
  delete from public.pages p
  using jsonb_array_elements(coalesce(v_import.creado -> 'paginas', '[]')) as e
  where p.id = (e ->> 'page_id')::uuid and p.kind = 'item';
  delete from public.sheet_items i
  using jsonb_array_elements(coalesce(v_import.creado -> 'objetos', '[]')) as e
  where i.id = (e ->> 'id')::uuid and i.sheet_id = p_sheet_id;
  for v_entry in select e from jsonb_array_elements(v_import.creado -> 'refs') as e loop
    if v_entry ->> 'antes' is null then
      delete from public.sheet_import_refs r
      where r.sheet_id = p_sheet_id and r.tipo = v_entry ->> 'tipo' and r.ref = v_entry ->> 'ref';
    else
      update public.sheet_import_refs r set destino = (v_entry ->> 'antes')::uuid
      where r.sheet_id = p_sheet_id and r.tipo = v_entry ->> 'tipo' and r.ref = v_entry ->> 'ref';
    end if;
  end loop;
  update public.sheet_imports set undone_at = now() where id = p_import_id;
  perform public.sheet_notify(p_sheet_id);
  return v_import.resultado || '{"deshecha": true}';
end;
$$;

create or replace function public.undo_sheet_import(p_sheet_id uuid, p_import_id uuid)
returns jsonb
language sql
volatile
security definer
set search_path = ''
as $$
  select public.sheet_import_undo(public.sheet_import_require_owner(p_sheet_id), p_import_id);
$$;

-- Lo deshace el GM del mundo o quien lo aprobó. Con las reglas de siempre: si algo cambió después, se rechaza
create function public.undo_ai_change(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  p public.proposals;
  v_sheet public.character_sheets;
  v_gm boolean;
begin
  perform public.require_person();
  select x.* into p from public.proposals x
  where x.id = p_id and x.target = 'sheet' and x.status in ('approved', 'partially_approved') for update;
  select s.* into v_sheet from public.character_sheets s where s.id = p.sheet_id;
  v_gm := coalesce(p.world_id = any (public.my_gm_world_ids()), false);
  if p.id is null or coalesce(public.sheet_viewer(p.sheet_id), '') not in ('gm', 'owner')
     or not (v_gm or p.author_user_id = (select auth.uid())) then
    raise no_data_found using message = 'proposal_gone';
  end if;
  if not exists (select 1 from public.sheet_imports i where i.id = p.id and i.sheet_id = p.sheet_id and i.undone_at is null) then
    raise exception 'sheet_import_undo_rejected' using errcode = 'P0001';
  end if;
  perform public.sheet_import_undo(v_sheet, p.id);
  if v_gm then
    update public.proposals set gm_verified_by = (select auth.uid()), gm_verified_at = coalesce(gm_verified_at, now()) where id = p.id;
    if p.author_user_id <> (select auth.uid()) then
      insert into public.notifications (world_id, user_id, kind, page_id, proposal_id)
      values (p.world_id, p.author_user_id, 'ai_change_undone', v_sheet.page_id, p.id);
    end if;
  end if;
  update public.notifications set read_at = coalesce(read_at, now())
  where proposal_id = p.id and kind = 'ai_sheet_change';
end;
$$;

-- Igual que en 20261231230000, y además qué puede proponer
create or replace function public.ai_connection_status()
returns jsonb
language plpgsql
volatile -- PostgREST corre las «stable» en solo lectura, y ahí el portero no podría anotar el uso
security definer
set search_path = ''
as $$
declare
  c public.agent_connections := public.ai_connection();
begin
  if c.id is null then
    raise insufficient_privilege using message = 'AI_NOT_ALLOWED';
  end if;
  return jsonb_build_object(
    'connection', c.name,
    'world', (select w.name from public.worlds w where w.id = c.world_id),
    'can_propose', cardinality(c.scopes) > 1,
    'proposes', to_jsonb(array_remove(c.scopes, 'read')),
    'expires_at', c.expires_at
  );
end;
$$;

-- La auditoría dice qué IA fue: igual que en 20261102120000, y además `agent_name`
drop function public.get_audit_log(uuid, uuid, uuid, uuid, uuid, text, text, bigint, int);
create function public.get_audit_log(
  p_world_id uuid,
  p_actor uuid default null,
  p_playthrough_id uuid default null,
  p_session_id uuid default null,
  p_page_id uuid default null,
  p_via text default null,
  p_op text default null,
  p_before bigint default null,
  p_limit int default 50
)
returns table (
  id bigint,
  at timestamptz,
  actor_name text,
  via text,
  table_name text,
  row_id text,
  op text,
  page_id uuid,
  page_title text,
  old_row jsonb,
  new_row jsonb,
  -- hecho por una IA: cuál
  agent_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz;
  v_to timestamptz;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM ve la auditoría' using errcode = '42501';
  end if;
  if p_session_id is not null then
    select gs.started_at, coalesce(gs.ended_at, clock_timestamp()) into v_from, v_to
    from public.game_sessions gs where gs.id = p_session_id and gs.world_id = p_world_id;
    if v_from is null then
      return;
    end if;
  end if;

  return query
  select a.id, a.at, pr.display_name, a.via, a.table_name, a.row_id, a.op, a.page_id, p.title,
         a.old_row, a.new_row, case when a.via = 'ai' then b.label end
  from public.audit_log a
  left join public.profiles pr on pr.id = a.actor_user_id
  left join public.pages p on p.id = a.page_id
  left join public.change_batches b on b.id = a.batch_id
  where a.world_id = p_world_id
    and (p_actor is null or a.actor_user_id = p_actor)
    and (p_playthrough_id is null
         or p.playthrough_id = p_playthrough_id
         or coalesce(a.new_row ->> 'playthrough_id', a.old_row ->> 'playthrough_id') = p_playthrough_id::text
         or exists (select 1 from public.participations pa
                    where pa.sheet_page_id = a.page_id and pa.playthrough_id = p_playthrough_id))
    and (p_session_id is null or a.at between v_from and v_to)
    and (p_page_id is null or a.page_id = p_page_id)
    and (p_via is null or a.via = p_via)
    and (p_op is null or a.op = p_op)
    and (p_before is null or a.id < p_before)
  order by a.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;
revoke all on function public.get_audit_log(uuid, uuid, uuid, uuid, uuid, text, text, bigint, int) from public, anon;
grant execute on function public.get_audit_log(uuid, uuid, uuid, uuid, uuid, text, text, bigint, int) to authenticated;

-- ---------------------------------------------------------------------------
-- La lista de la IA y los permisos
-- ---------------------------------------------------------------------------
-- Se suman SOLO las dos que proponen. Aprobar, rechazar, ver y deshacer son de la persona
create or replace function public.ai_allowed_functions()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['ai_connection_status', 'ai_search', 'ai_list_pages', 'ai_read_page', 'ai_collections', 'ai_timelines',
               'ai_quests', 'ai_rolls', 'ai_my_sheet', 'ai_my_journal', 'ai_propose_sheet', 'ai_propose_journal'];
$$;

revoke all on function
  public.ai_save_proposal(public.agent_connections, text, uuid, uuid, uuid, uuid, text, jsonb, jsonb),
  public.take_proposal(uuid), public.require_person(), public.proposal_reachable(public.proposals),
  public.sheet_import_undo(public.character_sheets, uuid)
from public, anon, authenticated;
revoke all on function
  public.ai_paragraph_ref(uuid, text), public.ai_propose_sheet(text, jsonb, uuid),
  public.ai_propose_journal(text, text, uuid, text, jsonb, uuid), public.my_proposals(uuid),
  public.my_pending_proposals(uuid, uuid), public.reject_proposal(uuid), public.approve_proposal(uuid, text[]),
  public.ai_sheet_changes(uuid), public.verify_ai_change(uuid), public.undo_ai_change(uuid)
from public, anon;
grant execute on function
  public.ai_paragraph_ref(uuid, text), public.ai_propose_sheet(text, jsonb, uuid),
  public.ai_propose_journal(text, text, uuid, text, jsonb, uuid), public.my_proposals(uuid),
  public.my_pending_proposals(uuid, uuid), public.reject_proposal(uuid), public.approve_proposal(uuid, text[]),
  public.ai_sheet_changes(uuid), public.verify_ai_change(uuid), public.undo_ai_change(uuid)
to authenticated;

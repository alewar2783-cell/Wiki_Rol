-- T10d (AI-03, AI-04): la IA del GM propone páginas nuevas y cambios en la wiki. Igual que en la T10c, solo guarda una fila en
-- `proposals`: nada se crea ni cambia hasta que el GM lo aprueba en la web. Lo nuevo nace oculto, y quién ve algo no se propone.

alter table public.proposals drop constraint proposals_target_check;
alter table public.proposals add constraint proposals_target_check check (target in ('sheet', 'journal', 'wiki'));
alter table public.proposals drop constraint proposals_check;
alter table public.proposals add constraint proposals_check
  check (case target when 'sheet' then sheet_id is not null when 'journal' then participation_id is not null else true end);
create index proposals_page_idx on public.proposals (page_id) where target = 'wiki';
comment on column public.proposals.gm_verified_at is
  'En la ficha: el GM lo dio por visto. En la wiki: ya revisó lo que escribió la IA; hasta entonces la página lleva la marca.';

-- ---------------------------------------------------------------------------
-- Quién y dónde
-- ---------------------------------------------------------------------------
-- ¿Dirige este mundo? A diferencia de my_gm_world_ids(), no depende del interruptor de los secretos: no dice qué puede leer su IA
create function public.directs_world(p_world_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.world_members m
    join public.worlds w on w.id = m.world_id and w.deleted_at is null
    where m.world_id = p_world_id and m.user_id = (select auth.uid()) and m.role = 'gm');
$$;

-- ¿La IA conectada puede proponer en esta página? (null: ¿puede proponer en la wiki?). A una persona le contesta siempre que no.
-- No dice si la IA la puede leer: eso lo decide antes ai_pages(), con los permisos de la conexión.
create function public.ai_wiki_target(p_page_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.ai_connection() c
    where 'propose_wiki' = any (c.scopes) and public.directs_world(c.world_id)
      and (p_page_id is null or exists (
        select 1 from public.pages p
        where p.id = p_page_id and p.world_id = c.world_id and p.kind = 'page' and p.deleted_at is null
          and p.journal_participation_id is null
          -- las notas de la ficha de un jugador son suyas (AI-04)
          and not exists (select 1 from public.character_sheets s where s.page_id = p.id and s.participation_id is not null))));
$$;

-- Igual que en 20261231232000, y además `ref` en las páginas de la wiki donde esta IA puede proponer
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
  v_refs boolean;
begin
  select * into v_page from public.ai_pages() a where a.id = p_page_id;
  if v_page.id is null then
    return null;
  end if;
  select * into v_view from public.get_page_view(p_page_id);
  v_refs := v_page.journal_participation_id is not null or public.ai_wiki_target(p_page_id);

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
           -- cómo nombrar el párrafo para proponer un cambio
           'ref', case when v_refs then public.ai_paragraph_ref(t.id, t.type::text) end,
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

-- ---------------------------------------------------------------------------
-- Proponer (lo que llama la IA)
-- ---------------------------------------------------------------------------
-- Igual que en 20261231232000, y además las de la wiki: de quien sigue dirigiendo, sobre algo que no está en la papelera
create or replace function public.proposal_reachable(p public.proposals)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p.world_id = any (public.my_world_ids())
    and case p.target
          when 'sheet' then coalesce(public.sheet_viewer(p.sheet_id), '') = 'owner'
          when 'wiki' then public.directs_world(p.world_id)
               and (p.status <> 'pending' and p.page_id is null or coalesce(p.page_id, (p.ops ->> 'parent_id')::uuid) is null
                    or public.page_is_live(coalesce(p.page_id, (p.ops ->> 'parent_id')::uuid)))
          else p.participation_id = any (public.my_participation_ids())
               and (p.page_id is null and p.status <> 'pending' or coalesce(public.page_is_live(coalesce(p.page_id,
                    (select pa.journal_page_id from public.participations pa where pa.id = p.participation_id))), false)) end;
$$;

-- Guarda la propuesta. La llama ai_propose_wiki, que ya miró qué lee la IA; acá se vuelve a comprobar lo demás.
-- p_changes = [{"id": bloque, "text": "…"}]
create function public.ai_save_wiki_proposal(
  p_summary text, p_text text, p_page_id uuid, p_title text, p_changes jsonb, p_parent_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_changes jsonb;
  v_seen jsonb;
begin
  if not public.ai_wiki_target(p_page_id) then
    return '{"error": "not_allowed"}';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'text', x.new) order by c.n)
                    filter (where public.sheet_import_rich(x.new) -> 'rich' is distinct from b.content -> 'rich'), '[]'),
         -- (la huella y no el texto: no queda otra copia)
         coalesce(jsonb_object_agg(b.id, md5(b.content::text)), '{}')
  into v_changes, v_seen
  from jsonb_array_elements(p_changes) with ordinality as c (value, n)
  join public.blocks b on b.id = (c.value ->> 'id')::uuid and b.page_id = p_page_id and b.deleted_at is null
  -- «## Título» en un párrafo que ya es título: la marca sobra
  cross join lateral (select case when b.type = 'paragraph' then c.value ->> 'text'
                                  else regexp_replace(c.value ->> 'text', '^(#{1,6}|[-*>]|[0-9]+[.])[ ]+', '') end as new) x;
  if v_changes = '[]' and p_text is null then
    return '{"error": "nothing"}';
  end if;
  return public.ai_save_proposal(public.ai_connection(), 'wiki', null, null, p_page_id, p_page_id, p_summary,
    jsonb_strip_nulls(jsonb_build_object('title', p_title, 'parent_id', p_parent_id, 'text', p_text, 'changes', v_changes)), v_seen);
end;
$$;

-- Una página nueva (título y texto, adentro de otra o suelta), texto al final de una que ya está, o párrafos cambiados o borrados
-- (texto vacío). p_changes = [{"parrafo": ref, "texto": "…"}].
-- Corre con los permisos de la persona: lo que la IA no lee se contesta igual que lo que no existe, también con el interruptor de
-- los secretos apagado. Por eso mira solo lo que devuelven ai_pages() y get_page_blocks(), nunca la tabla entera.
create function public.ai_propose_wiki(
  p_summary text, p_text text default null, p_page_id uuid default null, p_title text default null,
  p_changes jsonb default '[]', p_parent_id uuid default null
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_text text := nullif(btrim(coalesce(p_text, ''), E' \t\r\n'), '');
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_new text;
  v_id uuid;
  v_change jsonb;
  v_shown jsonb := '[]';
  v_changes jsonb := '[]';
  v_bad jsonb := '[]';
begin
  if not public.ai_wiki_target() then
    return '{"error": "not_allowed"}';
  end if;
  if char_length(coalesce(v_text, '')) > 20000 or jsonb_typeof(coalesce(p_changes, '[]')) <> 'array'
     or jsonb_array_length(coalesce(p_changes, '[]')) > 50 or octet_length(p_changes::text) > 200000 then
    return '{"error": "invalid"}';
  end if;
  if p_page_id is null then
    if p_parent_id is not null and not exists (
         select 1 from public.ai_pages() a where a.id = p_parent_id and a.journal_participation_id is null) then
      return '{"error": "not_found"}';
    elsif v_title is null or v_text is null or char_length(v_title) > 200 or coalesce(p_changes, '[]') <> '[]' then
      return '{"error": "page"}';
    end if;
  else
    if not exists (select 1 from public.ai_pages() a where a.id = p_page_id) or not public.ai_wiki_target(p_page_id) then
      return '{"error": "not_found"}';
    elsif v_title is not null or p_parent_id is not null then
      return '{"error": "title_fixed"}';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'parent', b.parent_block_id, 'ref', public.ai_paragraph_ref(b.id, b.type::text))), '[]')
    into v_shown
    from public.get_page_blocks(p_page_id) b
    where exists (select 1 from public.blocks x where x.id = b.id); -- RLS
  end if;

  for v_change in select * from jsonb_array_elements(coalesce(p_changes, '[]')) loop
    v_new := btrim(coalesce(v_change ->> 'texto', ''), E' \t\r\n');
    select (s ->> 'id')::uuid into v_id from jsonb_array_elements(v_shown) s
    where s ->> 'ref' = v_change ->> 'parrafo'
      -- uno con otros adentro no se borra. Si los de adentro no los lee, no se le dice: lo ve el GM al revisar
      and (v_new <> '' or not exists (select 1 from jsonb_array_elements(v_shown) c where c ->> 'parent' = s ->> 'id'));
    if v_id is null or v_changes @> jsonb_build_array(jsonb_build_object('id', v_id)) or char_length(v_new) > 20000 then
      v_bad := v_bad || jsonb_build_object('name', coalesce(v_change ->> 'parrafo', ''), 'reason', 'parrafo');
    else
      v_changes := v_changes || jsonb_build_object('id', v_id, 'text', v_new);
    end if;
  end loop;
  if v_bad <> '[]' then
    return jsonb_build_object('error', 'lines', 'lines', v_bad);
  end if;
  return public.ai_save_wiki_proposal(p_summary, v_text, p_page_id, v_title, v_changes, p_parent_id);
end;
$$;

-- El texto de la IA en bloques: una línea «# …», «## …» o «### …» es un título, una «- …» es un punto de una lista y lo demás,
-- párrafos separados por una línea en blanco
create function public.ai_text_blocks(p_text text)
returns table (n bigint, type text, content jsonb)
language sql
immutable
set search_path = ''
as $$
  select row_number() over (order by t.ord), k.type,
         public.sheet_import_rich(case when k.type = 'paragraph' then t.line else regexp_replace(t.line, '^(#{1,3}|[-*])[ ]+', '') end)
  from regexp_split_to_table(
         regexp_replace(replace(p_text, E'\r', ''), E'(^|\n)((#{1,3}|[-*])[ ]+[^ \n][^\n]*)', E'\n\n\\2\n\n', 'g'),
         E'\n[ \t]*\n\\s*') with ordinality as t (line, ord)
  cross join lateral (select case when t.line ~ '^#{1,3}[ ]' then 'heading_' || length(substring(t.line from '^#+'))
                                  when t.line ~ '^[-*][ ]+[^ ]' then 'bulleted_item' else 'paragraph' end as type) k
  where btrim(t.line, E' \t\n') <> '';
$$;

-- ---------------------------------------------------------------------------
-- Revisar (solo la persona, en la web)
-- ---------------------------------------------------------------------------
-- Las páginas que no ven todos los jugadores y que un texto nombra. En la web, su nombre dentro de un párrafo se lee «???»; si la IA
-- lo reescribe como texto común, lo leerían. Lo usa solo la revisión del GM.
create function public.hidden_names(p_world_id uuid, p_text text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  with words as (select ' ' || regexp_replace(lower(p_text), '[^[:alnum:]]+', ' ', 'g') || ' ' as body)
  select coalesce(array_agg(distinct p.title order by p.title), '{}')
  from public.pages p, words w
  cross join lateral unnest(p.aliases || p.title) as n (name)
  cross join lateral (select btrim(regexp_replace(lower(n.name), '[^[:alnum:]]+', ' ', 'g')) as plain) x
  where p.world_id = p_world_id and p.deleted_at is null and p.kind in ('page', 'folder') and p.eff_visibility <> 'all'
    and p.journal_participation_id is null and char_length(x.plain) > 2 and strpos(w.body, ' ' || x.plain || ' ') > 0;
$$;

-- Igual que en 20261231232000, y además lo de la wiki: dónde va, si la leen los jugadores y qué párrafos están ocultos
create or replace function public.my_proposals(p_world_id uuid)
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
        'title', coalesce(t.title, j.title, p.ops ->> 'title'),
        'folder', f.title,
        'title_taken', p.status = 'pending' and p.target = 'wiki' and p.ops ? 'title' and public.page_title_taken(p.world_id, p.ops ->> 'title'),
        'players_read', p.status = 'pending' and p.target = 'wiki' and coalesce(t.eff_visibility <> 'gm', false),
        'ops', p.ops, 'seen', case when p.target = 'sheet' then p.seen end,
        'plan', case when p.status = 'pending' and p.target = 'sheet' then public.sheet_import_plan(s, p.ops) end,
        'paragraphs', case when p.status = 'pending' and p.target <> 'sheet' then (
           select coalesce(jsonb_object_agg(c ->> 'id', jsonb_build_object(
                    'text', public.block_plain_text(b.content, b.world_id),
                    'changed', md5(b.content::text) is distinct from p.seen ->> (c ->> 'id'),
                    'shared', p.target = 'journal' and b.eff_visibility <> 'private',
                    'hidden', p.target = 'wiki' and b.eff_visibility = 'gm',
                    'names', case when p.target = 'wiki' and b.eff_visibility <> 'gm' then public.hidden_names(p.world_id, c ->> 'text') end,
                    'nested', exists (select 1 from public.blocks x where x.parent_block_id = b.id and x.deleted_at is null),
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
    left join public.pages f on f.id = (p.ops ->> 'parent_id')::uuid
    left join public.sheet_imports i on i.id = p.id
    where p.n <= 20
  ), '[]');
end;
$$;

-- Igual que en 20261231232000, y además la wiki. Lo nuevo nace oculto: la página entera, o cada párrafo que se agrega a una que ya
-- está. Antes de cambiar una página queda un punto de guardado: se vuelve atrás desde su historial.
create or replace function public.approve_proposal(p_id uuid, p_picks text[])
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
  v_level public.visibility_level := 'private';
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
  if p.target = 'wiki' and p.page_id is not null then
    perform public.create_save_point(p.page_id, 'Antes de lo que propuso la IA');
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
    if p.target = 'journal' then
      -- Solo en el diario propio y vivo, como `blocks_write_journal`
      perform public.journal_participation(p.participation_id, true);
    elsif not p.world_id = any (public.my_gm_world_ids()) then
      raise insufficient_privilege using message = 'NOT_ALLOWED';
    end if;
    if v_page is not null then
      perform 1 from public.pages g where g.id = v_page for update;
      if not (public.page_is_live(v_page) and (p.target = 'wiki' or public.is_my_journal_entry(v_page))) then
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
      if p.target = 'journal' then
        v_page := coalesce(v_page, public.create_journal_entry(p.participation_id, p.ops ->> 'title'));
      elsif v_page is not null then
        v_level := 'gm';
      else
        insert into public.pages (world_id, parent_id, kind, title, position, visibility)
        values (p.world_id, (p.ops ->> 'parent_id')::uuid, 'page', p.ops ->> 'title',
                coalesce((select max(g.position collate "C") || 'V' from public.pages g
                          where g.world_id = p.world_id and g.parent_id is not distinct from (p.ops ->> 'parent_id')::uuid), 'a0'), 'gm')
        returning id into v_page;
        -- la página está oculta entera; sus párrafos se verán el día que el GM la muestre
        v_level := 'all';
      end if;
      select coalesce(max(b.position), 'a0') into v_position from public.blocks b
      where b.page_id = v_page and b.parent_block_id is null;
      -- Lo que se agrega nace privado, también en un capítulo compartido (como lo escrito sin conexión)
      insert into public.blocks (world_id, page_id, type, content, position, visibility, visible_to)
      select p.world_id, v_page, t.type, t.content, v_position || lpad(t.n::text, 4, '0') || 'V', v_level, '{}'
      from public.ai_text_blocks(p.ops ->> 'text') t;
    end if;
  end if;

  perform set_config('request.headers', coalesce(v_headers, ''), true);
  if p.target = 'wiki' then
    -- lo aprobado es un punto más del historial de la página, con el nombre de la IA. Sin esto, «restaurar» no vería ningún cambio
    update public.change_batches set kind = 'checkpoint', page_id = v_page, snapshot = public.page_snapshot(v_page), created_at = clock_timestamp()
    where id = v_batch;
  end if;
  update public.proposals
  set status = v_status, reviewed_at = now(), applied_batch_id = v_batch, page_id = v_page, ops = '{}', seen = '{}',
      -- solo lo que la IA escribió de cero queda marcado; un cambio el GM ya lo vio al aprobarlo
      gm_verified_at = case when p.target = 'wiki' and not 'text' = any (p_picks) then now() end
  where id = p.id;
  update public.notifications set read_at = coalesce(read_at, now()) where proposal_id = p.id and kind = 'ai_proposal';
  return v_status;
end;
$$;

-- La marca de una página de la wiki, para el GM: cuántas propuestas suyas la esperan y si falta revisar algo que escribió la IA.
-- No es una columna de `pages`: un jugador que ve la página se enteraría de que hay algo oculto.
create function public.ai_page_state(p_page_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'pending', count(*) filter (where p.status = 'pending' and p.author_user_id = (select auth.uid())),
    'unreviewed', count(*) filter (where p.status in ('approved', 'partially_approved') and p.gm_verified_at is null) > 0)
  from public.proposals p
  where p.page_id = p_page_id and p.target = 'wiki' and not public.is_ai_request()
    and p.world_id = any (public.my_gm_world_ids());
$$;

-- «Ya lo revisé»: saca la marca. No muestra nada: eso se hace como siempre, aparte
create function public.review_ai_page(p_page_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.require_person();
  update public.proposals p set gm_verified_by = (select auth.uid()), gm_verified_at = now()
  where p.page_id = p_page_id and p.target = 'wiki' and p.status in ('approved', 'partially_approved') and p.gm_verified_at is null
    and p.world_id = any (public.my_gm_world_ids());
end;
$$;

-- ---------------------------------------------------------------------------
-- La lista de la IA y los permisos
-- ---------------------------------------------------------------------------
-- Se suma SOLO la que propone
create or replace function public.ai_allowed_functions()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['ai_connection_status', 'ai_search', 'ai_list_pages', 'ai_read_page', 'ai_collections', 'ai_timelines',
               'ai_quests', 'ai_rolls', 'ai_my_sheet', 'ai_my_journal', 'ai_propose_sheet', 'ai_propose_journal', 'ai_propose_wiki'];
$$;

revoke all on function public.directs_world(uuid), public.ai_text_blocks(text), public.hidden_names(uuid, text) from public, anon, authenticated;
revoke all on function
  public.ai_wiki_target(uuid), public.ai_propose_wiki(text, text, uuid, text, jsonb, uuid),
  public.ai_save_wiki_proposal(text, text, uuid, text, jsonb, uuid), public.ai_page_state(uuid), public.review_ai_page(uuid)
from public, anon;
grant execute on function
  public.ai_wiki_target(uuid), public.ai_propose_wiki(text, text, uuid, text, jsonb, uuid),
  public.ai_save_wiki_proposal(text, text, uuid, text, jsonb, uuid), public.ai_page_state(uuid), public.review_ai_page(uuid)
to authenticated;

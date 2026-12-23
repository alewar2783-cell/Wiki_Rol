-- Tests pgTAP: lo que propone la IA del GM en la wiki (T10d). Solo guarda una propuesta; el GM la aprueba. Lo nuevo nace oculto, un
-- jugador no se entera de nada, y con los secretos apagados la IA no propone sobre lo que no lee ni se entera de que existe.
begin;
select plan(68);

\set eldoria '''e1d00000-0000-4000-8000-000000000001'''
\set vesna '''e1d00000-0000-4000-8000-000000000115'''
\set oculta '''e1d00000-0000-4000-8000-000000000112'''
\set nada '''00000000-0000-4000-8000-00000000dead'''
create temp table who as
  select split_part(email, '@', 1) as name, id from auth.users where email in ('gm@wiki.local', 'ana@wiki.local', 'bruno@wiki.local');
create temp table made (name text primary key, id uuid);
grant all on who, made to authenticated;
insert into public.agent_connections (world_id, user_id, client_id, name, scopes, expires_at)
  select :eldoria, id, 'ia', 'Claude de ' || name,
         case name when 'gm' then '{read,propose_wiki}' when 'bruno' then '{read}' else '{read,propose_sheet,propose_journal}' end::text[],
         now() + interval '1 day' from who;

create function pg_temp.act_as(p_name text, p_ai boolean default false) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', (jsonb_build_object('sub', (select id from who where name = p_name), 'role', 'authenticated')
           || case when p_ai then '{"client_id": "ia"}' else '{}' end::jsonb)::text, true);
$$;
create function pg_temp.id(p_name text) returns uuid language sql as $$ select id from made where name = p_name $$;
create function pg_temp.keep(p_name text, p_answer jsonb) returns text language plpgsql as $$
begin
  if p_answer ? 'id' then insert into made values (p_name, (p_answer ->> 'id')::uuid); end if;
  return coalesce(p_answer ->> 'error', 'guardada');
end $$;
create function pg_temp.mine(p_name text) returns jsonb language sql as $$
  select p from jsonb_array_elements(public.my_proposals('e1d00000-0000-4000-8000-000000000001')) p
  where p ->> 'id' = (select id::text from made where name = p_name) $$;
-- Lo que hay de verdad, sin mirar permisos
create function pg_temp.block(p_ref text) returns text language sql security definer as $$
  select public.block_plain_text(content, world_id) || ' [' || eff_visibility || ']' || case when deleted_at is null then '' else ' borrado' end
  from public.blocks where id = ('e1d00000-0000-4000-8000-' || p_ref)::uuid $$;
create function pg_temp.page_of(p_name text) returns public.pages language sql security definer as $$
  select g.* from public.proposals p join public.pages g on g.id = p.page_id where p.id = (select id from made where name = p_name) $$;
create function pg_temp.layout(p_name text) returns text language sql security definer as $$
  select string_agg(type || ' ' || eff_visibility, ', ' order by position) from public.blocks where page_id = (select id from pg_temp.page_of(p_name)) $$;
create function pg_temp.count_all() returns text language sql security definer as $$
  select (select count(*) from public.pages) || ' ' || (select count(*) from public.blocks) || ' ' || (select md5(string_agg(content::text, '' order by id)) from public.blocks) $$;
create function pg_temp.notices(p_name text) returns bigint language sql security definer as $$
  select count(*) from public.notifications where user_id = (select id from who where name = p_name) $$;
create temp table start as select pg_temp.count_all() as everything, pg_temp.notices('ana') as ana, pg_temp.notices('bruno') as bruno;
grant all on start to authenticated;

-- ── Quién puede proponer en la wiki ──
select pg_temp.act_as('gm');
select is(public.ai_propose_wiki('x', 'y', null, 'z') ->> 'error', 'not_allowed', 'sin la llave de una IA no se propone');
select is(public.ai_save_wiki_proposal('x', 'y', null, 'z', '[]', null) ->> 'error', 'not_allowed', 'ni por la función de adentro');
select is(public.ai_wiki_target(:vesna), false, 'y a una persona no le contesta nada');
select pg_temp.act_as('ana', true);
select is(public.ai_propose_wiki('x', 'y', null, 'z') ->> 'error', 'not_allowed', 'la IA de una jugadora no propone en la wiki');
select is(public.ai_propose_wiki('x', 'y', :oculta), public.ai_propose_wiki('x', 'y', :nada), 'y una página oculta le contesta igual que una que no existe');
select is(public.ai_read_page(:vesna) @? '$.items[*].ref', false, 'ni le llega cómo nombrar los párrafos');
reset role;
update public.agent_connections set scopes = '{read,propose_wiki}' where name = 'Claude de ana';
select pg_temp.act_as('ana', true);
select is(public.ai_propose_wiki('x', 'y', null, 'z') ->> 'error', 'not_allowed', 'aunque la conexión lo dijera: hay que dirigir el mundo');
reset role;
update public.agent_connections set scopes = '{read,propose_sheet,propose_journal}' where name = 'Claude de ana';

-- ── Proponer no crea ni cambia nada ──
select pg_temp.act_as('gm', true);
select ok(public.ai_read_page(:vesna) @? '$.items[*].ref', 'la IA del GM lee cómo nombrar los párrafos');
select is(pg_temp.keep('nueva', public.ai_propose_wiki('Una taberna', E'# La sala\nCANARIO-ia-pagina\n\n- Barra\n- Mesas', null, 'La taberna CANARIO-ia-titulo', '[]',
  'e1d00000-0000-4000-8000-000000000101')), 'guardada', 'propone una página nueva');
select is(pg_temp.keep('cambio', public.ai_propose_wiki('Retoques CANARIO-ia-resumen', 'CANARIO-ia-agregado', :vesna, null,
  '[{"parrafo": "000000000b05", "texto": "## Aspecto"}, {"parrafo": "000000000b06", "texto": "CANARIO-ia-parrafo"}, {"parrafo": "000000000b08", "texto": ""}, {"parrafo": "000000000b0c", "texto": "Otro pasado"}]')),
  'guardada', 'y cambios en una que ya está, también en lo oculto que lee');
select is(pg_temp.count_all(), (select everything from start), 'y no se creó ni cambió nada');
select is(public.ai_propose_wiki('x', 'y') ->> 'error', 'page', 'una página nueva necesita título y texto');
select is(public.ai_propose_wiki('x', 'y', :vesna, 'Otro título') ->> 'error', 'title_fixed', 'el título de una que ya está no se propone');
select is(public.ai_propose_wiki('x', null, :vesna, null, '[{"parrafo": "000000000b05", "texto": "Apariencia"}]') ->> 'error', 'nothing', 'si nada cambia, no se guarda');
select is(public.ai_propose_wiki('x', null, :vesna, null, '[{"parrafo": "000000000b0b", "texto": "a"}]') ->> 'error', 'lines', 'un panel no se cambia como texto');
select is(public.ai_propose_wiki('x', 'y', (select page_id from public.character_sheets where participation_id is not null limit 1)) ->> 'error', 'not_found',
  'las notas de la ficha de un jugador no son la wiki');
select is(public.ai_propose_wiki('x', 'y', 'e1d00000-0000-4000-8000-000000000132') ->> 'error', 'not_found', 'ni el diario de un jugador');
select is(public.ai_propose_wiki('x', 'y', null, 'z', '[]', 'e1d00000-0000-4000-8000-000000000131') ->> 'error', 'not_found', 'ni adentro de su diario');
select is(public.ai_propose_wiki('x', 'y', :nada) ->> 'error', 'not_found', 'ni una página que no existe');

-- ── La IA no aprueba ni saca la marca, aunque el portero fallara ──
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('nueva'), '{text}'), '42501', 'NOT_ALLOWED', 'la IA del GM no aprueba');
select throws_ok(format('select public.review_ai_page(%L)', :vesna), '42501', 'NOT_ALLOWED', 'ni da por revisado');
select is(public.ai_page_state(:vesna), '{"pending": 0, "unreviewed": false}', 'ni ve la marca');

-- ── Un jugador no se entera ──
create function pg_temp.player_sees(p_name text) returns text language plpgsql as $$
declare
  v_all text := '';
  v_id uuid;
begin
  perform pg_temp.act_as(p_name);
  select v_all || coalesce(string_agg(to_jsonb(n)::text, ''), '') into v_all from public.my_notifications('e1d00000-0000-4000-8000-000000000001', 100) n;
  v_all := v_all || public.my_proposals('e1d00000-0000-4000-8000-000000000001') || public.ai_sheet_changes('e1d00000-0000-4000-8000-000000000001');
  select v_all || coalesce(string_agg(p.title, ''), '') into v_all from public.pages p;
  select v_all || coalesce(string_agg(content::text, ''), '') into v_all from public.blocks;
  for v_id in select id from public.pages loop
    select v_all || coalesce(string_agg(content::text, ''), '') into v_all from public.get_page_blocks(v_id);
  end loop;
  return v_all || public.ai_page_state('e1d00000-0000-4000-8000-000000000115');
end $$;
select ok(pg_temp.player_sees('ana') !~ 'CANARIO-ia', 'Ana no ve nada de lo propuesto');
select ok(pg_temp.player_sees('bruno') !~ 'CANARIO-ia', 'Bruno tampoco');
select is(public.ai_page_state(:vesna), '{"pending": 0, "unreviewed": false}', 'ni un cartel en la página que sí ve');
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('cambio'), '{text}'), 'P0002', 'proposal_gone', 'ni la aprueba');
select throws_ok(format('select public.reject_proposal(%L)', pg_temp.id('cambio')), 'P0002', 'proposal_gone', 'ni la rechaza');
select is(array[pg_temp.notices('ana'), pg_temp.notices('bruno')], (select array[ana, bruno] from start), 'y no le llega ningún aviso');

-- ── La revisión ──
select pg_temp.act_as('gm');
select is(pg_temp.mine('nueva') ->> 'folder', 'Lugares', 'dice adónde va la página nueva');
select is(pg_temp.mine('nueva') -> 'players_read', 'false', 'que no la lee nadie más');
select is(pg_temp.mine('cambio') -> 'players_read', 'true', 'y avisa si la página la leen los jugadores');
select is(pg_temp.mine('cambio') #> '{paragraphs,e1d00000-0000-4000-8000-000000000b0c,hidden}', 'true', 'con cada párrafo oculto señalado');
select is(pg_temp.mine('cambio') #> '{paragraphs,e1d00000-0000-4000-8000-000000000b06,hidden}', 'false', 'y los que no');
select is(public.ai_page_state(:vesna), '{"pending": 1, "unreviewed": false}', 'el cartel de la página');

-- ── Aprobar una parte ──
reset role;
update public.blocks set content = public.sheet_import_rich('Lo cambió el GM') where id = 'e1d00000-0000-4000-8000-000000000b06';
select pg_temp.act_as('gm');
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('cambio'), '{text,c:e1d00000-0000-4000-8000-000000000b05,c:e1d00000-0000-4000-8000-000000000b06}'),
  'P0001', 'proposal_changed', 'lo que cambió después no se pisa');
select is(pg_temp.block('000000000b05'), 'Apariencia [all]', 'y no se aplica nada a medias');
select is(public.approve_proposal(pg_temp.id('cambio'),
  '{text,c:e1d00000-0000-4000-8000-000000000b05,c:e1d00000-0000-4000-8000-000000000b08,c:e1d00000-0000-4000-8000-000000000b0c}'), 'partially_approved', 'lo demás se aprueba');
select is(pg_temp.block('000000000b05'), 'Aspecto [all]', 'el título cambia y lo sigue viendo quien lo veía');
select is(pg_temp.block('000000000b0c'), 'Otro pasado [gm]', 'lo oculto sigue oculto');
select matches(pg_temp.block('000000000b08'), 'borrado$', 'lo borrado va a la papelera');
select is(pg_temp.block('000000000b06'), 'Lo cambió el GM [all]', 'y lo no elegido queda');
reset role;
select is((select string_agg(eff_visibility::text, ',') from public.blocks where page_id = :vesna and public.block_plain_text(content, world_id) = 'CANARIO-ia-agregado'), 'gm',
  'el texto agregado a una página que leen los jugadores nace oculto');
select is((select eff_visibility::text from public.pages where id = :vesna), 'all', 'y la página se sigue viendo igual que antes');
select is((select string_agg(distinct a.via || ' ' || b.label, ',') from public.audit_log a join public.change_batches b on b.id = a.batch_id where a.via = 'ai'),
  'ai Claude de gm', 'en la auditoría figura la IA, con su nombre');
select pg_temp.act_as('gm');
select is(public.approve_proposal(pg_temp.id('nueva'), '{text}'), 'approved', 'la página nueva se aprueba');
select is((select title || ' ' || eff_visibility || ' ' || (parent_id = 'e1d00000-0000-4000-8000-000000000101') from pg_temp.page_of('nueva')), 'La taberna CANARIO-ia-titulo gm true',
  'y nace oculta, en su carpeta');
select is(pg_temp.layout('nueva'),
  'heading_1 gm, paragraph gm, bulleted_item gm, bulleted_item gm', 'con sus títulos y listas, todo oculto');

-- ── La marca y volver atrás ──
select is(public.ai_page_state(:vesna), '{"pending": 0, "unreviewed": true}', 'lo que escribió la IA queda marcado');
select is(public.ai_page_state((select id from pg_temp.page_of('nueva'))) -> 'unreviewed', 'true', 'la página nueva también');
select ok(pg_temp.player_sees('ana') !~ 'CANARIO-ia', 'aprobado y todo, Ana no ve nada nuevo');
select is(public.ai_page_state(:vesna), '{"pending": 0, "unreviewed": false}', 'ni la marca');
select is(array[pg_temp.notices('ana'), pg_temp.notices('bruno')], (select array[ana, bruno] from start), 'ni recibe un aviso');
select public.review_ai_page(:vesna);
select pg_temp.act_as('gm');
select is(public.ai_page_state(:vesna) -> 'unreviewed', 'true', 'ni la puede sacar');
select lives_ok(format('select public.review_ai_page(%L)', :vesna), 'el GM la da por revisada');
select is(public.ai_page_state(:vesna) -> 'unreviewed', 'false', 'y la marca se va');
select is(public.get_page_history(:vesna) #>> '{0,label}', 'Claude de gm', 'el cambio figura en el historial de la página');
select lives_ok(format('select public.restore_save_point(%L)', (select h ->> 'id' from jsonb_array_elements(public.get_page_history(:vesna)) h
  where h ->> 'label' = 'Antes de lo que propuso la IA')), 'desde el historial vuelve a como estaba');
select is(pg_temp.block('000000000b05') || ' / ' || pg_temp.block('000000000b08'), 'Apariencia [all] / Dicen que nunca ha perdido un duelo. [all]', 'con lo cambiado y lo borrado');

-- ── Un nombre oculto en un párrafo a la vista (los jugadores leen «???») ──
select pg_temp.act_as('gm', true);
select is(pg_temp.keep('nombra', public.ai_propose_wiki('x', null, :vesna, null,
  '[{"parrafo": "000000000b0d", "texto": "Habla con el traidor, canario b27d90e5 oculta."}, {"parrafo": "000000000b0c", "texto": "El traidor CANARIO-b27d90e5-oculta"}]')), 'guardada', 'la IA lo escribe como texto común');
select pg_temp.act_as('gm');
select is((select string_agg(coalesce(v ->> 'names', 'oculto'), ' / ' order by k) from jsonb_each(pg_temp.mine('nombra') -> 'paragraphs') e (k, v)),
  'oculto / ["El traidor CANARIO-b27d90e5-oculta"]', 'y la revisión le avisa al GM qué nombre quedaría a la vista');

-- ── Con los secretos apagados ──
reset role;
create or replace function public.ai_gm_reads_secrets() returns boolean language sql stable set search_path = '' as 'select false';
select pg_temp.act_as('gm', true);
create temp table asked as
  select p.id, public.ai_propose_wiki('x', 'y', p.id) as page, public.ai_propose_wiki('x', 'y', null, 'z', '[]', p.id) as parent
  from (select id from pg_temp.page_of('nueva') union all select :oculta union all select 'e1d00000-0000-4000-8000-000000000111'
        union all select 'e1d00000-0000-4000-8000-0000000071a2' union all select :nada) p;
select is((select count(distinct (page, parent))::int from asked), 1, 'una página oculta, como página o como carpeta, contesta igual que una que no existe');
select is((select page || parent from asked limit 1), '{"error": "not_found"}', 'que no está');
select is(public.ai_propose_wiki('x', null, :vesna, null, '[{"parrafo": "000000000b0c", "texto": "a"}]') #> '{lines,0,reason}',
  public.ai_propose_wiki('x', null, :vesna, null, '[{"parrafo": "00000000dead", "texto": "a"}]') #> '{lines,0,reason}', 'un párrafo oculto, igual que uno que no existe');
select ok(not public.ai_read_page(:vesna)::text ~ '000000000b0c' and public.ai_read_page(:vesna) @? '$.items[*].ref', 'y solo le llega cómo nombrar los que lee');
select is(pg_temp.keep('apagado', public.ai_propose_wiki('x', null, :vesna, null, '[{"parrafo": "000000000b05", "texto": "Cara"}]')), 'guardada', 'sobre lo que lee sigue proponiendo');
-- Un párrafo que ve, con uno oculto adentro: borrarlo se contesta como cualquiera, y lo ve el GM al revisar
reset role;
insert into public.blocks (world_id, page_id, parent_block_id, type, content, position, visibility)
  values (:eldoria, :vesna, 'e1d00000-0000-4000-8000-000000000b08', 'paragraph', public.sheet_import_rich('CANARIO-adentro'), 'a0', 'gm');
select pg_temp.act_as('gm', true);
select is(pg_temp.keep('adentro', public.ai_propose_wiki('x', null, :vesna, null, '[{"parrafo": "000000000b08", "texto": ""}]')), 'guardada',
  'borrar un párrafo con algo oculto adentro no delata lo oculto');
select pg_temp.act_as('gm');
select is(pg_temp.mine('adentro') #> '{paragraphs,e1d00000-0000-4000-8000-000000000b08,nested}', 'true', 'el GM sí lo ve al revisar');
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('adentro'), '{c:e1d00000-0000-4000-8000-000000000b08}'), 'P0001', 'proposal_changed', 'y no se borra');

select * from finish();
rollback;

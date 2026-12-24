-- Tests pgTAP: lo que propone la IA de un jugador (T10c). La IA solo guarda una propuesta; la persona la aprueba, entera o en
-- parte, con sus permisos. Usa el mundo de ejemplo: la ficha de Lyra (Ana) y su diario.
begin;
select plan(67);

\set eldoria '''e1d00000-0000-4000-8000-000000000001'''
\set lyra '''e1d00000-0000-4000-8000-0000000000f1'''
create temp table who as
  select split_part(email, '@', 1) as name, id from auth.users where email in ('gm@wiki.local', 'ana@wiki.local', 'bruno@wiki.local');
create temp table made (name text primary key, id uuid);
grant all on who, made to authenticated;
insert into made select 'sheet', s.id from public.character_sheets s where s.participation_id = :lyra and s.kind = 'character';
insert into made select 'sheet_page', s.page_id from public.character_sheets s where s.id = (select id from made where name = 'sheet');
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
create function pg_temp.rich(p_text text) returns jsonb language sql security definer as $$ select public.sheet_import_rich(p_text) $$;
-- Lo que hay de verdad, sin mirar permisos
create function pg_temp.field(p_key text) returns jsonb language sql security definer as $$
  select value from public.sheet_fields where key = p_key and sheet_id = (select id from made where name = 'sheet') $$;
create function pg_temp.body(p_page uuid) returns text language sql security definer as $$
  select string_agg(public.block_plain_text(content, world_id) || ' [' || eff_visibility || ']', ' / ' order by position)
  from public.blocks where page_id = p_page and deleted_at is null $$;
create function pg_temp.proposal(p_id uuid) returns public.proposals language sql security definer as $$
  select * from public.proposals where id = p_id $$;
create function pg_temp.notices(p_name text) returns text language sql security definer as $$
  select string_agg(kind, ',' order by kind) from public.notifications
  where user_id = (select id from who where name = p_name) and kind like 'ai\_%' and read_at is null $$;
-- Guarda la propuesta con un nombre y contesta el error, si lo hubo
create function pg_temp.keep(p_name text, p_answer jsonb) returns text language plpgsql as $$
begin
  if p_answer ? 'id' then insert into made values (p_name, (p_answer ->> 'id')::uuid); end if;
  return coalesce(p_answer ->> 'error', 'guardada');
end $$;
create function pg_temp.mine(p_name text) returns jsonb language sql as $$
  select p from jsonb_array_elements(public.my_proposals('e1d00000-0000-4000-8000-000000000001')) p
  where p ->> 'id' = (select id::text from made where name = p_name) $$;

-- Ana abre su diario y escribe un capítulo con tres párrafos
select pg_temp.act_as('ana');
insert into made select 'journal', public.open_journal(:lyra);
insert into made select 'chapter', public.create_journal_entry(:lyra, 'En la posada');
insert into public.blocks (id, world_id, page_id, type, content, position, visibility) values
  ('c1000000-0000-4000-8000-0000000000a1', :eldoria, pg_temp.id('chapter'), 'paragraph', pg_temp.rich('Uno'), 'a0', 'all'),
  ('c1000000-0000-4000-8000-0000000000a2', :eldoria, pg_temp.id('chapter'), 'paragraph', pg_temp.rich('Dos'), 'a1', 'all'),
  ('c1000000-0000-4000-8000-0000000000a3', :eldoria, pg_temp.id('chapter'), 'paragraph', pg_temp.rich('Tres'), 'a2', 'all');

-- ── Quién puede proponer ──
select is(public.ai_propose_sheet('x', '{"valores": {"armadura": {"number": 15}}}') ->> 'error', 'not_allowed', 'sin la llave de una IA no se propone');
select pg_temp.act_as('bruno', true);
select is(public.ai_propose_sheet('x', '{}') ->> 'error', 'not_allowed', 'una IA de solo leer no propone en la ficha');
select is(public.ai_propose_journal('x', 'y', null, 'z') ->> 'error', 'not_allowed', 'ni en el diario');
select pg_temp.act_as('gm', true);
select is(public.ai_propose_sheet('x', '{}', pg_temp.id('sheet')) ->> 'error', 'not_allowed', 'la IA del GM no propone en la ficha de un jugador');

-- ── La ficha: proponer no cambia nada ──
select pg_temp.act_as('ana', true);
select ok(public.ai_my_sheet() -> 'fields' @> '[{"key": "armadura"}]', 'la IA lee las claves de la ficha');
select is(pg_temp.keep('p1', public.ai_propose_sheet('Subo la armadura', '{
  "valores": {"armadura": {"number": 15}, "velocidad": {"number": 9}, "destreza": {"number": 10}},
  "notas": [{"titulo": "Botín", "texto": "Encontró un mapa"}],
  "objetos": [{"ref": "soga", "nombre": "Soga", "cantidad": 2}]}')), 'guardada', 'la IA propone');
select is(pg_temp.field('armadura'), '{}', 'y el campo sigue igual');
select is(public.ai_propose_sheet('Otra vez', '{
  "valores": {"armadura": {"number": 15}, "velocidad": {"number": 9}},
  "notas": [{"titulo": "Botín", "texto": "Encontró un mapa"}],
  "objetos": [{"ref": "soga", "nombre": "Soga", "cantidad": 2}]}') ->> 'id', pg_temp.id('p1')::text, 'repetirla no la duplica (y lo que no cambia nada se quita)');
select is(public.ai_propose_sheet('x', '{"valores": {"destreza": {"number": 10}}}') ->> 'error', 'nothing', 'si nada cambia, no se guarda');
select is(public.ai_propose_sheet('x', '{"valores": {"iniciativa": {"number": 3}, "noexiste": {"number": 1}}}') #>> '{lines,1,reason}', 'desconocido',
  'una línea mala se explica y no se guarda nada');
select is(public.ai_propose_sheet('', '{"valores": {"armadura": {"number": 1}}}') ->> 'error', 'summary', 'hace falta un resumen');
select is(public.ai_propose_sheet('x', '{"valores": []}') ->> 'error', 'invalid', 'y la forma esperada');
select is(public.ai_propose_sheet('x', '{}', '00000000-0000-4000-8000-00000000dead'), public.ai_propose_sheet('x', '{}', pg_temp.id('chapter')),
  'una ficha que no existe y algo que no es suyo: la misma respuesta');
reset role;
update public.sheet_fields set is_hidden = true where key = 'especie' and sheet_id = pg_temp.id('sheet');
select pg_temp.act_as('ana', true);
select is(public.ai_propose_sheet('x', '{"valores": {"especie": {"text": "a"}}}') #> '{lines,0,reason}',
  public.ai_propose_sheet('x', '{"valores": {"noexiste": {"text": "a"}}}') #> '{lines,0,reason}', 'un campo oculto se contesta como uno que no existe');

-- ── La IA no aprueba ni mira las propuestas, aunque el portero fallara ──
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('p1'), '{v:armadura}'), '42501', 'NOT_ALLOWED', 'la IA no aprueba');
select throws_ok(format('select public.reject_proposal(%L)', pg_temp.id('p1')), '42501', 'NOT_ALLOWED', 'no rechaza');
select throws_ok(format('select public.my_proposals(%L)', :eldoria), '42501', 'NOT_ALLOWED', 'no las lista');
select throws_ok(format('select public.undo_ai_change(%L)', pg_temp.id('p1')), '42501', 'NOT_ALLOWED', 'no deshace');
select throws_ok(format('select public.verify_ai_change(%L)', pg_temp.id('p1')), '42501', 'NOT_ALLOWED', 'no da por visto');
select throws_ok(format('select public.ai_sheet_changes(%L)', :eldoria), '42501', 'NOT_ALLOWED', 'no ve los cambios de las fichas');
select throws_ok('select * from public.proposals', '42501', null, 'nadie lee la tabla directo');
select throws_ok('delete from public.proposals', '42501', null, 'ni la toca');

-- ── Solo quien conectó la IA la ve y la decide ──
select is(pg_temp.notices('ana'), 'ai_proposal', 'a Ana le llega un aviso (uno solo)');
select is(pg_temp.notices('gm'), null, 'al GM, nada mientras espera');
select pg_temp.act_as('bruno');
select is(public.my_proposals(:eldoria), '[]', 'Bruno no la ve');
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('p1'), '{v:armadura}'), 'P0002', 'proposal_gone', 'ni la aprueba');
select pg_temp.act_as('gm');
select is(public.my_proposals(:eldoria), '[]', 'el GM tampoco');
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('p1'), '{v:armadura}'), 'P0002', 'proposal_gone', 'ni la aprueba');
select is(public.ai_sheet_changes(:eldoria), '[]', 'ni la encuentra entre los cambios de las fichas');

-- ── Revisar y aprobar una parte ──
select pg_temp.act_as('ana');
select is(public.my_pending_proposals(:eldoria, pg_temp.id('sheet')), 1, 'el cartel de la ficha');
select is(jsonb_array_length(pg_temp.mine('p1') #> '{plan,valores}'), 2, 've el cambio real, con lo que hay hoy');
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('p1'), '{v:destreza}'), '22023', null, 'no se aprueba algo que no estaba');
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('p1'), '{}'), '22023', null, 'ni nada');
reset role;
update public.sheet_fields set value = '{"number": 12}' where key = 'velocidad' and sheet_id = pg_temp.id('sheet');
select pg_temp.act_as('ana');
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('p1'), '{v:armadura,v:velocidad}'), 'P0001', 'proposal_changed',
  'si algo elegido cambió desde la propuesta, no se pisa');
select is(pg_temp.field('armadura'), '{}', 'y no se aplica nada a medias');
select is(public.approve_proposal(pg_temp.id('p1'), '{v:armadura,t:0,o:0}'), 'partially_approved', 'lo demás se aprueba igual');
select is(pg_temp.field('armadura') || pg_temp.field('velocidad'), '{"number": 12}', 'lo no elegido queda como estaba');
select is(pg_temp.field('armadura'), '{"number": 15}', 'y lo elegido cambia');
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('p1'), '{v:armadura}'), 'P0002', 'proposal_gone', 'no se aprueba dos veces');
reset role;
select is((select ops || seen from pg_temp.proposal(pg_temp.id('p1'))), '{}', 'ya decidida, no guarda copia de los valores');
select is((select string_agg(distinct a.via || ' ' || b.label || ' ' || b.kind, ',') from public.audit_log a join public.change_batches b on b.id = a.batch_id
           where b.id = (pg_temp.proposal(pg_temp.id('p1'))).applied_batch_id), 'ai Claude de ana proposal', 'en la auditoría figura la IA, con su nombre');
select is(coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-batch-id', null, 'y lo que siga en el mismo pedido, no');

-- ── El GM: aviso, visto y deshacer ──
select is(pg_temp.notices('gm'), 'ai_sheet_change', 'al aprobarla, el GM recibe el aviso');
select pg_temp.act_as('gm');
select is(public.ai_sheet_changes(:eldoria) #> '{0,fields,0,after}', '{"number": 15}', 've el cambio real');
select lives_ok(format('select public.verify_ai_change(%L)', pg_temp.id('p1')), 'lo da por visto');
select is((select string_agg(distinct agent_name, ',') from public.get_audit_log(:eldoria, p_via => 'ai')), 'Claude de ana', 'la auditoría le dice qué IA fue');
select is(pg_temp.notices('gm'), null, 'y el aviso queda leído');
select pg_temp.act_as('bruno');
select throws_ok(format('select public.undo_ai_change(%L)', pg_temp.id('p1')), 'P0002', 'proposal_gone', 'otro jugador no lo deshace');
select is(public.ai_sheet_changes(:eldoria), '[]', 'ni lo ve');
select pg_temp.act_as('gm');
select lives_ok(format('select public.undo_ai_change(%L)', pg_temp.id('p1')), 'el GM lo deshace');
select is(pg_temp.field('armadura'), '{}', 'la ficha vuelve a como estaba');
select is(pg_temp.notices('ana'), 'ai_change_undone', 'y Ana se entera');
select throws_ok(format('select public.undo_ai_change(%L)', pg_temp.id('p1')), 'P0001', 'sheet_import_undo_rejected', 'dos veces no');

-- ── El diario ──
select pg_temp.act_as('ana', true);
select is(pg_temp.keep('j1', public.ai_propose_journal('Corrijo y sigo', E'Sigue\n\nMás', pg_temp.id('chapter'), null,
  '[{"parrafo": "0000000000a1", "texto": "Uno mejor"}, {"parrafo": "0000000000a2", "texto": ""}, {"parrafo": "0000000000a3", "texto": "Tres mejor"}]')),
  'guardada', 'propone cambiar, borrar y agregar párrafos');
select is(pg_temp.keep('j2', public.ai_propose_journal('Capítulo nuevo', 'Había una vez', null, 'Otro día')), 'guardada', 'y un capítulo nuevo');
select is(public.ai_propose_journal('x', null, pg_temp.id('chapter'), null, '[{"parrafo": "000000000d20", "texto": "a"}]') ->> 'error', 'lines', 'un párrafo de otra página, no');
select is(public.ai_propose_journal('x', 'a', 'e1d00000-0000-4000-8000-000000000132'), public.ai_propose_journal('x', 'a', '00000000-0000-4000-8000-00000000dead'),
  'el diario compartido de Bruno y uno que no existe: la misma respuesta');
select is(pg_temp.body(pg_temp.id('chapter')), 'Uno [private] / Dos [private] / Tres [private]', 'el diario sigue igual');
select pg_temp.act_as('ana');
update public.blocks set content = pg_temp.rich('Tres mío') where id = 'c1000000-0000-4000-8000-0000000000a3';
select throws_ok(format('select public.approve_proposal(%L, %L)', pg_temp.id('j1'), '{c:c1000000-0000-4000-8000-0000000000a1,c:c1000000-0000-4000-8000-0000000000a3}'),
  'P0001', 'proposal_changed', 'un párrafo que Ana cambió después no se pisa');
select isnt(public.approve_proposal(pg_temp.id('j1'), '{text,c:c1000000-0000-4000-8000-0000000000a1,c:c1000000-0000-4000-8000-0000000000a2}'), 'approved', 'lo demás se aprueba, y figura como una parte');
select is(pg_temp.body(pg_temp.id('chapter')), 'Uno mejor [private] / Tres mío [private] / Sigue [private] / Más [private]', 'se aplica solo lo elegido, y queda privado');
select is(public.approve_proposal(pg_temp.id('j2'), '{text}'), 'approved', 'el capítulo nuevo se aprueba entero');
reset role;
select is((select title || ' ' || eff_visibility from public.pages where id = (pg_temp.proposal(pg_temp.id('j2'))).page_id), 'Otro día private', 'y nace privado');
select is(pg_temp.notices('gm'), null, 'el GM no recibe ningún aviso por el diario');
select pg_temp.act_as('gm');
select is(jsonb_array_length(public.ai_sheet_changes(:eldoria)), 1, 'ni lo ve entre los cambios');

-- ── El tope ──
select pg_temp.act_as('ana', true);
select is((select count(*)::int from generate_series(1, 25) n
           where public.ai_propose_journal('x', 'texto ' || n, null, 'Capítulo ' || n) ->> 'error' = 'too_many'), 5, 'hasta 20 esperando');
select pg_temp.act_as('ana');
select public.reject_proposal((public.my_proposals(:eldoria) #>> '{0,id}')::uuid);
select is(public.my_pending_proposals(:eldoria), 19, 'al rechazar una se libera un lugar, y no cambia nada');

select * from finish();
rollback;

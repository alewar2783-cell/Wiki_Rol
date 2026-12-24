-- Tests pgTAP: la carpeta de una página no se lee por la API (F-22). Usa el mundo de ejemplo (seed): «Profecía revelada» la
-- ven todos y está dentro de «Secretos», una carpeta oculta.
begin;
select plan(17);

\set eldoria '''e1d00000-0000-4000-8000-000000000001'''
\set secretos '''e1d00000-0000-4000-8000-000000000111'''
\set profecia '''e1d00000-0000-4000-8000-000000000113'''

create temp table who as
  select split_part(email, '@', 1) as name, id from auth.users where email in ('gm@wiki.local', 'ana@wiki.local');
insert into who values ('nadie', '99999999-9999-4999-8999-999999999999');
grant select on who to authenticated;
create function pg_temp.act_as(p_name text, p_client text default null) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', (jsonb_build_object('sub', (select id from who where name = p_name), 'role', 'authenticated')
           || case when p_client is null then '{}' else jsonb_build_object('client_id', p_client) end)::text, true);
$$;
insert into public.agent_connections (world_id, user_id, client_id, name, scopes, expires_at)
  select :eldoria, id, 'ia', 'Claude', '{read}', now() + interval '1 day' from who where name in ('gm', 'ana');
create temp table last_root as
  select max(position collate "C") as value from public.pages where world_id = :eldoria and parent_id is null;
grant select on last_root to authenticated;

-- ── Ana ──
select pg_temp.act_as('ana');
select is((select title from public.pages where id = :profecia), 'Profecía revelada', 'Ana ve la página');
select throws_ok(format('select parent_id from public.pages where id = %L', :profecia), '42501', null, 'pero no en qué carpeta está');
select throws_ok(format('select id from public.pages where parent_id = %L', :secretos), '42501', null,
  'ni puede probar con el id de una carpeta');
select is((select visible_parent_id from public.get_world_tree(:eldoria) where id = :profecia), null,
  'en el árbol le sale en el primer nivel');
select is(public.gm_page_parent(:profecia), null, 'la función del GM no le dice nada');
select is(public.gm_page_parent('00000000-0000-4000-8000-00000000dead'), null, 'igual que con una que no existe');
select is((select count(*)::int from public.gm_child_pages(:secretos)), 0, 'ni qué hay en la carpeta oculta');
select is(public.last_page_position(:eldoria, :secretos), public.last_page_position(:eldoria, '00000000-0000-4000-8000-00000000dead'),
  'la última posición es la misma con una carpeta oculta que con una que no existe');
select isnt(public.last_page_position(:eldoria), null, 'y le sirve para poner su diario al final');

-- ── La IA de Ana ──
select pg_temp.act_as('ana', 'ia');
select ok(public.ai_list_pages() -> 'items' @> jsonb_build_array(jsonb_build_object('id', :profecia)), 'su IA la lista en el primer nivel');
select throws_ok('select parent_id from public.ai_pages()', '42703', null, 'y tampoco recibe la carpeta');

-- ── Quien no es del mundo ──
select pg_temp.act_as('nadie');
select is(public.last_page_position(:eldoria), null, 'a quien no es del mundo no le dice nada');

-- ── El GM ──
select pg_temp.act_as('gm');
select is(public.gm_page_parent(:profecia), :secretos::uuid, 'el GM sí sabe dónde está');
select is((select count(*)::int from public.gm_child_pages(:secretos)), 2, 'y qué hay adentro');
select is(public.last_page_position(:eldoria, :secretos), 'a1', 'la última de esa carpeta');
select is(public.last_page_position(:eldoria), (select value from last_root), 'y la última del primer nivel');
select lives_ok(format($$ update public.pages set parent_id = null, position = 'a9' where id = %L $$, :profecia), 'y la sigue pudiendo mover');

select * from finish();
rollback;

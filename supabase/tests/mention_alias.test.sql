-- Tests pgTAP de los alias de los enlaces: [[Mímicos|Mímico]] (20261231125000).
--
-- «Mímicos» la ven todos; «El traidor» solo el GM. Ana juega con Lyra.
begin;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.para(variadic p_mentions jsonb[]) returns jsonb language sql as $$
  select jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content', to_jsonb(p_mentions)))));
$$;
create function pg_temp.mention(p_attrs jsonb) returns jsonb language sql as $$
  select jsonb_build_object('type', 'mention', 'attrs', p_attrs);
$$;
-- Los alias tal como le llegan a quien lee la página
create function pg_temp.aliases(p_block uuid) returns text language sql as $$
  select string_agg(coalesce(m ->> 'alias', '-'), ',' order by i)
  from public.get_page_blocks('9a000000-0000-0000-0000-000000000001') b,
       jsonb_path_query(b.content, 'strict $.** ? (@.type == "mention").attrs') with ordinality as x(m, i)
  where b.id = p_block;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.pages (id, world_id, title, visibility) values
  ('9a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Notas', 'all'),
  ('9a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Mímicos', 'all'),
  ('9a000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'Lord Varis', 'gm');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.blocks (id, world_id, page_id, type, content, position, visibility) values
  ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'paragraph',
   pg_temp.para(pg_temp.mention('{"page_id": "9a000000-0000-0000-0000-000000000002", "alias": "  un   mímico "}'),
                pg_temp.mention('{"page_id": "9a000000-0000-0000-0000-000000000002"}'),
                pg_temp.mention('{"page_id": "9a000000-0000-0000-0000-000000000002", "alias": "otro"}')), 'a0', 'all'),
  ('b1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'paragraph',
   pg_temp.para(pg_temp.mention('{"page_id": "9a000000-0000-0000-0000-000000000003", "alias": "el traidor"}')), 'a1', 'all');

select is(pg_temp.aliases('b1000000-0000-0000-0000-000000000001'), 'un mímico,-,otro',
  'cada enlace guarda su propio alias, sin espacios de más');
select is(pg_temp.aliases('b1000000-0000-0000-0000-000000000002'), 'el traidor', 'el GM lee el alias de lo oculto');

select pg_temp.as_admin();
select ok((select bool_and(content::text not like '%alias%' and content::text not like '%traidor%') from public.blocks),
  'el alias no queda en el contenido del bloque');
select is((select count(*)::int from public.links where target_page_id = '9a000000-0000-0000-0000-000000000002'), 1,
  'y el enlace sigue contando para el grafo');

-- Un jugador
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.aliases('b1000000-0000-0000-0000-000000000001'), 'un mímico,-,otro', 'Ana lee los alias de lo que ve');
select is((select jsonb_path_query_first(content, 'strict $.** ? (@.type == "mention").attrs') - 'ref'
           from public.get_page_blocks('9a000000-0000-0000-0000-000000000001')
           where id = 'b1000000-0000-0000-0000-000000000002'), '{"hidden": true}'::jsonb,
  'de lo oculto solo recibe «???», sin el alias (S-02)');
select ok((select content::text not like '%traidor%' from public.blocks where id = 'b1000000-0000-0000-0000-000000000002'),
  'ni leyendo el bloque directo');
select throws_ok('select * from public.mention_aliases', '42501', null, 'la tabla de alias no se puede leer');

-- Cambiar, conservar y quitar
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.blocks set content = pg_temp.para(
    pg_temp.mention('{"page_id": "9a000000-0000-0000-0000-000000000002"}'),
    pg_temp.mention('{"page_id": "9a000000-0000-0000-0000-000000000002", "alias": "cofre"}'),
    pg_temp.mention('{"page_id": "9a000000-0000-0000-0000-000000000002", "alias": null}'))
  where id = 'b1000000-0000-0000-0000-000000000001';
select is(pg_temp.aliases('b1000000-0000-0000-0000-000000000001'), 'un mímico,cofre,-',
  'sin la clave se conserva; con texto cambia; vacío se quita');
update public.blocks set content = '{"rich": {"type": "doc", "content": [{"type": "paragraph"}]}}'
  where id = 'b1000000-0000-0000-0000-000000000001';
select pg_temp.as_admin();
select is((select count(*)::int from public.mention_aliases where block_id = 'b1000000-0000-0000-0000-000000000001'), 0,
  'sin enlaces no quedan alias');
delete from public.blocks where id = 'b1000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.mention_aliases where block_id = 'b1000000-0000-0000-0000-000000000002'), 0,
  'y se van con el bloque');
select ok(not has_function_privilege('authenticated', 'public.save_mention_aliases(uuid, jsonb)', 'execute'),
  'nadie escribe alias por fuera de los bloques');

select * from finish();
rollback;

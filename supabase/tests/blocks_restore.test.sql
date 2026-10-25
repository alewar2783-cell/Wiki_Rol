-- Tests pgTAP de F2.3: operación "restore" (deshacer) de apply_block_ops.
begin;
select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.op(p_page uuid, p_ops text) returns void language sql as $$
  select public.apply_block_ops(p_page, p_ops::jsonb);
$$;
create function pg_temp.seen(p_page uuid) returns text language sql as $$
  select coalesce(string_agg(content ->> 'k', ',' order by block_position), '')
  from public.get_page_blocks(p_page);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id)
  values ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, visibility) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Una', 'all'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Otra', 'all');
select pg_temp.op('b0000000-0000-0000-0000-000000000001', '[
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a1","type":"paragraph","content":{"k":"uno"},"position":"a0"},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a2","type":"paragraph","content":{"k":"dos"},"position":"a1"},
  {"op":"delete","id":"00000000-0000-0000-0000-0000000000a2"}
]');

select lives_ok($$ select pg_temp.op('b0000000-0000-0000-0000-000000000001', '[
  {"op":"restore","id":"00000000-0000-0000-0000-0000000000a2","type":"heading_1","content":{"k":"dos"},"position":"a0V"}
]') $$, 'deshacer un borrado vuelve a poner el bloque');
select is(pg_temp.seen('b0000000-0000-0000-0000-000000000001'), 'uno,dos', 'con su mismo id y donde estaba');
select is(
  (select type from public.get_page_blocks('b0000000-0000-0000-0000-000000000001') where content ->> 'k' = 'dos'),
  'heading_1', 'y como estaba en la foto (tipo y contenido)');

select lives_ok($$ select pg_temp.op('b0000000-0000-0000-0000-000000000001', '[
  {"op":"restore","id":"00000000-0000-0000-0000-0000000000a3","type":"paragraph","content":{"k":"tres"},"position":"a2"}
]') $$, 'si el bloque nunca llegó a guardarse, restore lo crea');

select throws_ok($$ select pg_temp.op('b0000000-0000-0000-0000-000000000002', '[
  {"op":"restore","id":"00000000-0000-0000-0000-0000000000a1","type":"paragraph","content":{"k":"robado"},"position":"a0"}
]') $$, 'P0002', null, 'no se puede "restaurar" en otra página un bloque que es de esta');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select pg_temp.op('b0000000-0000-0000-0000-000000000001', '[
  {"op":"restore","id":"00000000-0000-0000-0000-0000000000b1","type":"paragraph","content":{},"position":"a9"}
]') $$, '42501', null, 'un jugador no puede usar restore');

select * from finish();
rollback;

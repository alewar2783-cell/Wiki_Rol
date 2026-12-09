-- Tests pgTAP de F10b (tarea 1): conexiones manuales en la base.
--
-- Mundo A (Eldoria): GM, Ana (jugadora, Lyra), partida Los Lobos. Páginas Aldric, Brisa, Cima, carpeta Bestiario,
--   item Espada, habilidad Hechizo, Diario (de Lyra), Papelera.
-- Mundo B: otro GM y una página ajena. Mundo C: para probar el tope de 1 000 conexiones.
begin;
select plan(36);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('44444444-4444-4444-4444-444444444444', 'gm2@test.local', '{"full_name": "GM2"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.pid(p_title text) returns uuid language sql security definer as $$
  select id from public.pages where title = p_title and world_id in
    ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000');
$$;
-- id de la conexión manual por su etiqueta (se lee como administrador)
create function pg_temp.lid(p_label text) returns bigint language sql security definer as $$
  select id from public.links where kind = 'manual' and label = p_label;
$$;
-- una conexión manual de A entre dos páginas (atajo)
create function pg_temp.mk(p_src text, p_dst text, p_label text default '') returns bigint language sql as $$
  select public.create_manual_link('a0000000-0000-0000-0000-000000000000', pg_temp.pid(p_src), pg_temp.pid(p_dst),
                                   p_label, 'gold', false);
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111'),
  ('b0000000-0000-0000-0000-000000000000', 'Otro', 'otro-test', '44444444-4444-4444-4444-444444444444'),
  ('c0000000-0000-0000-0000-000000000000', 'Tope', 'tope-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', null);
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');

insert into public.pages (world_id, title, kind, visibility, visible_to, deleted_at, journal_participation_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Aldric', 'page', 'all', '{}', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Brisa', 'page', 'all', '{}', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Cima', 'page', 'all', '{}', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Bestiario', 'folder', 'all', '{}', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Espada', 'item', 'all', '{}', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Hechizo', 'ability', 'all', '{}', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Diario', 'page', 'custom', '{e1000000-0000-0000-0000-000000000000}', null, 'f1000000-0000-0000-0000-000000000000'),
  ('a0000000-0000-0000-0000-000000000000', 'Papelera', 'page', 'all', '{}', now(), null),
  ('a0000000-0000-0000-0000-000000000000', 'Efimera', 'page', 'all', '{}', null, null),
  ('b0000000-0000-0000-0000-000000000000', 'Ajena', 'page', 'all', '{}', null, null),
  ('c0000000-0000-0000-0000-000000000000', 'Tope1', 'page', 'all', '{}', null, null),
  ('c0000000-0000-0000-0000-000000000000', 'Tope2', 'page', 'all', '{}', null, null);

-- ── GM: crear ────────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select ok(public.create_manual_link('a0000000-0000-0000-0000-000000000000', pg_temp.pid('Aldric'), pg_temp.pid('Brisa'),
          'aliado', 'red', true) is not null, 'el GM crea una conexión manual y recibe su id');
select pg_temp.as_admin();
select is((select visibility::text || '/' || eff_visibility::text || '/' || color || '/' || directed::text || '/' || (created_by is not null)::text
           from public.links where id = pg_temp.lid('aliado')),
          'gm/gm/red/true/true', 'nace oculta para jugadores (gm), con su color, dirección y autor');

-- ── Permisos ─────────────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select pg_temp.mk('Aldric', 'Cima', 'x') $$, '42501', null, 'un jugador no puede crear');
select throws_ok(format($$ select public.update_manual_link(%s, 'z', 'red', false, 'gm', '{}') $$, (select pg_temp.lid('aliado'))),
                 '42501', null, 'un jugador no puede editar');
select throws_ok(format($$ select public.delete_manual_link(%s) $$, (select pg_temp.lid('aliado'))),
                 '42501', null, 'un jugador no puede borrar');
select pg_temp.as_anon();
select throws_ok($$ select pg_temp.mk('Aldric', 'Cima', 'x') $$, '42501', null, 'anon no puede crear');
select throws_ok(format($$ select public.update_manual_link(%s, 'z', 'red', false, 'gm', '{}') $$, (select pg_temp.lid('aliado'))),
                 '42501', null, 'anon no puede editar');
select throws_ok(format($$ select public.delete_manual_link(%s) $$, (select pg_temp.lid('aliado'))),
                 '42501', null, 'anon no puede borrar');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$ select pg_temp.mk('Aldric', 'Cima', 'x') $$, '42501', null, 'un GM de otro mundo no puede crear aquí');
select throws_ok(format($$ select public.update_manual_link(%s, 'z', 'red', false, 'gm', '{}') $$, (select pg_temp.lid('aliado'))),
                 '42501', null, 'un GM de otro mundo no puede editar');
select throws_ok(format($$ select public.delete_manual_link(%s) $$, (select pg_temp.lid('aliado'))),
                 '42501', null, 'un GM de otro mundo no puede borrar');

-- ── Validaciones (22023) ─────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select pg_temp.mk('Aldric', 'Aldric') $$, '22023', null, 'origen = destino');
select throws_ok($$ select pg_temp.mk('Aldric', 'Ajena') $$, '22023', null, 'página de otro mundo');
select throws_ok($$ select pg_temp.mk('Aldric', 'Espada') $$, '22023', null, 'un item no es nodo');
select throws_ok($$ select pg_temp.mk('Hechizo', 'Aldric') $$, '22023', null, 'una habilidad no es nodo');
select throws_ok($$ select pg_temp.mk('Aldric', 'Diario') $$, '22023', null, 'un diario no es nodo');
select throws_ok($$ select pg_temp.mk('Aldric', 'Papelera') $$, '22023', null, 'una página en la papelera no vale');
select throws_ok($$ select public.create_manual_link('a0000000-0000-0000-0000-000000000000', pg_temp.pid('Aldric'),
    pg_temp.pid('Cima'), '', 'rosa', false) $$, '22023', null, 'color fuera de la lista');
select throws_ok($$ select public.create_manual_link('a0000000-0000-0000-0000-000000000000', pg_temp.pid('Aldric'),
    pg_temp.pid('Cima'), repeat('x', 61), 'red', false) $$, '22023', null, 'etiqueta de más de 60 caracteres');
select throws_ok($$ select public.create_manual_link('a0000000-0000-0000-0000-000000000000', pg_temp.pid('Aldric'),
    pg_temp.pid('Cima'), '', 'red', false, 'private') $$, '22023', null, 'visibilidad private no vale');
select lives_ok($$ select public.create_manual_link('a0000000-0000-0000-0000-000000000000', pg_temp.pid('Aldric'),
    pg_temp.pid('Bestiario'), '', 'red', false) $$, 'una carpeta sí es un extremo válido (y la etiqueta puede ir vacía)');

-- ── Duplicados, edición y borrado ───────────────────────────────────────
select lives_ok($$ select pg_temp.mk('Aldric', 'Brisa', 'rival') $$, 'dos conexiones entre el mismo par con etiquetas distintas');
select pg_temp.as_admin();
select is((select count(*)::int from public.links where kind = 'manual' and source_page_id = pg_temp.pid('Aldric')
           and target_page_id = pg_temp.pid('Brisa')), 2, 'quedan las dos');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.update_manual_link(pg_temp.lid('rival'), 'rival', 'blue', true, 'all', '{}', true);
select pg_temp.as_admin();
select is((select (source_page_id = pg_temp.pid('Brisa') and target_page_id = pg_temp.pid('Aldric'))::text
                  || '/' || color || '/' || directed::text || '/' || eff_visibility::text
           from public.links where id = pg_temp.lid('rival')),
          'true/blue/true/all', 'update con p_swap invierte origen y destino, y cambia color, dirección y visibilidad');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.update_manual_link(pg_temp.lid('rival'), 'rival', 'blue', true, 'all', '{}', false);
select pg_temp.as_admin();
select is((select source_page_id = pg_temp.pid('Brisa') from public.links where id = pg_temp.lid('rival')),
          true, 'sin p_swap no se invierte');

-- Editar sin invertir no revalida los extremos: con una página en la papelera sigue andando
select pg_temp.as_admin();
update public.pages set deleted_at = now() where title = 'Cima';
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select pg_temp.mk('Aldric', 'Bestiario', 'previa');
select pg_temp.as_admin();
update public.pages set deleted_at = now() where title = 'Bestiario';
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok(format($$ select public.update_manual_link(%s, 'nueva', 'green', false, 'gm', '{}') $$, (select pg_temp.lid('previa'))),
                'editar la etiqueta con un extremo en la papelera no falla');
select pg_temp.as_admin();
update public.pages set deleted_at = null where title in ('Cima', 'Bestiario');

-- ── Visibilidad efectiva y re-expansión ────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.update_manual_link(pg_temp.lid('aliado'), 'aliado', 'red', true, 'custom',
                                 array['d1000000-0000-0000-0000-000000000000']::uuid[]);
select pg_temp.as_admin();
select is((select eff_visibility::text || '/' || eff_visible_to::text from public.links where id = pg_temp.lid('aliado')),
          'custom/{f1000000-0000-0000-0000-000000000000}', 'custom a una partida se expande a sus participaciones');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
select is((select 'f2000000-0000-0000-0000-000000000000'::uuid = any (eff_visible_to) from public.links where id = pg_temp.lid('aliado')),
          true, 'una participación nueva en esa partida entra a eff_visible_to sin tocar la conexión');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.update_manual_link(pg_temp.lid('aliado'), 'aliado', 'red', true, 'custom',
    array['d9000000-0000-0000-0000-000000000000']::uuid[]) $$, '22023', null, 'audiencia que no es del mundo');

-- ── Tope de 1 000 por mundo ────────────────────────────────────────────
select pg_temp.as_admin();
insert into public.links (world_id, kind, source_page_id, target_page_id, label, color, directed, visibility)
select 'c0000000-0000-0000-0000-000000000000', 'manual', pg_temp.pid('Tope1'), pg_temp.pid('Tope2'), 'l' || n, 'gold', false, 'gm'
from generate_series(1, 1000) n;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.create_manual_link('c0000000-0000-0000-0000-000000000000', pg_temp.pid('Tope1'),
    pg_temp.pid('Tope2'), 'de más', 'gold', false) $$, '22023', null, 'la conexión 1 001 del mundo falla');

-- ── Borrar ─────────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok(format($$ select public.delete_manual_link(%s) $$, (select pg_temp.lid('rival'))), 'el GM borra una conexión');
select pg_temp.as_admin();
select is((select count(*)::int from public.links where label = 'rival'), 0, 'la fila ya no existe');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select pg_temp.mk('Aldric', 'Efimera', 'pasajera');
select pg_temp.as_admin();
delete from public.pages where title = 'Efimera';
select is((select count(*)::int from public.links where label = 'pasajera'), 0, 'borrar la página borra la fila');

-- ── Acceso directo y backlinks ─────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select count(*) from public.links $$, '42501', null, 'links no se lee directo ni siquiera siendo GM');
select throws_ok($$ insert into public.links (world_id, kind, source_page_id, target_page_id, label, color, directed)
    values ('a0000000-0000-0000-0000-000000000000', 'manual', pg_temp.pid('Aldric'), pg_temp.pid('Cima'), '', 'red', false) $$,
    '42501', null, 'links no se escribe directo');
select is((select count(*)::int from public.get_page_backlinks(pg_temp.pid('Brisa'))), 0,
          'get_page_backlinks no devuelve filas manuales');

select * from finish();
rollback;

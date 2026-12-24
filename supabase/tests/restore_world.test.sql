-- Tests pgTAP de T9a: restaurar un mundo desde su ZIP. Hace en SQL lo que hará el navegador: exporta el mundo de ejemplo
-- (seed), cambia los identificadores, lo carga por tandas y lo compara.
begin;
select plan(58);

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('aaaaaaaa-0000-4000-8000-000000000001'); $$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('aaaaaaaa-0000-4000-8000-000000000002'); $$;
create function pg_temp.as_root() returns void language sql as $$ select set_config('role', 'postgres', true); $$;

-- El número nuevo de cada identificador: los 12 dígitos del mundo nuevo + una mezcla del viejo + su final
create function pg_temp.remap(p_text text, p_old uuid, p_new uuid) returns text language plpgsql as $$
declare v text; v_out text := p_text;
begin
  for v in select distinct lower(m[1]) from regexp_matches(
             p_text, '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', 'gi') m loop
    v_out := replace(v_out, v, case when v = p_old::text then p_new::text
      else left(p_new::text, 13) || '-4' || substr(md5(v), 1, 3) || '-8' || substr(md5(v), 4, 3) || '-' || right(v, 12) end);
  end loop;
  return v_out;
end; $$;

-- Todas las filas de una tabla, de a 1000 como la app, sin lo que está en la papelera
create function pg_temp.export_all(p_world uuid, p_tbl text) returns jsonb language plpgsql as $$
declare v_part jsonb; v_all jsonb := '[]'; v_offset int := 0;
begin
  loop
    v_part := public.export_world_rows(p_world, p_tbl, case p_tbl
      when 'worlds' then array['id'] when 'world_members' then array['user_id'] when 'sheet_tab_pages' then array['page_id']
      when 'mention_aliases' then array['block_id', 'target', 'occurrence'] when 'sheet_prefs' then array['sheet_id']
      else array['world_id', (select a.attname from pg_attribute a where a.attrelid = ('public.' || p_tbl)::regclass
                              and a.attnum > 0 order by a.attname <> 'id', a.attname like 'world_id', a.attnum limit 1)] end, v_offset, 1000);
    v_all := v_all || coalesce((select jsonb_agg(e) from jsonb_array_elements(v_part) e where e ->> 'deleted_at' is null), '[]');
    v_offset := v_offset + 1000;
    exit when jsonb_array_length(v_part) < 1000;
  end loop;
  return v_all;
end; $$;
-- Cargar una tabla entera, por tandas
create function pg_temp.load_all(p_world uuid, p_tbl text, p_data jsonb) returns int language plpgsql as $$
declare v_done int := 0;
begin
  while v_done < jsonb_array_length(p_data) loop
    v_done := public.restore_world_rows(p_world, p_tbl, v_done, (select jsonb_agg(e order by i)
      from jsonb_array_elements(p_data) with ordinality x(e, i) where i > v_done and i <= v_done + 1000));
  end loop;
  return v_done;
end; $$;

-- ── Más datos en el mundo de ejemplo: lo que el seed no trae ─────────────────────────────────────────────────────────
insert into public.pages (id, world_id, title, visibility, kind, owner_user_id, journal_participation_id, playthrough_id)
select 'c1000000-0000-4000-8000-00000000d1a1', world_id, 'Diario de prueba', 'all', 'folder',
       'aaaaaaaa-0000-4000-8000-000000000002', id, playthrough_id
from public.participations where world_id = 'e1d00000-0000-4000-8000-000000000001' and journal_page_id is null
order by id limit 1;
update public.participations pa set journal_page_id = p.id from public.pages p
where p.id = 'c1000000-0000-4000-8000-00000000d1a1' and pa.id = p.journal_participation_id;
insert into public.pages (id, world_id, title, visibility, kind, owner_user_id, journal_participation_id, playthrough_id, parent_id)
select 'c1000000-0000-4000-8000-00000000d1a2', world_id, 'Entrada privada', 'private', 'page', owner_user_id,
       journal_participation_id, playthrough_id, id
from public.pages where id = 'c1000000-0000-4000-8000-00000000d1a1';
insert into public.blocks (id, world_id, page_id, type, content, visibility) values
  ('c1000000-0000-4000-8000-00000000d1b1', 'e1d00000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000d1a2',
   'paragraph', '{"text": "Querido diario"}', 'private');
-- Un enlace con alias, y una página en la papelera con su bloque
insert into public.pages (id, world_id, title, visibility) values
  ('c1000000-0000-4000-8000-0000000000a1', 'e1d00000-0000-4000-8000-000000000001', 'Con alias', 'all'),
  ('c1000000-0000-4000-8000-0000000000a2', 'e1d00000-0000-4000-8000-000000000001', 'A la papelera', 'all');
insert into public.blocks (id, world_id, page_id, type, content) values
  ('c1000000-0000-4000-8000-0000000000b1', 'e1d00000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-0000000000a1', 'paragraph',
   '{"doc": [{"type": "mention", "attrs": {"page_id": "c1000000-0000-4000-8000-0000000000a2", "alias": "el apodo"}}]}'),
  ('c1000000-0000-4000-8000-0000000000b2', 'e1d00000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-0000000000a2', 'paragraph',
   '{"text": "se va con su página"}');
update public.pages set deleted_at = now() where id = 'c1000000-0000-4000-8000-0000000000a2';
insert into public.sheet_prefs (sheet_id, reminders)
select id, '["Comprar flechas"]' from public.character_sheets
where world_id = 'e1d00000-0000-4000-8000-000000000001' order by id limit 1
on conflict (sheet_id) do update set reminders = excluded.reminders;

-- Un atlas chico: un lugar descubierto y enlazado, otro oculto, una isla, un camino y un mapa adentro de otro
insert into public.maps (id, world_id, name, base_asset_id, width, height, visibility)
select ('c1000000-0000-4000-8000-00000000e10' || n)::uuid, world_id, 'Atlas ' || n, base_asset_id, width, height, 'all'
from (select * from public.maps where world_id = 'e1d00000-0000-4000-8000-000000000001' order by id limit 1) m, generate_series(1, 2) n;
insert into public.atlas_marks (id, world_id, key, kind, name, page_id, visibility, visible_to)
select ('c1000000-0000-4000-8000-00000000e20' || n)::uuid, 'e1d00000-0000-4000-8000-000000000001', 'k' || n,
       case n when 3 then 'island' else 'place' end, 'Marca ' || n,
       case n when 1 then 'c1000000-0000-4000-8000-0000000000a1'::uuid end,
       (case n when 1 then 'custom' else 'gm' end)::public.visibility_level,
       case n when 1 then array(select id from public.playthroughs where world_id = 'e1d00000-0000-4000-8000-000000000001' order by id limit 1)
              else '{}' end
from generate_series(1, 3) n;
insert into public.atlas_maps (map_id, world_id, key, parent_id, mark_id, center_x, center_y, scale, ground_hash, drawing) values
  ('c1000000-0000-4000-8000-00000000e101', 'e1d00000-0000-4000-8000-000000000001', 'mundo', null, null, null, null, null, 'h1', '{}'),
  ('c1000000-0000-4000-8000-00000000e102', 'e1d00000-0000-4000-8000-000000000001', 'ciudad',
   'c1000000-0000-4000-8000-00000000e101', 'c1000000-0000-4000-8000-00000000e201', 10, 20.5, 4, 'h2', '{"relieve": []}');
insert into public.atlas_spots (map_id, mark_id, world_id, data, asset_id)
select 'c1000000-0000-4000-8000-00000000e101', k.id, k.world_id, '{"x": 1}',
       case when k.kind = 'island' then (select base_asset_id from public.maps where id = 'c1000000-0000-4000-8000-00000000e101') end
from public.atlas_marks k where k.world_id = 'e1d00000-0000-4000-8000-000000000001';
insert into public.atlas_roads (world_id, map_id, from_mark, to_mark) values
  ('e1d00000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-00000000e101',
   'c1000000-0000-4000-8000-00000000e201', 'c1000000-0000-4000-8000-00000000e202');

-- ── Exportar como lo hace la app (sin lo que está en la papelera) ────────────────────────────────────────────────────
create temp table zip (tbl text primary key, data jsonb);
grant all on zip to authenticated;
grant execute on function public.restore_world_tables() to authenticated; -- solo en esta transacción
select pg_temp.as_gm();
insert into zip
select t, pg_temp.export_all('e1d00000-0000-4000-8000-000000000001', t)
from (select public.restore_world_tables() union all select 'worlds' union all select 'world_members') x(t);
select is((select data -> 0 ->> 'alias' from zip where tbl = 'mention_aliases'), 'el apodo', 'el ZIP trae los alias de los enlaces');
select is((select count(*)::int from zip, jsonb_array_elements(data) e where tbl = 'sheet_prefs' and e -> 'reminders' ? 'Comprar flechas'), 1,
          'el ZIP trae los recordatorios de la ficha');
select is(public.export_world_count('e1d00000-0000-4000-8000-000000000001', 'mention_aliases'), 1::bigint, 'y los cuenta');
select is((select string_agg(tbl || ' ' || jsonb_array_length(data), ', ' order by tbl) from zip where tbl like 'atlas%'),
          'atlas_maps 2, atlas_marks 3, atlas_roads 1, atlas_spots 3', 'el ZIP trae el atlas entero');

-- ── Quién puede empezar ──────────────────────────────────────────────────────────────────────────────────────────────
create temp table mine (world_id uuid, slug text);
grant all on mine to authenticated;
select pg_temp.as_ana();
select throws_ok($$ select public.start_world_restore('X', 'x', 'huella', '{}') $$, '42501', null,
                 'quien no puede crear mundos no puede restaurar');
select is(public.restore_world_schema(), null, 'ni ver qué tablas acepta');
select is(public.restore_space_used(), null, 'ni cuánto ocupan los archivos de todos');
select throws_ok($$ select public.export_world_rows('e1d00000-0000-4000-8000-000000000001', 'sheet_prefs', array['sheet_id'], 0, 10) $$,
                 '42501', null, 'un jugador no exporta las tablas nuevas');

select pg_temp.as_gm();
select throws_ok($$ select public.export_world_count('e1d00000-0000-4000-8000-000000000001', 'world_restores') $$, '22023', null,
                 'las restauraciones no se exportan');
select throws_ok($$ select public.start_world_restore('X', 'x', 'huella', '{"audit_log": 3}') $$, '22023', null,
                 'una tabla fuera de la lista se rechaza al empezar');
select throws_ok($$ select public.start_world_restore('X', 'x', 'huella', '{"blocks": 500001}') $$, '54000', null,
                 'más de 500 000 filas se rechaza');
insert into mine select (r ->> 'world_id')::uuid, r ->> 'slug' from public.start_world_restore('Eldoria (restaurado)', 'eldoria', 'huella',
  (select jsonb_object_agg(tbl, jsonb_array_length(data)) from zip)) r;
select ok(public.restore_space_used() >= 0, 'quien puede crear mundos ve cuánto espacio está ocupado');
select is((select slug from mine), 'eldoria-2', 'una dirección ocupada toma otra');
select throws_ok($$ select public.start_world_restore('X', 'x', 'huella', '{}') $$, '55000', null, 'una sola restauración a la vez');
update zip z set data = pg_temp.remap(data::text, 'e1d00000-0000-4000-8000-000000000001', m.world_id)::jsonb from mine m;

-- ── A medio hacer no lo ve nadie ─────────────────────────────────────────────────────────────────────────────────────
select is((select count(*)::int from public.worlds w join mine m on m.world_id = w.id), 0, 'el mundo a medias no lo ve ni quien lo restaura');
select is((select count(*)::int from public.list_trashed_worlds() t join mine m on m.world_id = t.id), 0, 'ni aparece en la papelera');
select throws_ok($$ select public.restore_world((select world_id from mine)) $$, '42501', null, 'ni se puede sacar de ahí');
select throws_ok($$ select public.purge_world((select world_id from mine)) $$, '42501', null, 'ni borrar por la papelera');
select is(public.my_world_restore() ->> 'source', 'huella', 'quien lo empezó ve que quedó sin terminar');
select ok(public.is_my_restore_folder((select world_id from mine) || '/a.webp'), 'puede subir archivos a su carpeta');
select ok(not public.is_my_restore_folder('e1d00000-0000-4000-8000-000000000001/a.webp'), 'y no a la de otro mundo por esta vía');

-- ── Tandas que no entran ─────────────────────────────────────────────────────────────────────────────────────────────
create function pg_temp.page(p_extra jsonb) returns jsonb language sql as $$
  select jsonb_build_array((select data -> 0 from zip where tbl = 'pages') || p_extra);
$$;
select throws_ok($$ select public.restore_world_rows('e1d00000-0000-4000-8000-000000000001', 'pages', 0, pg_temp.page('{}')) $$,
                 '42501', null, 'no se puede cargar en un mundo que existe');
select throws_ok($$ select public.restore_world_rows((select world_id from mine), 'audit_log', 0, '[{}]') $$, '22023', null,
                 'ni en una tabla fuera de la lista');
select throws_ok($$ select public.restore_world_rows((select world_id from mine), 'pages', 0, pg_temp.page('{"world_id": "e1d00000-0000-4000-8000-000000000001"}')) $$,
                 '22023', 'Hay filas de otro mundo', 'una fila de otro mundo se rechaza');
select throws_ok($$ select public.restore_world_rows((select world_id from mine), 'pages', 0, pg_temp.page('{"inventada": 1}')) $$,
                 '22023', 'Columna desconocida', 'una columna inventada se rechaza');
select throws_ok($$ select public.restore_world_rows((select world_id from mine), 'pages', 0, pg_temp.page('{"id": "c1000000-0000-4000-8000-0000000000a1"}')) $$,
                 '22023', 'Hay identificadores de otro mundo', 'un identificador de otro mundo se rechaza, exista o no');
select throws_ok($$ select public.restore_world_rows((select world_id from mine), 'pages', 0, pg_temp.page('{"parent_id": "{C100000000004000800000000000000A1}"}')) $$,
                 '22P02', null, 'un identificador mal escrito no pasa');
select throws_ok($$ select public.restore_world_rows((select world_id from mine), 'pages', 0, pg_temp.page('{"parent_id": "c1000000000040008000000000000a11"}')) $$,
                 '22023', 'Hay identificadores de otro mundo', 'ni escrito sin guiones');
select throws_ok($$ select public.restore_world_rows((select world_id from mine), 'pages', 0, pg_temp.page('{"title": "ver C1000000-0000-4000-8000-0000000000A1"}')) $$,
                 '22023', 'Hay identificadores de otro mundo', 'ni adentro de un texto, en mayúsculas');
select throws_ok($$ select public.advance_world_restore((select world_id from mine)) $$, '55000', null,
                 'no se comprueba si faltan filas');
select pg_temp.as_ana();
select throws_ok($$ select public.restore_world_rows((select world_id from mine), 'pages', 0, '[]') $$, '42501', null,
                 'otra persona no carga en mi restauración');
select throws_ok($$ select public.advance_world_restore((select world_id from mine)) $$, '42501', null, 'ni la termina');
select throws_ok($$ select public.discard_world_restore((select world_id from mine)) $$, '42501', null, 'ni la descarta');
select is(public.my_world_restore(), null, 'ni se entera de que existe');

-- ── Cargar todo, con un ZIP que miente sobre quién ve una página ─────────────────────────────────────────────────────
select pg_temp.as_gm();
update zip set data = (select jsonb_agg(case when e ->> 'visibility' = 'gm'
    then e || '{"eff_visibility": "all"}' else e end) from jsonb_array_elements(data) e) where tbl in ('pages', 'blocks');
select is((select count(*)::int from zip, mine m where jsonb_array_length(data)
             <> pg_temp.load_all(m.world_id, tbl, data)), 0, 'entran todas las filas de todas las tablas');
select is((select public.restore_world_rows(m.world_id, 'pages', 0, pg_temp.page('{}')) from zip, mine m where tbl = 'pages'),
          (select jsonb_array_length(data) from zip where tbl = 'pages'), 'repetir una tanda no duplica');
select is((select count(*)::int from public.pages p join mine m on m.world_id = p.world_id), 0, 'cargado y sin comprobar, sigue sin verse');
create temp table steps (n int, r jsonb);
grant all on steps to authenticated;
insert into steps select 1, public.advance_world_restore(world_id) from mine;
insert into steps select 2, public.advance_world_restore(world_id) from mine;
insert into steps select 3, public.advance_world_restore(world_id) from mine;
insert into steps select 4, public.advance_world_restore(world_id) from mine;
insert into steps select 5, public.advance_world_restore(world_id) from mine;
select is((select r ->> 'done' from steps where n = 5), 'true', 'la comprobación termina');
select is((select (r -> 'report' ->> 'hidden')::int from steps where n = 5), 0, 'ninguna fila tuvo que esconderse');
select is((select r -> 'report' -> 'removed' from steps where n = 5), '{"links": 1, "blocks": 1}', 'el bloque de una página de la papelera no vuelve, y se informa');
select is((select count(*)::int from public.worlds w join mine m on m.world_id = w.id), 1, 'ahora el mundo se ve');
select is(public.my_world_restore(), null, 'y ya no queda nada a medias');

-- ── Volver a exportar y comparar ─────────────────────────────────────────────────────────────────────────────────────
create function pg_temp.clean(p_tbl text, p_row jsonb) returns jsonb language sql as $$
  select p_row - array['created_at', 'updated_at', 'owner_user_id', 'eff_owner_user_id', 'created_by', 'updated_by', 'uploaded_by',
                       'player_user_id', 'user_id', 'requester_user_id', 'resolved_by', 'author_user_id', 'thumb_path']
    - case when p_tbl in ('links', 'sheet_events') then 'id' else '' end
    -- la carpeta del diario queda solo para el GM hasta que haya jugador
    - case when p_tbl = 'pages' and p_row ->> 'kind' = 'folder' and p_row ->> 'journal_participation_id' is not null then array['visibility', 'eff_visibility'] else '{}' end
    -- son conjuntos: el orden no importa
    || coalesce((select jsonb_object_agg(k, (select jsonb_agg(v order by v) from jsonb_array_elements_text(p_row -> k) v))
                 from unnest(array['visible_to', 'eff_visible_to']) k where p_row ? k), '{}')
    -- mentira puesta a propósito más arriba
    || case when p_row ->> 'visibility' = 'gm' then '{"eff_visibility": "gm"}'::jsonb else '{}' end;
$$;
select is((
  select string_agg(distinct z.tbl, ', ') from zip z, mine m, lateral (
    (select pg_temp.clean(z.tbl, e) from jsonb_array_elements(z.data) e
     -- el bloque de la página de la papelera y el enlace que iba a ella no vuelven
     where not (z.tbl = 'blocks' and e -> 'content' ->> 'text' = 'se va con su página')
       and not (z.tbl = 'links' and right(e ->> 'target_page_id', 12) = '0000000000a2')
     except all
     select pg_temp.clean(z.tbl, e) from jsonb_array_elements(pg_temp.export_all(m.world_id, z.tbl)) e)) d
  where z.tbl not in ('worlds', 'world_members')), null, 'lo restaurado y vuelto a exportar es igual a lo que trajo el ZIP');

select pg_temp.as_root();
select is((select count(*)::int from public.pages p join mine m on m.world_id = p.world_id
           where p.visibility = 'gm' and p.eff_visibility <> 'gm'), 0, 'quién ve cada página se calcula, no se cree');
select is((select k.visibility::text || ' ' || cardinality(k.visible_to) || ' ' || p.title
           from public.atlas_marks k join mine m on m.world_id = k.world_id join public.pages p on p.id = k.page_id and p.world_id = k.world_id),
          'custom 1 Con alias', 'un lugar vuelve descubierto para su partida y con su página');
select is((select string_agg(k.name || ' ' || k.eff_visibility::text, ', ' order by k.key) from public.atlas_marks k join mine m on m.world_id = k.world_id
           where k.key <> 'k1'), 'Marca 2 gm, Marca 3 gm', 'y lo oculto vuelve oculto');
select is((select count(*)::int from public.world_members w join mine m on m.world_id = w.world_id), 1, 'nace solo con el GM');
select is((select count(*)::int from public.characters c join mine m on m.world_id = c.world_id where c.player_user_id is not null), 0,
          'los personajes vuelven sin jugador');
select is((select b.eff_visibility::text from public.blocks b join mine m on m.world_id = b.world_id
           where b.content ->> 'text' = 'Querido diario'), 'private', 'el diario sigue privado');
select is((select count(*)::int from public.audit_log a join mine m on m.world_id = a.world_id), 0, 'el historial empieza vacío');
select is((select count(*) from public.blocks b join mine m on m.world_id = b.world_id),
          (select count(*) from public.block_search b join mine m on m.world_id = b.world_id), 'la búsqueda encuentra lo restaurado');

-- Toda columna que apunta a un usuario tiene que estar entre las que completa la base
select is((select string_agg(c.relname || '.' || a.attname, ', ')
           from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_attribute a on a.attrelid = c.oid and a.attnum = any (k.conkey)
           where k.contype = 'f' and k.confrelid in ('public.profiles'::regclass, 'auth.users'::regclass)
             and c.relname in (select public.restore_world_tables())
             and not exists (select 1 from public.restore_world_columns(c.relname::text) r where r.name = a.attname and r.handling = 'user')),
          null, 'ninguna columna de usuario se copia del ZIP');

-- ── Un ZIP armado a mano: árbol que se muerde la cola, privado donde no va, y lo que apunta a la nada ────────────────
select pg_temp.as_gm();
delete from mine;
insert into mine select (r ->> 'world_id')::uuid, r ->> 'slug'
from public.start_world_restore('Raro', 'raro', 'huella2', '{"pages": 3, "blocks": 4, "dungeons": 1, "themes": 1}') r;
create function pg_temp.id(p_n int) returns text language sql as $$
  select left(world_id::text, 13) || '-4000-8000-' || lpad(p_n::text, 12, '0') from mine;
$$;
select public.restore_world_rows(world_id, 'pages', 0, jsonb_build_array(
  jsonb_build_object('id', pg_temp.id(1), 'world_id', world_id, 'title', 'Uno', 'parent_id', pg_temp.id(2), 'visibility', 'all'),
  jsonb_build_object('id', pg_temp.id(2), 'world_id', world_id, 'title', 'Dos', 'parent_id', pg_temp.id(1), 'visibility', 'gm'),
  jsonb_build_object('id', pg_temp.id(3), 'world_id', world_id, 'title', 'Tres', 'parent_id', null, 'visibility', 'all'))) from mine;
select public.restore_world_rows(world_id, 'blocks', 0, jsonb_build_array(
  jsonb_build_object('id', pg_temp.id(11), 'world_id', world_id, 'page_id', pg_temp.id(3), 'type', 'paragraph', 'visibility', 'private', 'parent_block_id', null, 'content', '{}'::jsonb),
  jsonb_build_object('id', pg_temp.id(12), 'world_id', world_id, 'page_id', pg_temp.id(3), 'type', 'paragraph', 'visibility', 'all', 'parent_block_id', pg_temp.id(11), 'content', '{}'::jsonb),
  jsonb_build_object('id', pg_temp.id(13), 'world_id', world_id, 'page_id', pg_temp.id(99), 'type', 'paragraph', 'visibility', 'all', 'parent_block_id', null, 'content', '{}'::jsonb),
  jsonb_build_object('id', pg_temp.id(14), 'world_id', world_id, 'page_id', pg_temp.id(3), 'type', 'paragraph', 'visibility', 'all', 'parent_block_id', null,
    'content', jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', pg_temp.id(2), 'title', 'EL TRAIDOR'))))) from mine;
select public.restore_world_rows(world_id, 'themes', 0, jsonb_build_array(
  jsonb_build_object('id', pg_temp.id(31), 'world_id', world_id, 'colors', '{"accent": "red;} body{display:none"}'::jsonb))) from mine;
select public.restore_world_rows(world_id, 'dungeons', 0, jsonb_build_array(
  jsonb_build_object('id', pg_temp.id(21), 'world_id', world_id, 'name', 'Pozo', 'page_id', pg_temp.id(98)))) from mine;
delete from steps;
insert into steps select n, public.advance_world_restore(world_id) from mine, generate_series(1, 5) n;
select is((select r -> 'report' from steps where n = 5),
          '{"removed": {"blocks": 1, "themes": 1}, "emptied": {"dungeons.page_id": 1}, "hidden": 1, "missing_files": 0}'::jsonb,
          'lo que apunta a la nada se borra o se vacía, lo que no valida queda oculto, y se informa');
select pg_temp.as_root();
select is((select count(*)::int from public.pages p join mine m on m.world_id = p.world_id where p.parent_id is null), 3, 'el árbol queda sano');
select pg_temp.as_gm();
select is((select string_agg(b.eff_visibility::text, ',') from public.export_world_rows((select world_id from mine), 'blocks', array['id'], 0, 10) r,
           jsonb_populate_recordset(null::public.blocks, r) b), 'gm,gm,all', 'y lo que está adentro de algo oculto, también');
select ok(not (public.export_world_rows((select world_id from mine), 'blocks', array['id'], 0, 10))::text ~ 'TRAIDOR',
          'el título de una página oculta no queda escrito en una mención');

delete from mine;
insert into mine select (r ->> 'world_id')::uuid, r ->> 'slug' from public.start_world_restore('Otro', 'otro-r', 'huella3', '{"pages": 1}') r;
select lives_ok($$ select public.discard_world_restore((select world_id from mine)) $$, 'se puede descartar');
select pg_temp.as_root();
select is((select count(*)::int from public.worlds w join mine m on m.world_id = w.id), 0, 'y no queda nada');

select * from finish();
rollback;

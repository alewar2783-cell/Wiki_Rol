-- F12e — Mundo grande para medir rendimiento (solo para el Supabase aparte "wiki-rol-perf").
-- Se carga con: docker exec -i <dbContainer> psql -U postgres -v ON_ERROR_STOP=1 -v gm_id=… -v player_id=… < mundo-grande.sql
-- 10 000 páginas (20 carpetas → 400 subcarpetas → 9 580 páginas), 100 000 bloques `paragraph`,
-- ~33 000 enlaces (menciones), 10 % de las páginas visibles solo para el GM.
-- Todo el texto es relleno inventado en español; nada de datos reales.

\set ON_ERROR_STOP on
\timing on

do $$
begin
  if exists (select 1 from public.worlds where slug = 'rendimiento') then
    raise exception 'El mundo «rendimiento» ya existe: corré «entorno down» y «entorno up» de nuevo.';
  end if;
end $$;

-- El mundo y sus miembros se crean con los triggers normales (instalan presets, auditan…)
insert into public.worlds (name, slug, description, owner_id)
values ('Rendimiento', 'rendimiento', 'Mundo falso y enorme para medir NFR-02/NFR-03.', :'gm_id');
insert into public.world_members (world_id, user_id, role)
select w.id, :'gm_id', 'gm' from public.worlds w where w.slug = 'rendimiento'
on conflict do nothing; -- un trigger ya hace GM al dueño
insert into public.world_members (world_id, user_id, role)
select w.id, :'player_id', 'player' from public.worlds w where w.slug = 'rendimiento'
on conflict do nothing;

-- Carga masiva: sin triggers (auditoría, notificaciones…) ni chequeo de FK.
-- Lo que mantienen los triggers que importan se calcula a mano más abajo
-- (eff_visibility, block_search, links) y se verifica al final.
set session_replication_role = replica;

create temp table vocab as
select array[
  -- sustantivos (100)
  'dragón','reino','traidor','espada','torre','bosque','río','montaña','castillo','sombra',
  'tormenta','mercader','sacerdote','bruja','caballero','aldea','puerta','llave','mapa','tesoro',
  'cueva','templo','guardia','corona','heredero','profecía','ejército','frontera','puente','camino',
  'taberna','herrero','cazador','ladrón','mago','hechizo','biblioteca','libro','pergamino','cripta',
  'isla','puerto','barco','capitán','tripulación','desierto','oasis','caravana','ciudad','muralla',
  'mercado','gremio','consejo','rey','reina','príncipe','duque','espía','mensajero','heraldo',
  'bandera','escudo','armadura','arco','flecha','antorcha','fuego','hielo','viento','trueno',
  'lago','pantano','colina','valle','volcán','glaciar','selva','ruina','estatua','altar',
  'ritual','pacto','juramento','secreto','rumor','leyenda','canción','festival','cosecha','invierno',
  'primavera','verano','otoño','noche','amanecer','eclipse','estrella','luna','sol','eco',
  -- verbos conjugados (100)
  'guarda','esconde','busca','encuentra','protege','traiciona','invoca','recuerda','olvida','cruza',
  'vigila','ataca','defiende','construye','destruye','canta','susurra','grita','escapa','persigue',
  'oculta','revela','promete','rompe','sostiene','custodia','domina','libera','encierra','abandona',
  'visita','espera','prepara','celebra','lamenta','venera','maldice','bendice','hereda','conquista',
  'negocia','comercia','fabrica','repara','explora','descubre','investiga','interroga','acusa','perdona',
  'viaja','regresa','parte','llega','cae','surge','crece','muere','renace','arde',
  'brilla','tiembla','resuena','florece','se marchita','se oculta','se alza','se derrumba','se funde','se pierde',
  'ordena','obedece','desafía','reta','enfrenta','evita','teme','desea','ansía','sueña',
  'narra','escribe','dibuja','graba','copia','traduce','descifra','interpreta','predice','advierte',
  'cuida','alimenta','cura','hiere','salva','condena','absuelve','escolta','emboscan','rodean',
  -- adjetivos, conectores y otros (100)
  'antiguo','oscuro','valiente','cruel','sabio','olvidado','sagrado','maldito','lejano','helado',
  'ardiente','silencioso','poderoso','humilde','astuto','leal','traicionero','enorme','diminuto','eterno',
  'viejo','joven','pálido','dorado','plateado','rojo','negro','blanco','verde','azul',
  'profundo','alto','estrecho','ancho','peligroso','tranquilo','salvaje','noble','pobre','rico',
  'primero','último','único','secreto','público','extraño','familiar','misterioso','radiante','sombrío',
  'cerca de','lejos de','sobre','bajo','entre','tras','ante','durante','según','mediante',
  'y','pero','aunque','porque','cuando','mientras','donde','como','sin embargo','por eso',
  'nunca','siempre','a veces','todavía','ya','pronto','tarde','temprano','otra vez','de repente',
  'el','la','los','las','un','una','del','al','de','en',
  'con','sin','para','por','que','se','su','sus','lo','le'
]::text[] as v;

create temp table pg_gen as
select
  n,
  gen_random_uuid() as id,
  case when n <= 420 then 'folder'::public.page_kind else 'page'::public.page_kind end as kind,
  case
    when n <= 20 then null
    when n <= 420 then ((n - 21) / 20) + 1
    else 21 + ((n - 421) / 24)
  end as parent_n,
  case when n % 10 = 0 then 'gm'::public.visibility_level else 'all'::public.visibility_level end as vis
from generate_series(1, 10000) as n;

-- La página grande (exactamente 200 bloques) es la 421, siempre visible
update pg_gen set vis = 'all' where n = 421;

insert into public.pages
  (id, world_id, parent_id, kind, title, position, visibility, eff_visibility)
select
  g.id,
  (select id from public.worlds where slug = 'rendimiento'),
  par.id,
  g.kind,
  case
    when g.n = 421 then 'Página grande'
    else initcap(
      (select string_agg(vc.v[1 + floor(random() * 300)::int + 0 * g.n], ' ')
         from generate_series(1, 2 + (g.n % 3)) as w, vocab vc)
    ) || ' ' || g.n
  end,
  'a' || lpad(g.n::text, 6, '0'),
  g.vis,
  g.vis
from pg_gen g
left join pg_gen par on par.n = g.parent_n;

-- Bloques: la página grande tiene 200 y el resto se reparte 99 800 entre las demás páginas
create temp table bl_gen as
with targets as (
  select id, row_number() over (order by n) as r
  from pg_gen where kind = 'page' and n <> 421
),
cnt as (select count(*) as c from targets),
big as (select id from pg_gen where n = 421)
select
  gen_random_uuid() as id,
  i,
  case when i <= 200 then (select id from big)
       else (select t.id from targets t, cnt where t.r = 1 + ((i - 201) % cnt.c)) end as page_id,
  (select string_agg(vc.v[1 + floor(random() * 300)::int + 0 * i], ' ')
     from generate_series(1, 6 + floor(random() * 35)::int + 0 * i) as w, vocab vc) as txt,
  case when i % 3 = 0 then (select p.id from pg_gen p where p.n = m.r) end as mention_id
from generate_series(1, 100000) as i
cross join lateral (select 1 + floor(random() * 10000)::int + 0 * i as r) as m;

-- Un bloque no se menciona a su propia página
update bl_gen set mention_id = null where mention_id = page_id;

insert into public.blocks
  (id, world_id, page_id, type, content, position, visibility, eff_visibility)
select
  b.id,
  (select id from public.worlds where slug = 'rendimiento'),
  b.page_id,
  'paragraph',
  jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content',
      jsonb_build_array(jsonb_build_object('type', 'text', 'text', b.txt))
      || case when b.mention_id is not null then
           jsonb_build_array(jsonb_build_object('type', 'mention',
             'attrs', jsonb_build_object('page_id', b.mention_id)))
         else '[]'::jsonb end)))),
  'a' || lpad(b.i::text, 6, '0'),
  'all',
  p.vis
from bl_gen b
join pg_gen p on p.id = b.page_id;

-- Índice de búsqueda (lo que haría el trigger blocks_refresh_search)
insert into public.block_search (block_id, world_id, tsv)
select b.id, bb.world_id, to_tsvector('public.wiki_es', public.block_plain_text(bb.content, bb.world_id, false))
from bl_gen b
join public.blocks bb on bb.id = b.id;

-- Enlaces (lo que haría el trigger blocks_refresh_links)
insert into public.links (world_id, source_page_id, source_block_id, target_page_id)
select (select id from public.worlds where slug = 'rendimiento'), b.page_id, b.id, b.mention_id
from bl_gen b
where b.mention_id is not null;

set session_replication_role = origin;

analyze public.pages;
analyze public.blocks;
analyze public.block_search;
analyze public.links;

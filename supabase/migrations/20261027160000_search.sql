-- F3.4: búsqueda global (NAV-05, NAV-06, ADR-004)
--
-- Todo se busca en PostgreSQL, así se filtra con la misma regla que el resto (can_see) y lo
-- oculto nunca sale: ni como resultado, ni en un fragmento, ni en la ruta.
--   · Páginas: por título y alias (page_match_score de F3.1: sin tildes y tolerando erratas).
--   · Bloques: búsqueda de texto completo en español sin tildes (índice block_search).
--   · Infobox: el nombre de la propiedad y su valor (si quien busca ve el valor).
-- El índice de bloques NO incluye el título de las páginas mencionadas: si incluyera "El traidor",
-- buscar "traidor" encontraría el párrafo y delataría que existe una página con ese nombre.

-- Español sin tildes: "Dragón", "DRAGON" y "dragones" se encuentran igual
create text search configuration public.wiki_es (copy = pg_catalog.spanish);
alter text search configuration public.wiki_es
  alter mapping for hword, hword_part, word with extensions.unaccent, pg_catalog.spanish_stem;

-- ---------------------------------------------------------------------------
-- Índice de texto de los bloques (lo mantiene un trigger; nadie lo lee directamente)
-- ---------------------------------------------------------------------------
create table public.block_search (
  block_id uuid primary key references public.blocks (id) on delete cascade,
  world_id uuid not null references public.worlds (id) on delete cascade,
  tsv tsvector not null
);

create index block_search_tsv_idx on public.block_search using gin (tsv);
create index block_search_world_idx on public.block_search (world_id);

comment on table public.block_search is
  'Texto de cada bloque para la búsqueda (NAV-05), sin los títulos de las menciones. Lo mantiene un trigger.';

alter table public.block_search enable row level security;
revoke all on public.block_search from anon, authenticated;

create function public.blocks_refresh_search()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.content = new.content then
    return null;
  end if;
  insert into public.block_search (block_id, world_id, tsv)
  values (new.id, new.world_id,
          to_tsvector('public.wiki_es', public.block_plain_text(new.content, new.world_id, false)))
  on conflict (block_id) do update set tsv = excluded.tsv;
  return null;
end;
$$;

create trigger blocks_after_write_search
  after insert or update of content on public.blocks
  for each row execute function public.blocks_refresh_search();

-- Los bloques que ya existían
insert into public.block_search (block_id, world_id, tsv)
select b.id, b.world_id, to_tsvector('public.wiki_es', public.block_plain_text(b.content, b.world_id, false))
from public.blocks b;

-- ---------------------------------------------------------------------------
-- Lo escrito → consulta de texto: cada palabra como prefijo ("drag" encuentra "dragón")
-- ---------------------------------------------------------------------------
create function public.search_tsquery(p_query text)
returns tsquery
language sql
stable
set search_path = ''
as $$
  select case when w.words is null then null else to_tsquery('public.wiki_es', w.words) end
  from (
    select string_agg(t.word || ':*', ' & ') as words
    from (
      select m[1] as word
      from regexp_matches(public.normalize_text(p_query), '([[:alnum:]]+)', 'g') as m
      limit 8
    ) as t
  ) as w;
$$;

-- ---------------------------------------------------------------------------
-- Rendimiento (benchmark de 5 000 páginas, ROADMAP F3): llamar a can_see en cada fila es lento.
-- Aquí se calcula UNA vez qué puede ver quien busca (viewer_scope) y se compara fila a fila con
-- scope_sees, que es la MISMA regla que can_see ("Ver como…" incluido), pero sin llamadas.
-- ---------------------------------------------------------------------------
create function public.viewer_scope(
  p_world_id uuid,
  out sees_all boolean,   -- el GM (sin "ver como"): lo ve todo
  out member boolean,     -- es del mundo
  out parts uuid[],       -- sus participaciones (o las del personaje que el GM "ve como")
  out viewer uuid         -- para lo privado
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_world_id = any (public.my_gm_world_ids()) then
    member := true;
    sees_all := public.view_as_participation(p_world_id) is null;
    parts := case when sees_all then '{}' else public.view_as_parts(p_world_id) end;
    viewer := case when sees_all then null else public.view_as_user(p_world_id) end;
  else
    sees_all := false;
    member := p_world_id = any (public.my_world_ids());
    parts := public.my_participation_ids();
    viewer := (select auth.uid());
  end if;
end;
$$;

-- Sin "set search_path" a propósito: así PostgreSQL la copia dentro de la consulta (inline) y
-- no la llama fila a fila. Solo usa sus parámetros y operadores de pg_catalog.
create function public.scope_sees(
  p_sees_all boolean, p_member boolean, p_parts uuid[], p_viewer uuid,
  p_visibility public.visibility_level, p_visible_to uuid[], p_owner uuid
)
returns boolean
language sql
immutable
as $$
  select p_sees_all
    or (p_member and (
      p_visibility = 'all'
      or (p_visibility = 'custom' and p_visible_to && p_parts)
      or (p_visibility = 'private' and p_owner = p_viewer)));
$$;

-- Lo buscado convertido para LIKE (sin comodines del usuario)
create function public.like_escape(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(replace(replace(p_text, '\', '\\'), '%', '\%'), '_', '\_');
$$;

-- ---------------------------------------------------------------------------
-- Puntuar títulos rápido. Las funciones de F3.1 llevaban "set search_path", y eso impide que
-- PostgreSQL las copie dentro de la consulta: con 5 000 páginas, buscar tardaba más de 1 s.
-- Estas no lo llevan a propósito (solo usan nombres completos, extensions.…), y así se copian.
-- ---------------------------------------------------------------------------
create or replace function public.f_unaccent(p_text text)
returns text
language sql
immutable
parallel safe
strict
return extensions.unaccent('extensions.unaccent'::regdictionary, p_text);

create or replace function public.normalize_text(p_text text)
returns text
language sql
immutable
parallel safe
return lower(public.f_unaccent(coalesce(p_text, '')));

-- El índice de títulos usa normalize_text: se reconstruye con la definición nueva (mismo resultado)
reindex index public.pages_title_trgm_idx;

-- La regla de F3.1 sobre un texto YA normalizado (1 = igual … 0 = nada)
create function public.match_score(p_query text, p_normalized text)
returns real
language sql
immutable
parallel safe
return case
  when p_query = '' then 0
  when p_normalized = p_query then 1
  when left(p_normalized, length(p_query)) = p_query then 0.9
  when strpos(' ' || p_normalized, ' ' || p_query) > 0 then 0.8
  when strpos(p_normalized, p_query) > 0 then 0.7
  -- erratas: solo con 4 letras o más (con menos, casi todo "se parece")
  when length(p_query) >= 4 and extensions.word_similarity(p_query, p_normalized) >= 0.4
    then extensions.word_similarity(p_query, p_normalized) * 0.6
  else 0
end::real;

create or replace function public.text_match_score(p_query text, p_text text)
returns real
language sql
immutable
parallel safe
return public.match_score(p_query, public.normalize_text(p_text));

-- Las páginas cuyo título o alias coincide con lo buscado (ya normalizado), con su puntuación y
-- el alias que coincidió (si ganó al título). Primero los candidatos que da el índice de
-- trigramas (contienen el texto o se le parecen) y las páginas con alias; luego se puntúan.
-- ⚠ No mira permisos: quien la usa tiene que filtrar por visibilidad.
create function public.title_hits(p_world_id uuid, p_query text)
returns table (page_id uuid, score real, matched_alias text)
language sql
stable
security definer
set search_path = ''
set pg_trgm.word_similarity_threshold = 0.4
as $$
  with candidates as (
    select p.id from public.pages p
    where p.world_id = p_world_id and p_query <> ''
      and public.normalize_text(p.title) like '%' || public.like_escape(p_query) || '%'
    union
    select p.id from public.pages p
    where p.world_id = p_world_id and length(p_query) >= 4
      and p_query operator(extensions.<%) public.normalize_text(p.title)
    union
    select p.id from public.pages p
    where p.world_id = p_world_id and p_query <> '' and p.aliases <> '{}'
  ),
  scored as (
    select p.id,
           public.match_score(p_query, n.nt) as title_score,
           a.alias, coalesce(a.alias_score, 0) as alias_score
    from candidates c
    join public.pages p on p.id = c.id
    -- "offset 0": normaliza el título una sola vez por página
    cross join lateral (select public.normalize_text(p.title) as nt offset 0) as n
    left join lateral (
      select x.a as alias, public.text_match_score(p_query, x.a) * 0.95 as alias_score
      from unnest(p.aliases) as x(a)
      order by 2 desc
      limit 1
    ) as a on p.aliases <> '{}'
  )
  select s.id, greatest(s.title_score, s.alias_score)::real,
         case when s.alias_score > s.title_score then s.alias end
  from scored s
  where greatest(s.title_score, s.alias_score) > 0;
$$;

-- ---------------------------------------------------------------------------
-- find_pages (F3.1) con la misma optimización: las coincidencias salen de title_hits y la
-- visibilidad se mira con scope_sees.
-- ---------------------------------------------------------------------------
create or replace function public.find_pages(p_world_id uuid, p_query text, p_limit integer default 8)
returns table (
  id uuid,
  title text,
  icon text,
  kind public.page_kind,
  matched_alias text,
  crumbs jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_nq text := public.normalize_text(trim(coalesce(p_query, '')));
  v_scope record := public.viewer_scope(p_world_id);
begin
  return query
  with found as (
    -- sin texto: todas (las más recientes primero); con texto: las que coinciden
    select p.id, p.title, p.icon, p.kind, p.updated_at,
           coalesce(h.score, 0) as score, h.matched_alias
    from public.pages p
    left join public.title_hits(p_world_id, v_nq) as h on h.page_id = p.id
    where p.world_id = p_world_id
      and p.deleted_at is null
      and (v_nq = '' or h.page_id is not null)
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  )
  select f.id, f.title, f.icon, f.kind, f.matched_alias, public.page_crumbs(f.id)
  from found f
  order by f.score desc, f.updated_at desc, f.title
  limit least(greatest(coalesce(p_limit, 8), 1), 50);
end;
$$;

-- ---------------------------------------------------------------------------
-- search_world: resultados para Ctrl+K. Cada uno con su página, un fragmento con lo encontrado
-- entre ⟦ ⟧ (la pantalla lo resalta) y la ruta ya filtrada (??? en lo oculto).
-- ---------------------------------------------------------------------------
create function public.search_world(
  p_world_id uuid,
  p_query text,
  p_as_participation uuid default null,
  p_limit integer default 20
)
returns table (
  kind text,           -- 'page' | 'block' | 'property'
  page_id uuid,
  block_id uuid,
  title text,
  icon text,
  snippet text,
  crumbs jsonb,
  rank real
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_nq text := public.normalize_text(trim(coalesce(p_query, '')));
  v_q tsquery;
  v_scope record;
  v_headline constant text :=
    'StartSel="⟦", StopSel="⟧", MaxWords=24, MinWords=10, ShortWord=2, MaxFragments=1';
  -- Un texto corto se muestra entero (con lo encontrado resaltado), sin recortar sus bordes
  v_short constant integer := 180;
begin
  if v_nq = '' then
    return;
  end if;
  perform public.apply_view_as(p_world_id, p_as_participation);
  v_scope := public.viewer_scope(p_world_id);
  if not v_scope.member then
    return;
  end if;
  v_q := public.search_tsquery(p_query);
  if v_q is not null and numnode(v_q) = 0 then
    v_q := null;  -- solo palabras vacías ("de", "la"): se busca solo en los títulos
  end if;

  return query
  with
  visible_pages as materialized (
    select p.id, p.title, p.icon, p.aliases
    from public.pages p
    where p.world_id = p_world_id
      and p.deleted_at is null
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  ),
  page_hits as (
    -- si fue por un alias, el "fragmento" es ese alias
    select 'page'::text as kind, h.page_id, null::uuid as block_id, h.matched_alias as text,
           (2 + h.score)::real as rank
    from public.title_hits(p_world_id, v_nq) as h
    join visible_pages vp on vp.id = h.page_id
  ),
  block_hits as (
    select 'block'::text, b.page_id, b.id, null::text, ts_rank(s.tsv, v_q)::real
    from public.block_search s
    join public.blocks b on b.id = s.block_id
    join visible_pages vp on vp.id = b.page_id
    where v_q is not null
      and s.world_id = p_world_id
      and s.tsv @@ v_q
      and b.deleted_at is null
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
  ),
  property_rows as (
    select d.page_id, d.label,
           case when v.id is not null
                     and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                                           v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
                then coalesce(v.value ->> 'text', v.value ->> 'number') end as value_text
    from public.property_definitions d
    join visible_pages vp on vp.id = d.page_id
    left join public.page_property_values v on v.property_id = d.id
    where v_q is not null
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
  ),
  property_hits as (
    select 'property'::text, pr.page_id, null::uuid,
           concat_ws(': ', pr.label, pr.value_text),
           (0.5 + ts_rank(to_tsvector('public.wiki_es', concat_ws(' ', pr.label, pr.value_text)), v_q))::real
    from property_rows pr
    where to_tsvector('public.wiki_es', concat_ws(' ', pr.label, pr.value_text)) @@ v_q
  ),
  best as (
    select * from page_hits
    union all select * from block_hits
    union all select * from property_hits
    order by rank desc
    limit least(greatest(coalesce(p_limit, 20), 1), 50)
  )
  select h.kind, h.page_id, h.block_id, vp.title, vp.icon,
         case when h.kind = 'page' then t.text
              when char_length(t.text) <= v_short
                then ts_headline('public.wiki_es', t.text, v_q, 'StartSel="⟦", StopSel="⟧", HighlightAll=true')
              else ts_headline('public.wiki_es', t.text, v_q, v_headline)
         end,
         public.page_crumbs(h.page_id),
         h.rank
  from best h
  join visible_pages vp on vp.id = h.page_id
  left join public.blocks b on b.id = h.block_id
  -- el fragmento se arma con el texto que quien busca puede ver (menciones → título o ???)
  cross join lateral (
    select case when h.kind = 'block' then public.block_plain_text(b.content, b.world_id)
                else h.text end as text
  ) as t
  order by h.rank desc, vp.title;
end;
$$;

-- title_hits no mira permisos (devuelve también páginas ocultas): solo la usan las RPC de arriba
revoke execute on function public.blocks_refresh_search(), public.viewer_scope(uuid),
  public.title_hits(uuid, text)
  from public, anon, authenticated;
revoke execute on function public.search_world(uuid, text, uuid, integer) from public, anon;
grant execute on function public.search_world(uuid, text, uuid, integer) to authenticated;

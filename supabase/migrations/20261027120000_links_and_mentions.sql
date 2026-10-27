-- F3.1: menciones, enlaces y backlinks (NAV-01..04, NAV-08, PERMISSIONS F-01, STRUCTURE §5)
--
-- Una mención es un nodo inline de TipTap que guarda SOLO el id de la página:
--   {"type": "mention", "attrs": {"page_id": "…"}}
-- El título se pone al leer (get_page_blocks): el actual si quien lee ve la página, o
-- {"hidden": true} (sin id ni título) si no la ve → la pantalla muestra "???" (S-02).
-- Un trigger mantiene la tabla links con las menciones de cada bloque: la app nunca la escribe.

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Texto normalizado: sin tildes ni mayúsculas (NAV-06)
-- ---------------------------------------------------------------------------
create function public.f_unaccent(p_text text)
returns text
language sql
immutable
parallel safe
strict
set search_path = ''
as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, p_text);
$$;

create function public.normalize_text(p_text text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(public.f_unaccent(coalesce(p_text, '')));
$$;

-- Qué tan bien coincide un texto con lo buscado (ya normalizado): 1 = igual, 0 = nada.
-- Igual > empieza igual > una palabra empieza igual > lo contiene > se parece (erratas).
create function public.text_match_score(p_query text, p_text text)
returns real
language sql
immutable
parallel safe
set search_path = ''
as $$
  with t as (select public.normalize_text(p_text) as nt)
  select case
    when p_query = '' then 0
    when t.nt = p_query then 1
    when left(t.nt, length(p_query)) = p_query then 0.9
    when strpos(' ' || t.nt, ' ' || p_query) > 0 then 0.8
    when strpos(t.nt, p_query) > 0 then 0.7
    -- erratas: solo con 4 letras o más (con menos, casi todo "se parece")
    when length(p_query) >= 4 and extensions.word_similarity(p_query, t.nt) >= 0.4
      then extensions.word_similarity(p_query, t.nt) * 0.6
    else 0
  end::real
  from t;
$$;

-- La mejor coincidencia entre el título y los alias de una página (los alias pesan un poco menos)
create function public.page_match_score(p_query text, p_title text, p_aliases text[])
returns real
language sql
immutable
parallel safe
set search_path = ''
as $$
  select greatest(
    public.text_match_score(p_query, p_title),
    coalesce((select max(public.text_match_score(p_query, a)) from unnest(p_aliases) as a), 0) * 0.95
  )::real;
$$;

-- ---------------------------------------------------------------------------
-- Alias de página (NAV-04): "Rey Aldric" ↔ "Aldric III"
-- ---------------------------------------------------------------------------
alter table public.pages add column aliases text[] not null default '{}';

-- Limpia los alias: sin espacios de más, sin vacíos, sin repetidos y sin repetir el título
create function public.pages_normalize_aliases()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.aliases := coalesce(array(
    select d.a from (
      select distinct on (public.normalize_text(t.a)) t.a, t.ord
      from (select regexp_replace(trim(x.raw), '\s+', ' ', 'g') as a, x.ord
            from unnest(new.aliases) with ordinality as x(raw, ord)) as t
      where t.a <> '' and public.normalize_text(t.a) <> public.normalize_text(new.title)
      order by public.normalize_text(t.a), t.ord
    ) as d
    order by d.ord
  ), '{}');
  if cardinality(new.aliases) > 20
     or exists (select 1 from unnest(new.aliases) as a where char_length(a) > 100) then
    raise exception 'Como máximo 20 alias de hasta 100 letras' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger pages_before_write_aliases
  before insert or update of aliases, title on public.pages
  for each row execute function public.pages_normalize_aliases();

create index pages_title_trgm_idx on public.pages
  using gin (public.normalize_text(title) extensions.gin_trgm_ops);

grant select (aliases), insert (aliases), update (aliases) on public.pages to authenticated;

-- ---------------------------------------------------------------------------
-- El nodo mention guarda solo el id (F-01)
-- ---------------------------------------------------------------------------
create function public.is_uuid(p_text text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(p_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', false);
$$;

-- Recorre cualquier JSON y deja cada mention como {"type":"mention","attrs":{"page_id":…}}:
-- borra el título u otros datos que el editor haya mandado (nunca se guardan).
create function public.canonical_mentions(p_node jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_id text;
begin
  case jsonb_typeof(p_node)
    when 'array' then
      return coalesce((select jsonb_agg(public.canonical_mentions(e) order by i)
                       from jsonb_array_elements(p_node) with ordinality as t(e, i)), '[]');
    when 'object' then
      if p_node ->> 'type' = 'mention' then
        v_id := p_node -> 'attrs' ->> 'page_id';
        if not public.is_uuid(v_id) then
          raise exception 'Mención sin página' using errcode = '22023';
        end if;
        return jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', lower(v_id)));
      end if;
      return coalesce((select jsonb_object_agg(k, public.canonical_mentions(v))
                       from jsonb_each(p_node) as t(k, v)), '{}');
    else
      return p_node;
  end case;
end;
$$;

-- Los ids de las páginas que menciona un JSON
create function public.mentioned_page_ids(p_content jsonb)
returns uuid[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(distinct (v #>> '{}')::uuid), '{}')
  from jsonb_path_query(p_content, 'strict $.** ? (@.type == "mention").attrs.page_id') as v
  where jsonb_typeof(v) = 'string' and public.is_uuid(v #>> '{}');
$$;

create function public.blocks_canonical_mentions()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.content @? '$.** ? (@.type == "mention")' then
    new.content := public.canonical_mentions(new.content);
  end if;
  return new;
end;
$$;

create trigger blocks_before_write_mentions
  before insert or update of content on public.blocks
  for each row execute function public.blocks_canonical_mentions();

-- ---------------------------------------------------------------------------
-- links: quién menciona a quién (DATA_MODEL §3.5). Solo la escriben los triggers.
-- ---------------------------------------------------------------------------
create table public.links (
  id bigint generated always as identity primary key,
  world_id uuid not null references public.worlds (id) on delete cascade,
  kind text not null default 'mention' check (kind in ('mention')),
  source_page_id uuid not null references public.pages (id) on delete cascade,
  source_block_id uuid not null references public.blocks (id) on delete cascade,
  target_page_id uuid not null references public.pages (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (source_block_id, target_page_id)
);

create index links_target_idx on public.links (target_page_id);
create index links_source_page_idx on public.links (source_page_id);

comment on table public.links is
  'Menciones entre páginas (NAV-03). La mantiene el trigger de blocks; se lee con get_page_backlinks.';

-- Sin políticas: nadie la lee directamente (diría qué páginas ocultas existen y quién las
-- menciona). Las RPC de abajo la filtran con can_see.
alter table public.links enable row level security;
revoke all on public.links from anon, authenticated;

-- Cada vez que cambia el contenido de un bloque, se reescriben sus enlaces
create function public.blocks_refresh_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.content = new.content and old.page_id = new.page_id then
    return null;
  end if;
  delete from public.links where source_block_id = new.id;
  insert into public.links (world_id, source_page_id, source_block_id, target_page_id)
  select new.world_id, new.page_id, new.id, p.id
  from public.pages p
  where p.id = any (public.mentioned_page_ids(new.content))
    and p.world_id = new.world_id;
  return null;
end;
$$;

create trigger blocks_after_write_links
  after insert or update of content, page_id on public.blocks
  for each row execute function public.blocks_refresh_links();

-- ---------------------------------------------------------------------------
-- Leer una mención como la puede ver quien pregunta
-- ---------------------------------------------------------------------------
-- El título de una página si quien pregunta la ve (el GM también ve las de la papelera);
-- null si no → "???"
create function public.visible_page_title(p_page_id uuid, p_world_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.title
  from public.pages p
  where p.id = p_page_id
    and p.world_id = p_world_id
    and (public.acts_as_gm(p_world_id)
         or (p.deleted_at is null
             and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)));
$$;

-- Pone en cada mention el título y el ícono actuales, o la cambia por {"hidden": true}
-- (sin id) si quien lee no ve la página destino (NAV-08).
create function public.resolve_mentions(p_node jsonb, p_world_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id text;
  v_uuid uuid;
  v_page record;
begin
  case jsonb_typeof(p_node)
    when 'array' then
      return coalesce((select jsonb_agg(public.resolve_mentions(e, p_world_id) order by i)
                       from jsonb_array_elements(p_node) with ordinality as t(e, i)), '[]');
    when 'object' then
      if p_node ->> 'type' = 'mention' then
        v_id := p_node -> 'attrs' ->> 'page_id';
        v_uuid := case when public.is_uuid(v_id) then v_id::uuid end;
        select p.id, p.title, p.icon, p.deleted_at is not null as trashed into v_page
        from public.pages p
        where p.id = v_uuid
          and p.world_id = p_world_id
          and (public.acts_as_gm(p_world_id)
               or (p.deleted_at is null
                   and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)));
        if v_page.id is null then
          return '{"type": "mention", "attrs": {"hidden": true}}'::jsonb;
        end if;
        return jsonb_build_object('type', 'mention', 'attrs', jsonb_strip_nulls(jsonb_build_object(
          'page_id', v_page.id, 'title', v_page.title, 'icon', v_page.icon,
          'trashed', case when v_page.trashed then true end)));
      end if;
      return coalesce((select jsonb_object_agg(k, public.resolve_mentions(v, p_world_id))
                       from jsonb_each(p_node) as t(k, v)), '{}');
    else
      return p_node;
  end case;
end;
$$;

-- Texto plano de un documento de TipTap. Con p_resolve, cada mención se lee como su título
-- (o "???"); sin él, las menciones no aportan texto (para el índice de búsqueda, F3.4).
create function public.rich_plain_text(p_node jsonb, p_world_id uuid, p_resolve boolean default true)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  case jsonb_typeof(p_node)
    when 'array' then
      return coalesce((select string_agg(public.rich_plain_text(e, p_world_id, p_resolve), '' order by i)
                       from jsonb_array_elements(p_node) with ordinality as t(e, i)), '');
    when 'object' then
      case p_node ->> 'type'
        when 'text' then
          return coalesce(p_node ->> 'text', '');
        when 'hardBreak' then
          return ' ';
        when 'mention' then
          if not p_resolve then
            return '';
          end if;
          return coalesce(
            case when public.is_uuid(p_node -> 'attrs' ->> 'page_id') then
              public.visible_page_title((p_node -> 'attrs' ->> 'page_id')::uuid, p_world_id) end,
            '???');
        else
          return public.rich_plain_text(p_node -> 'content', p_world_id, p_resolve);
      end case;
    else
      return '';
  end case;
end;
$$;

-- Todo el texto de un bloque: lo escrito, el título de un panel, el pie de una imagen, el código
create function public.block_plain_text(p_content jsonb, p_world_id uuid, p_resolve boolean default true)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select concat_ws(' ',
    nullif(p_content ->> 'title', ''),
    nullif(public.rich_plain_text(p_content -> 'rich', p_world_id, p_resolve), ''),
    nullif(p_content ->> 'caption', ''),
    nullif(p_content ->> 'code', ''));
$$;

-- La ruta de una página (sus ancestros) como la ve quien pregunta: los ocultos son
-- {"hidden": true} sin id ni título, y varios seguidos se juntan en uno (PERMISSIONS §4)
create function public.page_crumbs(p_page_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_crumbs jsonb := '[]';
  v_current uuid;
  v_ancestor public.pages;
  v_last_hidden boolean := false;
  v_depth integer := 0;
begin
  select parent_id into v_current from public.pages where id = p_page_id;
  while v_current is not null and v_depth < 64 loop
    select * into v_ancestor from public.pages p where p.id = v_current;
    exit when v_ancestor.id is null;
    if v_ancestor.deleted_at is null
       and public.can_see(v_ancestor.world_id, v_ancestor.eff_visibility, v_ancestor.eff_visible_to,
                          v_ancestor.owner_user_id) then
      v_crumbs := jsonb_build_object('id', v_ancestor.id, 'title', v_ancestor.title) || v_crumbs;
      v_last_hidden := false;
    elsif not v_last_hidden then
      v_crumbs := jsonb_build_object('hidden', true) || v_crumbs;
      v_last_hidden := true;
    end if;
    v_current := v_ancestor.parent_id;
    v_depth := v_depth + 1;
  end loop;
  return v_crumbs;
end;
$$;

-- ---------------------------------------------------------------------------
-- get_page_blocks: igual que antes, pero con las menciones ya resueltas
-- ---------------------------------------------------------------------------
create or replace function public.get_page_blocks(p_page_id uuid, p_as_participation uuid default null)
returns table (
  id uuid,
  parent_block_id uuid,
  type text,
  content jsonb,
  props jsonb,
  block_position text,
  known_by_active boolean,
  -- solo para el GM (y no en "ver como"):
  visibility public.visibility_level,
  visible_to uuid[],
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page record;
  v_is_gm boolean;
begin
  select p.world_id, p.campaign_id, p.playthrough_id, p.eff_visibility, p.eff_visible_to,
         p.owner_user_id, p.deleted_at
  into v_page from public.pages p where p.id = p_page_id;
  if v_page.world_id is null then
    return;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  v_is_gm := public.acts_as_gm(v_page.world_id);
  if not v_is_gm and (
       v_page.deleted_at is not null
       or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                             v_page.owner_user_id)) then
    return;
  end if;

  return query
  select b.id, b.parent_block_id, b.type,
         -- F3.1: título actual o "???" en cada mención (el id de una página oculta no viaja)
         case when b.content @? '$.** ? (@.type == "mention")'
              then public.resolve_mentions(b.content, b.world_id)
              else b.content end,
         b.props, b.position::text,
         public.known_by_active(b.world_id, v_page.campaign_id, v_page.playthrough_id,
                                b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id),
         case when v_is_gm then b.visibility end,
         case when v_is_gm then b.visible_to end,
         b.updated_at
  from public.blocks b
  where b.page_id = p_page_id
    and b.deleted_at is null
    and (v_is_gm or public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to,
                                   b.eff_owner_user_id))
  order by b.position, b.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Selector rápido de páginas para las menciones (NAV-01): por título y alias, sin tildes,
-- tolerando erratas. Solo devuelve páginas que quien pregunta ve. Sin texto: las más recientes.
-- ---------------------------------------------------------------------------
create function public.find_pages(p_world_id uuid, p_query text, p_limit integer default 8)
returns table (
  id uuid,
  title text,
  icon text,
  kind public.page_kind,
  matched_alias text,
  crumbs jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (select public.normalize_text(trim(coalesce(p_query, ''))) as nq),
  found as (
    select p.*, public.page_match_score(q.nq, p.title, p.aliases) as score
    from public.pages p, q
    where p.world_id = p_world_id
      and p.deleted_at is null
      and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  )
  select f.id, f.title, f.icon, f.kind,
         -- el alias que coincidió, si fue por alias y no por el título
         (select a from unnest(f.aliases) as a
          where public.text_match_score(q.nq, a) > public.text_match_score(q.nq, f.title)
          order by public.text_match_score(q.nq, a) desc limit 1),
         public.page_crumbs(f.id)
  from found f, q
  where q.nq = '' or f.score > 0
  order by f.score desc, f.updated_at desc, f.title
  limit least(greatest(coalesce(p_limit, 8), 1), 50);
$$;

-- ---------------------------------------------------------------------------
-- Backlinks (NAV-03): las páginas que mencionan a esta, con el texto del bloque.
-- Solo aparecen si quien pregunta ve el BLOQUE que menciona (y su página).
-- ---------------------------------------------------------------------------
create function public.get_page_backlinks(p_page_id uuid, p_as_participation uuid default null)
returns table (
  source_page_id uuid,
  source_title text,
  source_icon text,
  block_id uuid,
  snippet text,
  known_by_active boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page record;
begin
  select p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id, p.deleted_at
  into v_page from public.pages p where p.id = p_page_id;
  if v_page.world_id is null then
    return;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  -- Si no ve la página, tampoco ve quién la menciona (misma respuesta que si no existiera)
  if not public.acts_as_gm(v_page.world_id) and (
       v_page.deleted_at is not null
       or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                             v_page.owner_user_id)) then
    return;
  end if;

  return query
  select sp.id, sp.title, sp.icon, b.id,
         left(public.block_plain_text(b.content, b.world_id), 300),
         public.known_by_active(b.world_id, sp.campaign_id, sp.playthrough_id,
                                b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
  from public.links l
  join public.blocks b on b.id = l.source_block_id
  join public.pages sp on sp.id = l.source_page_id
  where l.target_page_id = p_page_id
    and l.source_page_id <> p_page_id
    and b.deleted_at is null
    and sp.deleted_at is null
    and public.can_see(sp.world_id, sp.eff_visibility, sp.eff_visible_to, sp.owner_user_id)
    and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
  order by sp.title, sp.id, b.position;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos de las funciones
-- ---------------------------------------------------------------------------
-- Las auxiliares que leen títulos solo las usan las RPC de arriba
revoke execute on function public.visible_page_title(uuid, uuid),
  public.resolve_mentions(jsonb, uuid), public.rich_plain_text(jsonb, uuid, boolean),
  public.block_plain_text(jsonb, uuid, boolean), public.page_crumbs(uuid),
  public.blocks_refresh_links()
  from public, anon, authenticated;

revoke execute on function public.find_pages(uuid, text, integer),
  public.get_page_backlinks(uuid, uuid)
  from public, anon;
grant execute on function public.find_pages(uuid, text, integer),
  public.get_page_backlinks(uuid, uuid)
  to authenticated;

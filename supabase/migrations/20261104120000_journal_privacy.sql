-- F6.2: privacidad de las menciones del diario (DIA-02, DIA-03, DIA-04).
--
-- 1. Bloques PRIVADOS dentro de una entrada pública: visibility 'private' en un bloque de una
--    página del diario = solo su autor (el dueño de la entrada) y el GM. Lo de dentro hereda.
--    Como los backlinks (get_page_backlinks) ya exigen ver el BLOQUE que menciona, una mención
--    desde un bloque o una entrada privada solo deja backlink para el autor y el GM (DIA-03).
-- 2. El jugador solo menciona páginas que ve (DIA-04): la base rechaza el id de cualquier otra.
-- 3. Un "???" que el jugador ya tenía no se pierde al guardar: llega como {"hidden": true,
--    "ref": "<bloque>:<código>"} y el servidor lo traduce otra vez a su página. El código es una
--    firma (HMAC) con una clave que solo tiene PostgreSQL: no dice qué página es, ni siquiera si
--    dos "???" de bloques distintos son la misma.

-- ---------------------------------------------------------------------------
-- 1. Bloques privados (solo en el diario)
-- ---------------------------------------------------------------------------
alter table public.blocks drop constraint blocks_visibility_check;

create or replace function public.blocks_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent record;
  v_child_to uuid[] := '{}';
  v_result record;
  v_page record;
begin
  new.visible_to := coalesce(array(select distinct unnest(new.visible_to)), '{}');

  if new.visibility = 'custom' then
    if not public.audiences_belong_to_world(new.world_id, new.visible_to) then
      raise exception 'Las audiencias deben ser campañas, partidas o personajes de este mundo'
        using errcode = '23514';
    end if;
    v_child_to := public.expand_audiences(new.world_id, new.visible_to);
  else
    new.visible_to := '{}';
  end if;

  if new.parent_block_id is null then
    select p.eff_visibility as vis, p.eff_visible_to as vis_to, p.owner_user_id as owner
    into v_parent from public.pages p where p.id = new.page_id;
  else
    select b.eff_visibility as vis, b.eff_visible_to as vis_to, b.eff_owner_user_id as owner
    into v_parent from public.blocks b where b.id = new.parent_block_id;
  end if;

  if new.visibility = 'private' then
    -- Privado = el autor de la entrada y el GM: solo existe en las páginas del diario
    select p.owner_user_id, p.journal_participation_id into v_page
    from public.pages p where p.id = new.page_id;
    if v_page.journal_participation_id is null or v_page.owner_user_id is null then
      raise exception 'Solo los bloques del diario pueden ser privados' using errcode = '23514';
    end if;
    -- nunca más visible que su padre: oculto sigue oculto (y "revelado a…" no existe en el diario)
    new.eff_visibility := case when v_parent.vis in ('all', 'private') then 'private' else 'gm' end;
    new.eff_visible_to := '{}';
    new.eff_owner_user_id := case when v_parent.vis = 'private' then v_parent.owner
                                  when v_parent.vis = 'all' then v_page.owner_user_id end;
    return new;
  end if;

  select * into v_result
  from public.combine_visibility(v_parent.vis, v_parent.vis_to, v_parent.owner,
                                 new.visibility, v_child_to);
  new.eff_visibility := v_result.visibility;
  new.eff_visible_to := v_result.visible_to;
  new.eff_owner_user_id := v_result.owner_user_id;
  return new;
end;
$$;

-- El jugador elige, bloque a bloque, "como la entrada" o privado (nunca oculto ni "revelado a…")
drop policy blocks_write_journal on public.blocks;
create policy blocks_write_journal on public.blocks for all to authenticated
  using (public.is_my_journal_entry(page_id))
  with check (public.is_my_journal_entry(page_id) and visibility in ('all', 'private')
              and visible_to = '{}');

-- ---------------------------------------------------------------------------
-- 3. "???" que vuelven a su página al guardar
-- ---------------------------------------------------------------------------
-- La clave de las firmas: se crea una vez y nadie puede leerla (sin políticas ni permisos)
create table public.mention_ref_key (
  id boolean primary key default true check (id),
  key text not null
);
alter table public.mention_ref_key enable row level security;
revoke all on public.mention_ref_key from public, anon, authenticated;
insert into public.mention_ref_key (key) values (encode(extensions.gen_random_bytes(32), 'hex'));

-- La firma de la n-ésima mención a una página dentro de un bloque (n cuenta desde 1)
create function public.mention_ref(p_block_id uuid, p_page_id uuid, p_occurrence integer)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p_block_id::text || ':' || left(encode(extensions.hmac(
           p_block_id::text || ':' || p_page_id::text || ':' || p_occurrence::text,
           (select key from public.mention_ref_key), 'sha256'), 'hex'), 32);
$$;

-- Los ids de las páginas mencionadas, en el orden en que se recorre el JSON: las listas por
-- posición y los objetos por clave (el mismo orden que usa resolve_block_mentions)
create function public.mention_ids_in_order(p_node jsonb)
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_ids text[] := '{}';
  v_child jsonb;
begin
  case jsonb_typeof(p_node)
    when 'array' then
      for v_child in select e from jsonb_array_elements(p_node) with ordinality as t(e, i) order by i loop
        v_ids := v_ids || public.mention_ids_in_order(v_child);
      end loop;
    when 'object' then
      if p_node ->> 'type' = 'mention' then
        return array[lower(p_node -> 'attrs' ->> 'page_id')];
      end if;
      for v_child in select v from jsonb_each(p_node) as t(k, v) order by k collate "C" loop
        v_ids := v_ids || public.mention_ids_in_order(v_child);
      end loop;
    else
      null;
  end case;
  return v_ids;
end;
$$;

-- Como resolve_mentions, pero cada "???" lleva su firma (ref) para poder guardarlo otra vez.
-- p_seen cuenta cuántas veces va apareciendo cada página (la firma cambia en cada aparición:
-- así dos "???" iguales no se delatan).
create function public.resolve_block_mentions(
  p_node jsonb,
  p_world_id uuid,
  p_block_id uuid,
  inout p_seen jsonb,
  out p_result jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_child jsonb;
  v_key text;
  v_step record;
  v_id text;
  v_count integer;
  v_page record;
begin
  case jsonb_typeof(p_node)
    when 'array' then
      p_result := '[]';
      for v_child in select e from jsonb_array_elements(p_node) with ordinality as t(e, i) order by i loop
        select * into v_step from public.resolve_block_mentions(v_child, p_world_id, p_block_id, p_seen);
        p_seen := v_step.p_seen;
        p_result := p_result || jsonb_build_array(v_step.p_result);
      end loop;
    when 'object' then
      if p_node ->> 'type' = 'mention' then
        v_id := lower(p_node -> 'attrs' ->> 'page_id');
        v_count := coalesce((p_seen ->> coalesce(v_id, ''))::integer, 0) + 1;
        p_seen := p_seen || jsonb_build_object(coalesce(v_id, ''), v_count);
        select p.id, p.title, p.icon, p.deleted_at is not null as trashed into v_page
        from public.pages p
        where public.is_uuid(v_id) and p.id = v_id::uuid
          and p.world_id = p_world_id
          and (public.acts_as_gm(p_world_id)
               or (p.deleted_at is null
                   and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)));
        if v_page.id is null then
          p_result := jsonb_build_object('type', 'mention', 'attrs', jsonb_strip_nulls(jsonb_build_object(
            'hidden', true,
            'ref', case when public.is_uuid(v_id)
                        then public.mention_ref(p_block_id, v_id::uuid, v_count) end)));
        else
          p_result := jsonb_build_object('type', 'mention', 'attrs', jsonb_strip_nulls(jsonb_build_object(
            'page_id', v_page.id, 'title', v_page.title, 'icon', v_page.icon,
            'trashed', case when v_page.trashed then true end)));
        end if;
        return;
      end if;
      p_result := '{}';
      for v_key, v_child in select k, v from jsonb_each(p_node) as t(k, v) order by k collate "C" loop
        select * into v_step from public.resolve_block_mentions(v_child, p_world_id, p_block_id, p_seen);
        p_seen := v_step.p_seen;
        p_result := p_result || jsonb_build_object(v_key, v_step.p_result);
      end loop;
    else
      p_result := p_node;
  end case;
end;
$$;

-- La página que firma un ref, si quien guarda ve el bloque de donde salió (null si no)
create function public.mention_ref_page(p_ref text, p_world_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_block_id uuid;
  v_content jsonb;
  v_id text;
  v_seen jsonb := '{}';
  v_count integer;
begin
  if p_ref is null or p_ref !~* '^[0-9a-f-]{36}:[0-9a-f]{32}$' or not public.is_uuid(split_part(p_ref, ':', 1)) then
    return null;
  end if;
  v_block_id := split_part(p_ref, ':', 1)::uuid;
  select b.content into v_content
  from public.blocks b
  where b.id = v_block_id and b.world_id = p_world_id
    and (b.world_id = any (public.my_gm_world_ids())
         or (b.deleted_at is null and public.page_is_live(b.page_id)
             and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)));
  if v_content is null then
    return null;
  end if;
  foreach v_id in array public.mention_ids_in_order(v_content) loop
    continue when not public.is_uuid(v_id);
    v_count := coalesce((v_seen ->> v_id)::integer, 0) + 1;
    v_seen := v_seen || jsonb_build_object(v_id, v_count);
    if public.mention_ref(v_block_id, v_id::uuid, v_count) = p_ref then
      return v_id;
    end if;
  end loop;
  return null;
end;
$$;

-- Cambia cada "???" con ref por su página; los que ya no se pueden traducir se quitan
create function public.restore_hidden_mentions(p_node jsonb, p_world_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id text;
begin
  case jsonb_typeof(p_node)
    when 'array' then
      return coalesce((select jsonb_agg(r order by i)
                       from jsonb_array_elements(p_node) with ordinality as t(e, i),
                            lateral public.restore_hidden_mentions(e, p_world_id) as x(r)
                       where r is not null), '[]');
    when 'object' then
      if p_node ->> 'type' = 'mention' then
        -- con id, o sin id pero sin ser un "???" (canonical_mentions lo rechazará): tal cual
        if public.is_uuid(p_node -> 'attrs' ->> 'page_id')
           or p_node -> 'attrs' -> 'hidden' is distinct from 'true'::jsonb then
          return p_node;
        end if;
        v_id := public.mention_ref_page(p_node -> 'attrs' ->> 'ref', p_world_id);
        if v_id is null then
          return null;
        end if;
        return jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', v_id));
      end if;
      return coalesce((select jsonb_object_agg(k, r)
                       from jsonb_each(p_node) as t(k, v),
                            lateral public.restore_hidden_mentions(v, p_world_id) as x(r)
                       where r is not null), '{}');
    else
      return p_node;
  end case;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2 y 3 al guardar un bloque: traducir los "???", comprobar las menciones nuevas, limpiar
-- ---------------------------------------------------------------------------
create or replace function public.blocks_canonical_mentions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if new.content @? '$.** ? (@.type == "mention")' then
    -- DIA-04: quien no es GM solo menciona páginas que ve. Se comprueban las menciones con id
    -- que el bloque no tenía (una que ya estaba puede haberse ocultado después: se conserva).
    -- Sin usuario (el seed, tareas del servidor) no se comprueba.
    if (select auth.uid()) is not null and not (new.world_id = any (public.my_gm_world_ids())) then
      for v_id in
        select unnest(public.mentioned_page_ids(new.content))
        except
        select unnest(case when tg_op = 'UPDATE' then public.mentioned_page_ids(old.content)
                           else '{}'::uuid[] end)
      loop
        if public.visible_page_title(v_id, new.world_id) is null then
          raise exception 'Solo puedes mencionar páginas que ves' using errcode = '42501';
        end if;
      end loop;
    end if;
    new.content := public.canonical_mentions(public.restore_hidden_mentions(new.content, new.world_id));
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- get_page_blocks: los "???" con su ref, y el autor ve qué bloques de su entrada son privados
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
  -- solo para el GM (y no en "ver como"); el autor de una entrada del diario recibe la de sus
  -- bloques ("como la entrada" o privado):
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
  v_mine boolean;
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
  v_mine := not v_is_gm and public.is_my_journal_entry(p_page_id);

  return query
  select b.id, b.parent_block_id, b.type,
         -- F3.1: título actual o "???" en cada mención (el id de una página oculta no viaja)
         case when b.content @? '$.** ? (@.type == "mention")'
              then (public.resolve_block_mentions(b.content, b.world_id, b.id, '{}')).p_result
              else b.content end,
         b.props, b.position::text,
         public.known_by_active(b.world_id, v_page.campaign_id, v_page.playthrough_id,
                                b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id),
         case when v_is_gm or v_mine then b.visibility end,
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

revoke execute on function public.mention_ref(uuid, uuid, integer),
  public.mention_ids_in_order(jsonb),
  public.resolve_block_mentions(jsonb, uuid, uuid, jsonb),
  public.mention_ref_page(text, uuid),
  public.restore_hidden_mentions(jsonb, uuid)
  from public, anon, authenticated;

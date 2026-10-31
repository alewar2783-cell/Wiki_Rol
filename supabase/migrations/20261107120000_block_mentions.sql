-- F6.5: menciones a bloques y pedir información desde un "???" (NAV-09, REQ-01c, REQ-08).
--
-- 1. Una mención puede apuntar a un BLOQUE concreto de una página: {"page_id", "block_id"}, que
--    se lee "@Aldric › Trasfondo". Para quien no ve la página o el bloque, es "???" (S-02).
-- 2. Clic derecho (o mantener pulsado) sobre un "???" → "Solicitar información": la solicitud
--    se crea con la firma (ref) del "???", así el jugador nunca sabe adónde apunta (REQ-04) y
--    el GM ve el enlace real y el bloque desde donde se pidió (REQ-08).
--
-- Las firmas (F6.2) pasan a firmar "página" o "página#bloque".

-- ---------------------------------------------------------------------------
-- 1. Menciones a bloques
-- ---------------------------------------------------------------------------
-- La mención guarda solo ids: page_id y, si apunta a un bloque, block_id
create or replace function public.canonical_mentions(p_node jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_id text;
  v_block text;
begin
  case jsonb_typeof(p_node)
    when 'array' then
      return coalesce((select jsonb_agg(public.canonical_mentions(e) order by i)
                       from jsonb_array_elements(p_node) with ordinality as t(e, i)), '[]');
    when 'object' then
      if p_node ->> 'type' = 'mention' then
        v_id := p_node -> 'attrs' ->> 'page_id';
        v_block := p_node -> 'attrs' ->> 'block_id';
        if not public.is_uuid(v_id) then
          raise exception 'Mención sin página' using errcode = '22023';
        end if;
        return jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', lower(v_id))
          || case when public.is_uuid(v_block) then jsonb_build_object('block_id', lower(v_block)) else '{}' end);
      end if;
      return coalesce((select jsonb_object_agg(k, public.canonical_mentions(v))
                       from jsonb_each(p_node) as t(k, v)), '{}');
    else
      return p_node;
  end case;
end;
$$;

-- El destino de una mención: "página" o "página#bloque"
create function public.mention_key(p_attrs jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(p_attrs ->> 'page_id')
         || case when public.is_uuid(p_attrs ->> 'block_id') then '#' || lower(p_attrs ->> 'block_id') else '' end;
$$;

-- Los destinos de las menciones en el orden en que se recorre el JSON
create or replace function public.mention_ids_in_order(p_node jsonb)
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
        return array[public.mention_key(p_node -> 'attrs')];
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

-- La firma de la n-ésima mención a un destino dentro de un bloque
drop function public.mention_ref_page(text, uuid);
drop function public.mention_ref(uuid, uuid, integer);
create function public.mention_ref(p_block_id uuid, p_key text, p_occurrence integer)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p_block_id::text || ':' || left(encode(extensions.hmac(
           p_block_id::text || ':' || p_key || ':' || p_occurrence::text,
           (select key from public.mention_ref_key), 'sha256'), 'hex'), 32);
$$;

-- El destino que firma un ref ("página" o "página#bloque"), si quien pregunta ve el bloque de
-- donde salió (null si no)
create function public.mention_ref_target(p_ref text, p_world_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_block_id uuid;
  v_content jsonb;
  v_key text;
  v_seen jsonb := '{}';
  v_count integer;
begin
  if p_ref is null or p_ref !~* '^[0-9a-f-]{36}:[0-9a-f]{32}$' or not public.is_uuid(split_part(p_ref, ':', 1)) then
    return null;
  end if;
  v_block_id := split_part(p_ref, ':', 1)::uuid;
  select b.content into v_content
  from public.blocks b
  where b.id = v_block_id and (p_world_id is null or b.world_id = p_world_id)
    and (b.world_id = any (public.my_gm_world_ids())
         or (b.deleted_at is null and public.page_is_live(b.page_id)
             and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)));
  if v_content is null then
    return null;
  end if;
  foreach v_key in array public.mention_ids_in_order(v_content) loop
    continue when v_key is null or not public.is_uuid(split_part(v_key, '#', 1));
    v_count := coalesce((v_seen ->> v_key)::integer, 0) + 1;
    v_seen := v_seen || jsonb_build_object(v_key, v_count);
    if public.mention_ref(v_block_id, v_key, v_count) = p_ref then
      return v_key;
    end if;
  end loop;
  return null;
end;
$$;

-- Una mención como la ve quien lee: título (y bloque) si ve el destino; "???" con firma si no
create or replace function public.resolve_block_mentions(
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
  v_block text;
  v_target text;
  v_count integer;
  v_page record;
  v_label text;
  v_hidden boolean;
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
        v_block := case when public.is_uuid(p_node -> 'attrs' ->> 'block_id')
                        then lower(p_node -> 'attrs' ->> 'block_id') end;
        v_target := public.mention_key(p_node -> 'attrs');
        v_count := coalesce((p_seen ->> coalesce(v_target, ''))::integer, 0) + 1;
        p_seen := p_seen || jsonb_build_object(coalesce(v_target, ''), v_count);
        select p.id, p.title, p.icon, p.deleted_at is not null as trashed into v_page
        from public.pages p
        where public.is_uuid(v_id) and p.id = v_id::uuid
          and p.world_id = p_world_id
          and (public.acts_as_gm(p_world_id)
               or (p.deleted_at is null
                   and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)));
        -- NAV-09: si apunta a un bloque, también hay que verlo
        v_label := null;
        v_hidden := v_page.id is null;
        if not v_hidden and v_block is not null then
          select coalesce(nullif(left(public.block_plain_text(b.content, b.world_id), 60), ''), '…')
          into v_label
          from public.blocks b
          where b.id = v_block::uuid and b.page_id = v_page.id
            and (public.acts_as_gm(p_world_id)
                 or (b.deleted_at is null
                     and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)));
          v_hidden := v_label is null;
        end if;
        if v_hidden then
          p_result := jsonb_build_object('type', 'mention', 'attrs', jsonb_strip_nulls(jsonb_build_object(
            'hidden', true,
            'ref', case when public.is_uuid(v_id) then public.mention_ref(p_block_id, v_target, v_count) end)));
        else
          p_result := jsonb_build_object('type', 'mention', 'attrs', jsonb_strip_nulls(jsonb_build_object(
            'page_id', v_page.id, 'title', v_page.title, 'icon', v_page.icon,
            'block_id', v_block, 'block_label', v_label,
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

-- Los "???" con firma vuelven a su destino al guardar
create or replace function public.restore_hidden_mentions(p_node jsonb, p_world_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  case jsonb_typeof(p_node)
    when 'array' then
      return coalesce((select jsonb_agg(r order by i)
                       from jsonb_array_elements(p_node) with ordinality as t(e, i),
                            lateral public.restore_hidden_mentions(e, p_world_id) as x(r)
                       where r is not null), '[]');
    when 'object' then
      if p_node ->> 'type' = 'mention' then
        if public.is_uuid(p_node -> 'attrs' ->> 'page_id')
           or p_node -> 'attrs' -> 'hidden' is distinct from 'true'::jsonb then
          return p_node;
        end if;
        v_key := public.mention_ref_target(p_node -> 'attrs' ->> 'ref', p_world_id);
        if v_key is null then
          return null;
        end if;
        return jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', split_part(v_key, '#', 1))
          || case when strpos(v_key, '#') > 0 then jsonb_build_object('block_id', split_part(v_key, '#', 2)) else '{}' end);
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

-- Al guardar: DIA-04 también para las menciones a bloques (hay que ver el bloque)
create or replace function public.blocks_canonical_mentions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  if new.content @? '$.** ? (@.type == "mention")' then
    if (select auth.uid()) is not null and not (new.world_id = any (public.my_gm_world_ids())) then
      for v_key in
        select k from unnest(public.mention_ids_in_order(new.content)) as k
        where k is not null and public.is_uuid(split_part(k, '#', 1))
        except
        select k from unnest(case when tg_op = 'UPDATE' then public.mention_ids_in_order(old.content)
                                  else '{}'::text[] end) as k
      loop
        if public.visible_page_title(split_part(v_key, '#', 1)::uuid, new.world_id) is null
           or (strpos(v_key, '#') > 0 and not exists (
                 select 1 from public.blocks b
                 where public.is_uuid(split_part(v_key, '#', 2)) and b.id = split_part(v_key, '#', 2)::uuid
                   and b.page_id = split_part(v_key, '#', 1)::uuid and b.deleted_at is null
                   and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id))) then
          raise exception 'Solo puedes mencionar páginas que ves' using errcode = '42501';
        end if;
      end loop;
    end if;
    new.content := public.canonical_mentions(public.restore_hidden_mentions(new.content, new.world_id));
  end if;
  return new;
end;
$$;

-- Texto plano: una mención a un bloque que no se ve también es "???"
create or replace function public.rich_plain_text(p_node jsonb, p_world_id uuid, p_resolve boolean default true)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_block text;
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
          v_title := case when public.is_uuid(p_node -> 'attrs' ->> 'page_id') then
            public.visible_page_title((p_node -> 'attrs' ->> 'page_id')::uuid, p_world_id) end;
          v_block := p_node -> 'attrs' ->> 'block_id';
          if v_title is not null and public.is_uuid(v_block) and not exists (
               select 1 from public.blocks b
               where b.id = v_block::uuid and b.page_id = (p_node -> 'attrs' ->> 'page_id')::uuid
                 and (public.acts_as_gm(p_world_id)
                      or (b.deleted_at is null
                          and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)))) then
            v_title := null;
          end if;
          return coalesce(v_title, '???');
        else
          return public.rich_plain_text(p_node -> 'content', p_world_id, p_resolve);
      end case;
    else
      return '';
  end case;
end;
$$;

-- Los bloques de una página que se pueden mencionar (NAV-09): los que quien escribe ve, con
-- su texto; primero los títulos
create function public.find_page_blocks(p_page_id uuid, p_query text, p_limit integer default 8)
returns table (id uuid, type text, label text)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (select public.normalize_text(trim(coalesce(p_query, ''))) as nq),
  visible as (
    select b.id, b.type, b.position, left(public.block_plain_text(b.content, b.world_id), 80) as label
    from public.blocks b, public.pages p
    where b.page_id = p_page_id and p.id = b.page_id and b.deleted_at is null and p.deleted_at is null
      and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
      and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
  )
  select v.id, v.type, v.label
  from visible v, q
  where v.label <> '' and (q.nq = '' or public.text_match_score(q.nq, v.label) > 0)
  order by (v.type like 'heading%' or v.type in ('panel', 'toggle')) desc,
           public.text_match_score(q.nq, v.label) desc, v.position
  limit least(greatest(coalesce(p_limit, 8), 1), 30);
$$;

-- ---------------------------------------------------------------------------
-- 2. Pedir información desde un "???" (REQ-01c)
-- ---------------------------------------------------------------------------
create function public.create_knowledge_request_from_mention(
  p_ref text,
  p_message text,
  p_evidence_page_ids uuid[] default '{}'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_source public.blocks;
  v_key text;
  v_page uuid;
  v_target_block uuid;
  v_part uuid;
  v_message text := btrim(coalesce(p_message, ''));
  v_evidence uuid[] := coalesce(array(select distinct unnest(p_evidence_page_ids)), '{}');
  v_id uuid;
begin
  -- El bloque donde está el "???": lo tiene que ver quien pide (si no, "no encontrado")
  v_key := public.mention_ref_target(p_ref, null);
  select * into v_source from public.blocks
  where public.is_uuid(split_part(coalesce(p_ref, ''), ':', 1)) and id = split_part(p_ref, ':', 1)::uuid;
  if v_key is null or v_source.id is null or not (v_source.world_id = any (public.my_world_ids())) then
    raise exception 'mention not found' using errcode = 'P0002';
  end if;
  if v_source.world_id = any (public.my_gm_world_ids()) then
    raise exception 'Solo los jugadores piden información' using errcode = '42501';
  end if;
  v_part := public.my_active_participation(v_source.world_id);
  if v_part is null then
    raise exception 'no_active' using errcode = 'P0001', hint = 'Elige con qué personaje juegas.';
  end if;
  if char_length(v_message) not between 1 and 1000 then
    raise exception 'La solicitud necesita un motivo' using errcode = '22023';
  end if;
  if cardinality(v_evidence) > 5 or exists (
       select 1 from unnest(v_evidence) as e(id)
       where not public.is_my_journal_entry(e.id)
          or not exists (select 1 from public.pages p
                         where p.id = e.id and p.journal_participation_id = v_part)) then
    raise exception 'Las pruebas tienen que ser entradas de tu diario' using errcode = '22023';
  end if;
  v_page := split_part(v_key, '#', 1)::uuid;
  v_target_block := case when strpos(v_key, '#') > 0 then split_part(v_key, '#', 2)::uuid end;
  if not exists (select 1 from public.pages where id = v_page and world_id = v_source.world_id) then
    raise exception 'mention not found' using errcode = 'P0002';
  end if;

  -- Sin "ya lo pediste": diría si dos "???" son la misma página. Sí cuenta para el máximo.
  perform pg_advisory_xact_lock(hashtext('knowledge_requests:' || v_user::text || ':' || v_source.world_id::text));
  if (select count(*) from public.knowledge_requests r
      where r.requester_user_id = v_user and r.world_id = v_source.world_id and r.status = 'pending')
     >= public.max_pending_requests() then
    raise exception 'too_many' using errcode = 'P0001',
      hint = 'Tienes 5 solicitudes pendientes: espera a que el GM responda o retira alguna.';
  end if;

  insert into public.knowledge_requests (world_id, participation_id, requester_user_id, page_id,
                                         target_block_id, source_block_id, message, evidence_page_ids)
  values (v_source.world_id, v_part, v_user, v_page, v_target_block, v_source.id, v_message, v_evidence)
  returning id into v_id;
  return v_id;
end;
$$;

-- Mis solicitudes: la parte citada (el bloque donde estaba el "???" o el párrafo elegido) sale
-- si HOY la veo, aunque la página pedida no; el título de la página, solo si veo lo que pedí
create or replace function public.my_knowledge_requests(p_world_id uuid)
returns table (
  id uuid,
  status public.request_status,
  message text,
  gm_message text,
  created_at timestamptz,
  resolved_at timestamptz,
  participation_label text,
  page_id uuid,
  page_title text,
  source_snippet text,
  evidence jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.message, r.gm_message, r.created_at, r.resolved_at,
         c.name || ' · ' || pt.name,
         case when vp.id is not null then r.page_id end,
         vp.title,
         (select nullif(left(public.block_plain_text(b.content, b.world_id), 200), '')
          from public.blocks b
          where b.id = r.source_block_id and b.deleted_at is null and public.page_is_live(b.page_id)
            and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)),
         coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title) order by e.title)
                   from public.pages e
                   where e.id = any (r.evidence_page_ids) and e.deleted_at is null
                     and public.can_see(e.world_id, e.eff_visibility, e.eff_visible_to, e.owner_user_id)),
                  '[]')
  from public.knowledge_requests r
  join public.participations pa on pa.id = r.participation_id
  join public.characters c on c.id = pa.character_id
  join public.playthroughs pt on pt.id = pa.playthrough_id
  -- si se pidió desde un "???" a un bloque, también hay que ver ese bloque (si no, el título de
  -- la página diría dónde está el secreto)
  left join lateral (
    select p.id, p.title from public.pages p
    where p.id = r.page_id and p.deleted_at is null
      and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
      and (r.target_block_id is null or exists (
            select 1 from public.blocks tb
            where tb.id = r.target_block_id and tb.deleted_at is null
              and public.can_see(tb.world_id, tb.eff_visibility, tb.eff_visible_to, tb.eff_owner_user_id)))
  ) vp on true
  where r.world_id = p_world_id and r.requester_user_id = (select auth.uid())
  order by (r.status = 'pending') desc, r.created_at desc;
$$;

-- REQ-08: para el GM, el bloque desde donde se pidió (con su página real), aunque esté en otra
-- página que la pedida (el "???" estaba en otro sitio)
create function public.knowledge_request_source(p_request_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('page_id', p.id, 'page_title', p.title,
                            'text', left(public.block_plain_text(b.content, b.world_id), 300))
  from public.knowledge_requests r
  join public.blocks b on b.id = r.source_block_id
  join public.pages p on p.id = b.page_id
  where r.id = (public.gm_request(p_request_id)).id;
$$;

revoke all on function public.mention_key(jsonb), public.mention_ref(uuid, text, integer),
  public.mention_ref_target(text, uuid)
  from public, anon, authenticated;
revoke all on function public.find_page_blocks(uuid, text, integer),
  public.create_knowledge_request_from_mention(text, text, uuid[]),
  public.knowledge_request_source(uuid)
  from public, anon;
grant execute on function public.find_page_blocks(uuid, text, integer),
  public.create_knowledge_request_from_mention(text, text, uuid[]),
  public.knowledge_request_source(uuid)
  to authenticated;

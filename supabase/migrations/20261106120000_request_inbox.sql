-- F6.4: bandeja de solicitudes del GM (REQ-02, REQ-03, K-02).
--
-- El GM abre una solicitud y ve la página entera marcando lo que ESE personaje (la
-- participación que pidió) aún no ve. Elige revelar todo, solo algunas partes, o rechazar, y a
-- quién: solo a ese personaje (por defecto), a toda su partida o a algunos personajes de ella.
-- No hay permisos nuevos: revelar = añadir esas audiencias a la visibilidad de siempre.
--
-- Revelar una parte sin destapar lo de alrededor:
--   * para ver un bloque hay que ver todo lo que lo contiene (página, panel…): se revela también;
--   * lo que el GM NO marcó y heredaba la visibilidad de lo revelado ("como su contenedor") se
--     fija con la visibilidad que tenía antes, así sigue igual de oculto para todos.

-- ¿Ve esto una participación concreta? (no su jugador con todos sus personajes, PERMISSIONS §3.8)
create function public.participation_knows(
  p_participation_id uuid,
  p_eff_visibility public.visibility_level,
  p_eff_visible_to uuid[],
  p_owner_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_eff_visibility
    when 'all' then true
    when 'custom' then p_participation_id = any (p_eff_visible_to)
    when 'private' then p_owner_user_id is not distinct from (
      select c.player_user_id from public.participations pa
      join public.characters c on c.id = pa.character_id where pa.id = p_participation_id)
    else false
  end;
$$;

-- Añade audiencias a una visibilidad propia: oculto → revelado a ellas; revelado a otros → a
-- ellos y a estas; "como su contenedor" no cambia (lo que lo tapaba era el contenedor)
create function public.with_audience(
  p_visibility public.visibility_level,
  p_visible_to uuid[],
  p_audience uuid[],
  out visibility public.visibility_level,
  out visible_to uuid[]
)
language sql
immutable
set search_path = ''
as $$
  select case when p_visibility in ('gm', 'custom') then 'custom'::public.visibility_level
              else p_visibility end,
         case when p_visibility = 'gm' then p_audience
              when p_visibility = 'custom'
                then array(select distinct unnest(p_visible_to || p_audience))
              else p_visible_to end;
$$;

-- La solicitud, si quien llama es el GM de su mundo (si no, "no encontrada")
create function public.gm_request(p_request_id uuid)
returns public.knowledge_requests
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_request public.knowledge_requests;
begin
  select * into v_request from public.knowledge_requests where id = p_request_id;
  if v_request.id is null or not (v_request.world_id = any (public.my_gm_world_ids())) then
    raise exception 'request not found' using errcode = 'P0002';
  end if;
  return v_request;
end;
$$;

-- ---------------------------------------------------------------------------
-- La bandeja: todas las solicitudes del mundo (solo el GM)
-- ---------------------------------------------------------------------------
create function public.gm_knowledge_requests(p_world_id uuid)
returns table (
  id uuid,
  status public.request_status,
  message text,
  gm_message text,
  created_at timestamptz,
  resolved_at timestamptz,
  participation_label text,
  player_name text,
  page_id uuid,
  page_title text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.message, r.gm_message, r.created_at, r.resolved_at,
         c.name || ' · ' || pt.name, pr.display_name, p.id, p.title
  from public.knowledge_requests r
  join public.participations pa on pa.id = r.participation_id
  join public.characters c on c.id = pa.character_id
  join public.playthroughs pt on pt.id = pa.playthrough_id
  join public.pages p on p.id = r.page_id
  left join public.profiles pr on pr.id = r.requester_user_id
  where r.world_id = p_world_id and p_world_id = any (public.my_gm_world_ids())
  order by (r.status = 'pending') desc, r.created_at desc;
$$;

-- ---------------------------------------------------------------------------
-- Revisar una solicitud: la página entera, marcando lo que ese personaje aún no ve
-- ---------------------------------------------------------------------------
create function public.knowledge_request_review(p_request_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_request public.knowledge_requests := public.gm_request(p_request_id);
  v_part uuid := v_request.participation_id;
  v_page public.pages;
  v_result jsonb;
begin
  select * into v_page from public.pages where id = v_request.page_id;

  with recursive tree as (
    select b.id, b.parent_block_id, b.type, b.content, b.visibility, b.eff_visibility,
           b.eff_visible_to, b.eff_owner_user_id, array[b.position::text] as path, 0 as depth
    from public.blocks b
    where b.page_id = v_page.id and b.parent_block_id is null and b.deleted_at is null
    union all
    select b.id, b.parent_block_id, b.type, b.content, b.visibility, b.eff_visibility,
           b.eff_visible_to, b.eff_owner_user_id, t.path || b.position::text, t.depth + 1
    from public.blocks b join tree t on b.parent_block_id = t.id
    where b.deleted_at is null
  )
  select jsonb_build_object(
    'request', jsonb_build_object(
      'id', v_request.id,
      'status', v_request.status,
      'message', v_request.message,
      'gm_message', v_request.gm_message,
      'created_at', v_request.created_at,
      'resolved_at', v_request.resolved_at,
      'participation_id', v_part,
      'participation_label', (select c.name || ' · ' || pt.name from public.participations pa
                              join public.characters c on c.id = pa.character_id
                              join public.playthroughs pt on pt.id = pa.playthrough_id
                              where pa.id = v_part),
      'player_name', (select display_name from public.profiles where id = v_request.requester_user_id),
      'source_block_id', v_request.source_block_id,
      'target_block_id', v_request.target_block_id,
      'evidence', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title) order by e.title)
                            from public.pages e where e.id = any (v_request.evidence_page_ids)), '[]'),
      'revealed', v_request.revealed),
    'page', jsonb_build_object(
      'id', v_page.id, 'title', v_page.title, 'kind', v_page.kind,
      'deleted', v_page.deleted_at is not null,
      'known', public.participation_knows(v_part, v_page.eff_visibility, v_page.eff_visible_to,
                                          v_page.owner_user_id)),
    -- A quién se puede revelar (K-02): su partida y los personajes que la juegan
    'playthrough', (select jsonb_build_object('id', pt.id, 'name', pt.name)
                    from public.participations pa join public.playthroughs pt on pt.id = pa.playthrough_id
                    where pa.id = v_part),
    'participations', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', c.name) order by c.name), '[]')
                       from public.participations pa
                       join public.participations o on o.playthrough_id = pa.playthrough_id
                       join public.characters c on c.id = o.character_id
                       where pa.id = v_part),
    'blocks', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', t.id, 'parent_id', t.parent_block_id, 'type', t.type, 'depth', t.depth,
                 'text', left(public.block_plain_text(t.content, v_page.world_id), 200),
                 'own', t.visibility,
                 'known', public.participation_knows(v_part, t.eff_visibility, t.eff_visible_to,
                                                     t.eff_owner_user_id)) order by t.path)
               from tree t), '[]'),
    'properties', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', d.id, 'label', d.label, 'section', d.section,
                 'value', v.value,
                 'column', d.collection_id is not null,
                 -- una columna oculta de la colección se revela en la colección, no aquí
                 'revealable', d.collection_id is null
                   or public.participation_knows(v_part, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id),
                 'known', public.participation_knows(v_part, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
                   and (v.id is null or public.participation_knows(v_part, v.eff_visibility, v.eff_visible_to,
                                                                   v.eff_owner_user_id)))
                 order by d.collection_id nulls first, d.position)
               from public.property_definitions d
               left join public.page_property_values v on v.property_id = d.id and v.page_id = v_page.id
               where d.page_id = v_page.id
                  or (d.collection_id is not null and d.collection_id = v_page.collection_id)), '[]'),
    'images', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', i.id, 'label', i.label,
                 'known', public.participation_knows(v_part, i.eff_visibility, i.eff_visible_to, i.eff_owner_user_id))
                 order by i.position)
               from public.infobox_images i where i.page_id = v_page.id), '[]')
  ) into v_result;
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Fijar lo no elegido: los hijos "como su contenedor" que el GM no marcó conservan la
-- visibilidad que tenía el contenedor antes de revelarlo
-- ---------------------------------------------------------------------------
create function public.pin_unchosen(
  p_page_id uuid,
  p_parent_block_id uuid,
  p_visibility public.visibility_level,
  p_visible_to uuid[],
  p_part uuid,
  p_chosen uuid[]
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_visibility not in ('gm', 'custom') then
    return;
  end if;
  update public.blocks b
  set visibility = p_visibility, visible_to = case when p_visibility = 'custom' then p_visible_to else '{}' end
  where b.page_id = p_page_id and b.deleted_at is null and b.visibility = 'all'
    and b.parent_block_id is not distinct from p_parent_block_id
    and not (b.id = any (p_chosen))
    and not public.participation_knows(p_part, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id);
  if p_parent_block_id is null then
    -- lo que cuelga directamente de la página: propiedades sueltas, celdas y pestañas
    update public.property_definitions d
    set visibility = p_visibility, visible_to = case when p_visibility = 'custom' then p_visible_to else '{}' end
    where d.page_id = p_page_id and d.visibility = 'all' and not (d.id = any (p_chosen))
      and not public.participation_knows(p_part, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id);
    update public.page_property_values v
    set visibility = p_visibility, visible_to = case when p_visibility = 'custom' then p_visible_to else '{}' end
    from public.property_definitions d
    where v.page_id = p_page_id and d.id = v.property_id and d.collection_id is not null
      and v.visibility = 'all' and not (d.id = any (p_chosen))
      and not public.participation_knows(p_part, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id);
    update public.infobox_images i
    set visibility = p_visibility, visible_to = case when p_visibility = 'custom' then p_visible_to else '{}' end
    where i.page_id = p_page_id and i.visibility = 'all' and not (i.id = any (p_chosen))
      and not public.participation_knows(p_part, i.eff_visibility, i.eff_visible_to, i.eff_owner_user_id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Resolver: revelar (todo o una parte) a quien elija el GM, o rechazar
-- ---------------------------------------------------------------------------
create function public.resolve_knowledge_request(
  p_request_id uuid,
  p_approve boolean,
  p_gm_message text default null,
  -- lo que el GM marcó: bloques, propiedades (definición o columna) y pestañas de imagen
  p_block_ids uuid[] default '{}',
  p_property_ids uuid[] default '{}',
  p_image_ids uuid[] default '{}',
  -- a quién (K-02): la participación que pidió, su partida o personajes de esa partida
  p_audience uuid[] default null
)
returns public.request_status
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_request public.knowledge_requests := public.gm_request(p_request_id);
  v_part uuid := v_request.participation_id;
  v_playthrough uuid;
  v_audience uuid[];
  v_page public.pages;
  v_message text := nullif(btrim(coalesce(p_gm_message, '')), '');
  v_blocks uuid[];
  v_props uuid[] := coalesce(p_property_ids, '{}');
  v_images uuid[] := coalesce(p_image_ids, '{}');
  v_chosen uuid[];
  v_block record;
  v_new record;
  v_status public.request_status;
  v_unknown_left boolean;
begin
  if v_request.status <> 'pending' then
    raise exception 'already_resolved' using errcode = 'P0001', hint = 'Esta solicitud ya está resuelta.';
  end if;
  if char_length(v_message) > 1000 then
    raise exception 'El mensaje es demasiado largo' using errcode = '22023';
  end if;

  if not p_approve then
    update public.knowledge_requests
    set status = 'rejected', gm_message = v_message, resolved_by = (select auth.uid()), resolved_at = now()
    where id = v_request.id;
    return 'rejected';
  end if;

  -- A quién: por defecto, solo a quien lo pidió. Nunca fuera de su partida.
  select playthrough_id into v_playthrough from public.participations where id = v_part;
  v_audience := coalesce(array(select distinct unnest(p_audience)), '{}');
  if cardinality(v_audience) = 0 then
    v_audience := array[v_part];
  end if;
  if exists (select 1 from unnest(v_audience) as a(id)
             where a.id <> v_playthrough
               and not exists (select 1 from public.participations o
                               where o.id = a.id and o.playthrough_id = v_playthrough)) then
    raise exception 'Solo se revela a su partida o a personajes de ella' using errcode = '22023';
  end if;
  if not (v_part = any (public.expand_audiences(v_request.world_id, v_audience))) then
    raise exception 'La revelación tiene que incluir a quien lo pidió' using errcode = '22023';
  end if;

  select * into v_page from public.pages where id = v_request.page_id for update;

  -- Lo marcado tiene que ser de esa página y no conocido todavía; para ver un bloque hay que
  -- ver todo lo que lo contiene (se añaden sus contenedores ocultos)
  with recursive picked as (
    select b.id, b.parent_block_id from public.blocks b
    where b.id = any (coalesce(p_block_ids, '{}')) and b.page_id = v_page.id and b.deleted_at is null
    union
    select b.id, b.parent_block_id from public.blocks b join picked k on b.id = k.parent_block_id
    where not public.participation_knows(v_part, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
  )
  select coalesce(array_agg(distinct id), '{}') into v_blocks from picked;
  v_props := coalesce(array(
    select d.id from public.property_definitions d
    where d.id = any (v_props)
      and (d.page_id = v_page.id or (d.collection_id is not null and d.collection_id = v_page.collection_id))
      and (d.collection_id is null
           or public.participation_knows(v_part, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id))), '{}');
  v_images := coalesce(array(select i.id from public.infobox_images i
                             where i.id = any (v_images) and i.page_id = v_page.id), '{}');
  v_chosen := v_blocks || v_props || v_images;

  -- 1. La página, si no la ve (sin ella no vería nada de lo marcado). Revelar la página entera
  --    sin marcar nada también vale: es "revelar la página".
  if not public.participation_knows(v_part, v_page.eff_visibility, v_page.eff_visible_to, v_page.owner_user_id) then
    if v_page.visibility not in ('gm', 'custom') then
      raise exception 'Esta página no se puede revelar desde aquí' using errcode = '22023';
    end if;
    perform public.pin_unchosen(v_page.id, null, v_page.visibility, v_page.visible_to, v_part, v_chosen);
    select * into v_new from public.with_audience(v_page.visibility, v_page.visible_to, v_audience);
    update public.pages set visibility = v_new.visibility, visible_to = v_new.visible_to where id = v_page.id;
  elsif cardinality(v_chosen) = 0 then
    raise exception 'nothing_chosen' using errcode = 'P0001', hint = 'Marca qué revelar, o recházala.';
  end if;

  -- 2. Los bloques, de fuera hacia dentro
  for v_block in
    with recursive depth as (
      select b.id, b.visibility, b.visible_to, 0 as level from public.blocks b
      where b.page_id = v_page.id and b.parent_block_id is null and b.deleted_at is null
      union all
      select b.id, b.visibility, b.visible_to, d.level + 1 from public.blocks b join depth d on b.parent_block_id = d.id
      where b.deleted_at is null
    )
    select * from depth where id = any (v_blocks) order by level
  loop
    if v_block.visibility in ('gm', 'custom') then
      perform public.pin_unchosen(v_page.id, v_block.id, v_block.visibility, v_block.visible_to, v_part, v_chosen);
      select * into v_new from public.with_audience(v_block.visibility, v_block.visible_to, v_audience);
      update public.blocks set visibility = v_new.visibility, visible_to = v_new.visible_to,
                               updated_by = (select auth.uid())
      where id = v_block.id;
    end if;
  end loop;

  -- 3. Propiedades (la suelta y su valor; de una columna, solo el valor de esta página) y pestañas
  update public.property_definitions d
  set (visibility, visible_to) = (select w.visibility, w.visible_to
                                  from public.with_audience(d.visibility, d.visible_to, v_audience) as w)
  where d.id = any (v_props) and d.page_id = v_page.id and d.visibility in ('gm', 'custom');
  update public.page_property_values v
  set (visibility, visible_to) = (select w.visibility, w.visible_to
                                  from public.with_audience(v.visibility, v.visible_to, v_audience) as w)
  where v.page_id = v_page.id and v.property_id = any (v_props) and v.visibility in ('gm', 'custom');
  update public.infobox_images i
  set (visibility, visible_to) = (select w.visibility, w.visible_to
                                  from public.with_audience(i.visibility, i.visible_to, v_audience) as w)
  where i.id = any (v_images) and i.visibility in ('gm', 'custom');

  -- ¿Queda algo de la página que no vea? Entonces fue "en parte"
  select exists (
      select 1 from public.blocks b where b.page_id = v_page.id and b.deleted_at is null
        and not public.participation_knows(v_part, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id))
    or exists (
      select 1 from public.property_definitions d
      left join public.page_property_values v on v.property_id = d.id and v.page_id = v_page.id
      where (d.page_id = v_page.id or (d.collection_id is not null and d.collection_id = v_page.collection_id))
        and not (public.participation_knows(v_part, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
                 and (v.id is null or public.participation_knows(v_part, v.eff_visibility, v.eff_visible_to,
                                                                 v.eff_owner_user_id))))
    or exists (
      select 1 from public.infobox_images i where i.page_id = v_page.id
        and not public.participation_knows(v_part, i.eff_visibility, i.eff_visible_to, i.eff_owner_user_id))
  into v_unknown_left;
  v_status := case when v_unknown_left then 'partially_approved' else 'approved' end;

  update public.knowledge_requests
  set status = v_status, gm_message = v_message, resolved_by = (select auth.uid()), resolved_at = now(),
      revealed = jsonb_build_object('audience', to_jsonb(v_audience), 'blocks', to_jsonb(v_blocks),
                                    'properties', to_jsonb(v_props), 'images', to_jsonb(v_images))
  where id = v_request.id;
  return v_status;
end;
$$;

revoke all on function public.participation_knows(uuid, public.visibility_level, uuid[], uuid),
  public.with_audience(public.visibility_level, uuid[], uuid[]),
  public.gm_request(uuid),
  public.pin_unchosen(uuid, uuid, public.visibility_level, uuid[], uuid, uuid[])
  from public, anon, authenticated;
revoke all on function public.gm_knowledge_requests(uuid), public.knowledge_request_review(uuid),
  public.resolve_knowledge_request(uuid, boolean, text, uuid[], uuid[], uuid[], uuid[])
  from public, anon;
grant execute on function public.gm_knowledge_requests(uuid), public.knowledge_request_review(uuid),
  public.resolve_knowledge_request(uuid, boolean, text, uuid[], uuid[], uuid[], uuid[])
  to authenticated;

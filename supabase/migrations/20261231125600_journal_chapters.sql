-- Diario por capítulos: un capítulo es una sección del cuaderno y un día es un desplegable (o un
-- título con lo que le sigue) de primer nivel. Mover un día = pasar sus bloques a otra sección en
-- UNA sola transacción, conservando ids (y con ellos hijos, alias, firmas de «???», historial y
-- búsqueda). Las columnas no cambian: los diarios que ya existen siguen igual.

-- Cambia en un contenido las menciones que apuntaban a los bloques movidos (o a la sección vieja
-- entera, cuando pasa a ser un desplegable)
create function public.remap_journal_mentions(
  p_node jsonb,
  p_source uuid,
  p_target uuid,
  p_block_ids uuid[],
  p_day_block uuid
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_page text;
  v_block text;
begin
  case jsonb_typeof(p_node)
    when 'array' then
      return coalesce((select jsonb_agg(
                         public.remap_journal_mentions(e, p_source, p_target, p_block_ids, p_day_block)
                         order by i)
                       from jsonb_array_elements(p_node) with ordinality as t(e, i)), '[]');
    when 'object' then
      if p_node ->> 'type' = 'mention' then
        v_page := lower(p_node -> 'attrs' ->> 'page_id');
        v_block := lower(p_node -> 'attrs' ->> 'block_id');
        if v_page = p_source::text then
          if v_block is null and p_day_block is not null then
            return jsonb_set(p_node, '{attrs}', (p_node -> 'attrs')
              || jsonb_build_object('page_id', p_target, 'block_id', p_day_block));
          elsif v_block = any (p_block_ids::text[]) then
            return jsonb_set(p_node, '{attrs,page_id}', to_jsonb(p_target::text));
          end if;
        end if;
        return p_node;
      end if;
      return coalesce((select jsonb_object_agg(
                         k, public.remap_journal_mentions(v, p_source, p_target, p_block_ids, p_day_block))
                       from jsonb_each(p_node) as t(k, v)), '{}');
    else
      return p_node;
  end case;
end;
$$;

-- Mueve un día (sus bloques de primer nivel, con todo lo de dentro) a otra sección del MISMO
-- diario. Sin destino, crea una sección nueva («sacar del capítulo»). Con p_wrap_title, los
-- bloques quedan dentro de un desplegable nuevo con ese título (una sección suelta que era un día).
-- Las posiciones las calcula la app (claves fraccionarias).
-- DEFINER: cambia la página de bloques y las menciones que apuntaban a ellos, aunque estén en
-- páginas que el autor no puede editar. Solo lo llama el autor de las dos secciones.
create function public.move_journal_day(
  p_source_page_id uuid,
  p_block_ids uuid[],
  p_positions text[],
  p_target_page_id uuid default null,
  p_wrap_title text default null,
  p_wrap_position text default null,
  p_new_title text default null,
  p_trash_source boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := coalesce(p_block_ids, '{}');
  v_part uuid;
  v_world uuid;
  v_target uuid := p_target_page_id;
  v_wrap uuid;
  v_tree uuid[];
  v_live uuid[];
  v_day uuid;
  v_id uuid;
  v_row record;
begin
  if not coalesce(public.is_my_journal_entry(p_source_page_id), false) then
    raise exception 'Solo el autor mueve sus días' using errcode = '42501';
  end if;
  select journal_participation_id, world_id into v_part, v_world
  from public.pages where id = p_source_page_id for update;

  if v_target is null then
    v_target := public.create_journal_entry(v_part, p_new_title);
  else
    -- las dos secciones tienen que ser mías y del mismo diario (misma respuesta si no existe)
    if not coalesce(public.is_my_journal_entry(v_target), false) or not exists (
         select 1 from public.pages where id = v_target and journal_participation_id = v_part) then
      raise exception 'Solo el autor mueve sus días' using errcode = '42501';
    end if;
    perform 1 from public.pages where id = v_target for update;
  end if;

  if v_target = p_source_page_id
     or cardinality(v_ids) <> coalesce(cardinality(p_positions), 0)
     or cardinality(v_ids) <> (select count(distinct x) from unnest(v_ids) as x)
     or (cardinality(v_ids) = 0 and p_wrap_title is null) then
    raise exception 'Movimiento no válido' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_ids) as x(id)
    where not exists (
      select 1 from public.blocks b
      where b.id = x.id and b.page_id = p_source_page_id and b.parent_block_id is null
        and b.deleted_at is null)
  ) then
    raise exception 'El día cambió: vuelve a cargar el diario' using errcode = 'P0002';
  end if;

  -- Todo el árbol, también lo que está en la papelera: un hijo no puede quedar en otra página
  with recursive tree as (
    select b.id, 0 as depth from public.blocks b where b.id = any (v_ids)
    union all
    select b.id, t.depth + 1 from public.blocks b join tree t on b.parent_block_id = t.id
  )
  select coalesce(array_agg(tree.id order by tree.depth), '{}') into v_tree from tree;

  if p_wrap_title is not null then
    insert into public.blocks (world_id, page_id, type, content, position)
    values (v_world, v_target, 'toggle',
            jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
              jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
                jsonb_build_object('type', 'text', 'text', left(p_wrap_title, 200))))))),
            coalesce(p_wrap_position, 'a0'))
    returning id into v_wrap;
  end if;

  -- En UNA sola sentencia: la clave (padre, página) se comprueba al terminarla
  update public.blocks b
  set page_id = v_target,
      parent_block_id = case when b.id = any (v_ids) then v_wrap else b.parent_block_id end,
      position = case when b.id = any (v_ids) then p_positions[array_position(v_ids, b.id)]
                      else b.position end,
      updated_by = (select auth.uid())
  where b.id = any (v_tree);

  -- La visibilidad se hereda del padre y la página: se recalcula de arriba hacia abajo
  foreach v_id in array v_tree loop
    update public.blocks set visibility = visibility where id = v_id;
  end loop;

  -- Menciones, alias y solicitudes que apuntaban a lo movido (solo lo que sigue vivo)
  select coalesce(array_agg(b.id), '{}') into v_live
  from public.blocks b where b.id = any (v_tree) and b.deleted_at is null;
  v_day := case when p_wrap_title is not null then v_wrap end;

  update public.mention_aliases m
  set target = v_target::text || '#' || split_part(m.target, '#', 2)
  where split_part(m.target, '#', 1) = p_source_page_id::text
    and split_part(m.target, '#', 2) = any (v_live::text[]);
  if v_day is not null and p_trash_source then
    update public.mention_aliases m set target = v_target::text || '#' || v_day::text
    where m.target = p_source_page_id::text;
  end if;

  for v_row in
    select b.id, public.remap_journal_mentions(
             b.content, p_source_page_id, v_target, v_live,
             case when p_trash_source then v_day end) as content, b.content as old_content
    from public.blocks b
    where b.world_id = v_world
      and b.content @? '$.** ? (@.type == "mention")'
      and strpos(lower(b.content::text), p_source_page_id::text) > 0
  loop
    if v_row.content is distinct from v_row.old_content then
      update public.blocks set content = v_row.content where id = v_row.id;
    end if;
  end loop;

  update public.knowledge_requests set page_id = v_target
  where page_id = p_source_page_id and target_block_id = any (v_live);

  -- La sección que quedó vacía va a la papelera (el GM la recupera)
  if p_trash_source and not exists (
       select 1 from public.blocks b where b.page_id = p_source_page_id and b.deleted_at is null) then
    update public.knowledge_requests
    set evidence_page_ids = array_replace(evidence_page_ids, p_source_page_id, v_target)
    where p_source_page_id = any (evidence_page_ids);
    update public.pages set deleted_at = now() where id = p_source_page_id;
  end if;

  return jsonb_build_object('page_id', v_target, 'day_block_id', coalesce(v_wrap, v_ids[1]));
end;
$$;

revoke all on function public.remap_journal_mentions(jsonb, uuid, uuid, uuid[], uuid)
  from public, anon, authenticated;
revoke all on function public.move_journal_day(uuid, uuid[], text[], uuid, text, text, text, boolean)
  from public, anon;
grant execute on function public.move_journal_day(uuid, uuid[], text[], uuid, text, text, text, boolean)
  to authenticated;

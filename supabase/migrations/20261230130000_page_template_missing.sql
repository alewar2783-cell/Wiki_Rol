-- Plantillas de página, etapa 7 del plan (M2): «¿Dónde lo aplico?». Agregar a las páginas que ya salieron de una plantilla
-- los datos de la Infobox que les faltan, solo si el GM lo pide y después de ver a cuáles.
--
-- Solo SUMA datos (propiedades sueltas con su valor por defecto). Nunca cambia un texto, un bloque, un valor ni una
-- propiedad que ya esté. Lo agregado nace SIEMPRE «solo GM», aunque en la plantilla sea para todos: la página puede estar
-- revelada y los jugadores lo verían al instante. Todo queda en un lote del historial y se puede deshacer.
--
-- Seguridad: ver, agregar y deshacer responden 42501 a un jugador, a otro mundo y con un id que no existe.
--
-- Solo agrega cosas nuevas: la versión anterior de la aplicación funciona igual con esta migración puesta.
-- Volver atrás (lo ya agregado a las páginas se queda, oculto):
--   drop function public.get_template_fills(uuid), public.save_page_over_template_filling(uuid, uuid, uuid[]),
--     public.undo_template_missing(uuid), public.apply_template_missing(uuid, uuid[]), public.preview_template_missing(uuid, uuid), public.template_missing(uuid, jsonb);
--   alter table public.change_batches drop column template_id;

-- El lote sabe de qué plantilla fue, para ofrecer «Deshacer»
alter table public.change_batches
  add column template_id uuid references public.templates (id) on delete set null;
create index change_batches_template_idx on public.change_batches (template_id, created_at desc)
  where template_id is not null;

-- Qué propiedades de la lista le faltan a cada página de la plantilla. Un dato no falta si la página (o su colección, como
-- columna) ya tiene uno con la misma clave o con el mismo nombre, sin mirar mayúsculas ni acentos.
-- DEFINER: interna; quien la llama ya comprobó que es el GM.
create function public.template_missing(p_template_id uuid, p_properties jsonb)
returns table (page_id uuid, world_id uuid, title text, property jsonb, n bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.world_id, p.title, x.item, x.n
  from public.pages p
  cross join jsonb_array_elements(coalesce(p_properties, '[]')) with ordinality as x(item, n)
  where p.template_id = p_template_id and p.deleted_at is null and p.kind = 'page'
    and not exists (
      select 1 from public.property_definitions d
      where (d.page_id = p.id or (p.collection_id is not null and d.collection_id = p.collection_id))
        and (d.key = x.item ->> 'key'
             or lower(public.f_unaccent(btrim(d.label))) = lower(public.f_unaccent(btrim(x.item ->> 'label')))));
$$;

-- Vista previa: todas las páginas de la plantilla y qué ganaría cada una. Con `p_source_page_id` compara con esa página (el
-- borrador, o la que está por guardarse encima) en vez de con lo ya guardado: así se pregunta antes de guardar.
-- DEFINER: lee `pages.template_id`, que no se ve desde afuera.
create function public.preview_template_missing(p_template_id uuid, p_source_page_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.assert_page_template_gm(p_template_id);
  v_properties jsonb;
begin
  if p_source_page_id is null then
    select t.infobox -> 'properties' into v_properties from public.templates t where t.id = p_template_id;
  elsif exists (select 1 from public.pages p where p.id = p_source_page_id and p.world_id = v_world) then
    v_properties := public.page_template_content(p_source_page_id) #> '{infobox,properties}';
  else
    raise exception 'Solo el GM puede usar plantillas de su mundo' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'missing', coalesce(m.labels, '[]'))
                     order by p.title, p.id)
    from public.pages p
    left join (
      select f.page_id, jsonb_agg(f.property ->> 'label' order by f.n) as labels
      from public.template_missing(p_template_id, v_properties) f group by f.page_id
    ) m on m.page_id = p.id
    where p.template_id = p_template_id and p.deleted_at is null and p.kind = 'page'
      and p.id is distinct from p_source_page_id), '[]');
end;
$$;

-- Agregar lo que falta a las páginas elegidas. Lo que no sea una página de esta plantilla se saltea sin decirlo.
-- Devuelve { batchId, pages, fields }; sin nada que agregar, batchId es nulo y no queda ningún lote.
-- DEFINER: escribe en el historial y lee `pages.template_id`.
create function public.apply_template_missing(p_template_id uuid, p_page_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.assert_page_template_gm(p_template_id);
  v_headers text := current_setting('request.headers', true);
  v_batch uuid;
  v_row record;
  v_def uuid;
  v_page uuid;
  v_pages integer := 0;
  v_fields integer := 0;
begin
  if coalesce(cardinality(p_page_ids), 0) not between 1 and 1000 then
    raise exception 'Elegí entre 1 y 1000 páginas' using errcode = '22023';
  end if;
  perform 1 from public.templates t where t.id = p_template_id for update; -- dos clics seguidos no agregan dos veces

  insert into public.change_batches (world_id, actor_user_id, via, kind, label, template_id, created_at)
  select v_world, (select auth.uid()), 'web', 'system', left('Datos de la plantilla «' || t.name || '»', 200), t.id,
         clock_timestamp()
  from public.templates t where t.id = p_template_id
  returning id into v_batch;
  -- el trigger de auditoría lee el lote de la cabecera
  perform set_config('request.headers', json_build_object('x-batch-id', v_batch)::text, true);

  for v_row in
    select f.* from public.template_missing(
      p_template_id, (select t.infobox -> 'properties' from public.templates t where t.id = p_template_id)) f
    where f.page_id = any (p_page_ids)
    order by f.page_id, f.n
  loop
    -- al final de la Infobox, para no mover lo que ya está
    insert into public.property_definitions (world_id, page_id, key, label, type, config, section, position,
                                             visibility, visible_to)
    select v_row.world_id, v_row.page_id, v_row.property ->> 'key', v_row.property ->> 'label',
           (v_row.property ->> 'type')::public.property_type, coalesce(v_row.property -> 'config', '{}'),
           v_row.property ->> 'section',
           coalesce((select max(d.position) || 'V' from public.property_definitions d where d.page_id = v_row.page_id), 'a0'),
           'gm', '{}'
    on conflict (page_id, key) do nothing
    returning id into v_def;
    continue when v_def is null;
    if jsonb_typeof(v_row.property -> 'value') = 'object' then
      insert into public.page_property_values (world_id, page_id, property_id, value, visibility, visible_to)
      values (v_row.world_id, v_row.page_id, v_def, v_row.property -> 'value', 'gm', '{}');
    end if;
    v_fields := v_fields + 1;
    if v_page is distinct from v_row.page_id then
      v_pages := v_pages + 1;
      v_page := v_row.page_id;
    end if;
  end loop;

  perform set_config('request.headers', coalesce(v_headers, ''), true);
  if v_fields = 0 then
    delete from public.change_batches where id = v_batch;
    v_batch := null;
  end if;
  return jsonb_build_object('batchId', v_batch, 'pages', v_pages, 'fields', v_fields);
end;
$$;

-- Guardar la plantilla y agregar lo nuevo a las páginas elegidas, todo o nada: si algo falla, la plantilla y el borrador
-- quedan como estaban. Cada función comprueba los permisos por su cuenta.
create function public.save_page_over_template_filling(p_page_id uuid, p_template_id uuid, p_page_ids uuid[])
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform public.save_page_over_template(p_page_id, p_template_id);
  return public.apply_template_missing(p_template_id, p_page_ids);
end;
$$;

-- Deshacer un lote: quita lo que ese lote agregó y sigue como nació. Lo que el GM ya completó, renombró o reveló se queda.
-- Devuelve { removed, kept }.
-- DEFINER: lee el historial y borra aunque el lote sea de otro GM del mismo mundo.
create function public.undo_template_missing(p_batch_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch record;
  v_headers text := current_setting('request.headers', true);
  v_undo uuid;
  v_same uuid[];
  v_removed integer;
  v_left integer;
begin
  select b.id, b.world_id, b.label, b.template_id, b.reverted_by_batch_id into v_batch
  from public.change_batches b
  where b.id = p_batch_id and b.kind = 'system' and b.template_id is not null
    and b.world_id = any (public.my_gm_world_ids())
  for update;
  if v_batch.id is null then
    raise exception 'Solo el GM puede hacer esto' using errcode = '42501';
  end if;
  if v_batch.reverted_by_batch_id is not null then
    return jsonb_build_object('removed', 0, 'kept', 0);
  end if;

  -- igual que cuando nació: el mismo dato y, si tenía valor, el mismo valor (el orden en la Infobox no cuenta)
  select coalesce(array_agg(d.id), '{}') into v_same
  from public.audit_log a
  join public.property_definitions d on d.id::text = a.row_id
  where a.batch_id = p_batch_id and a.table_name = 'property_definitions' and a.op = 'insert'
    and row(d.label, d.type::text, d.config, d.section, d.visibility::text)
        is not distinct from
        row(a.new_row ->> 'label', a.new_row ->> 'type', a.new_row -> 'config', a.new_row ->> 'section', 'gm')
    and (select jsonb_agg(jsonb_build_array(v.value, v.visibility)) from public.page_property_values v
         where v.property_id = d.id)
        is not distinct from
        (select jsonb_agg(jsonb_build_array(o.new_row -> 'value', o.new_row -> 'visibility')) from public.audit_log o
         where o.batch_id = p_batch_id and o.table_name = 'page_property_values' and o.op = 'insert'
           and o.new_row ->> 'property_id' = d.id::text);
  select count(*) into v_left
  from public.audit_log a join public.property_definitions d on d.id::text = a.row_id
  where a.batch_id = p_batch_id and a.table_name = 'property_definitions' and a.op = 'insert'
    and not (d.id = any (v_same));

  insert into public.change_batches (world_id, actor_user_id, via, kind, label)
  values (v_batch.world_id, (select auth.uid()), 'restore', 'system', left('Deshecho: ' || v_batch.label, 200))
  returning id into v_undo;
  perform set_config('request.headers', json_build_object('x-batch-id', v_undo)::text, true);
  delete from public.property_definitions where id = any (v_same);
  get diagnostics v_removed = row_count;
  perform set_config('request.headers', coalesce(v_headers, ''), true);
  update public.change_batches set reverted_by_batch_id = v_undo where id = p_batch_id;
  return jsonb_build_object('removed', v_removed, 'kept', v_left);
end;
$$;

-- El último agregado de cada plantilla que todavía se puede deshacer.
-- DEFINER: `change_batches.template_id` no se lee desde afuera. A quien no es el GM, una lista vacía.
create function public.get_template_fills(p_world_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'templateId', b.template_id, 'batchId', b.id, 'at', b.created_at,
           'pages', (select count(distinct a.page_id) from public.audit_log a
                     where a.batch_id = b.id and a.table_name = 'property_definitions' and a.op = 'insert'))), '[]')
  from (
    select distinct on (c.template_id) c.id, c.template_id, c.created_at
    from public.change_batches c
    where c.world_id = p_world_id and c.world_id = any (public.my_gm_world_ids())
      and c.template_id is not null and c.kind = 'system' and c.reverted_by_batch_id is null
    order by c.template_id, c.created_at desc
  ) b;
$$;

revoke execute on function public.template_missing(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.preview_template_missing(uuid, uuid),
  public.apply_template_missing(uuid, uuid[]), public.undo_template_missing(uuid),
  public.save_page_over_template_filling(uuid, uuid, uuid[]), public.get_template_fills(uuid) from public, anon;
grant execute on function public.preview_template_missing(uuid, uuid),
  public.apply_template_missing(uuid, uuid[]), public.undo_template_missing(uuid),
  public.save_page_over_template_filling(uuid, uuid, uuid[]), public.get_template_fills(uuid) to authenticated;

comment on column public.change_batches.template_id is 'Lote de «agregar los datos que faltan»: de qué plantilla salió. Se deshace con undo_template_missing.';

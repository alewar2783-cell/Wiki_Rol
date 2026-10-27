-- F2.8: botón Guardar y puntos de guardado (ED-13b, AUDIT-02/04/08, ROLL-01).
--
-- Un punto de guardado es un lote (change_batches) de una página, con nombre opcional y una
-- FOTO de la página (bloques, Infobox y título). Al guardar:
--   - los autoguardados de esa página desde el punto anterior pasan a ser de este lote, y
--   - se compactan: una entrada por fila, con el primer "antes" y el último "después" (AUDIT-08).
-- Restaurar (GM) vuelve la página a una foto. Si había cambios sin guardar, antes se guarda un
-- punto "Antes de restaurar"; la restauración también es un punto: se puede deshacer.

alter table public.change_batches
  add column page_id uuid references public.pages (id) on delete cascade,
  add column snapshot jsonb;
create index change_batches_page_idx on public.change_batches (page_id, created_at desc);

-- La foto puede tener secretos: no se lee desde la app, solo a través de las funciones del GM
revoke select on public.change_batches from anon, authenticated;
grant select (id, world_id, actor_user_id, via, kind, label, playthrough_id, created_at,
              reverted_by_batch_id, page_id)
  on public.change_batches to authenticated;

-- En el historial, cada cambio sabe de qué página es
alter table public.audit_log add column page_id uuid;
create index audit_log_page_idx on public.audit_log (page_id, id) where page_id is not null;

update public.audit_log
set page_id = case
  when table_name = 'pages' then nullif(row_id, '')::uuid
  else nullif(coalesce(new_row ->> 'page_id', old_row ->> 'page_id'), '')::uuid
end
where table_name in ('pages', 'blocks', 'property_definitions', 'page_property_values', 'infobox_images');

-- El trigger de auditoría ahora también anota la página
create or replace function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_row_id text;
  v_world uuid;
  v_page uuid;
  v_actor uuid := (select auth.uid());
  v_batch uuid;
  v_via text := 'web';
  v_header text;
  v_existing bigint;
  v_key text;
begin
  -- Clave de la fila
  if tg_nargs = 0 then
    v_row_id := v_row ->> 'id';
  else
    v_row_id := '';
    foreach v_key in array tg_argv loop
      v_row_id := v_row_id || case when v_row_id = '' then '' else ':' end || coalesce(v_row ->> v_key, '');
    end loop;
  end if;

  -- Mundo (las tablas de contenido tienen world_id; en worlds es su propio id)
  v_world := case
    when tg_table_name = 'worlds' then (v_row ->> 'id')::uuid
    else nullif(v_row ->> 'world_id', '')::uuid
  end;
  -- Página (para el historial de cada página)
  v_page := case
    when tg_table_name = 'pages' then (v_row ->> 'id')::uuid
    else nullif(v_row ->> 'page_id', '')::uuid
  end;

  -- Lote: solo se acepta si existe y es del mismo usuario (la cabecera se puede falsificar)
  v_header := nullif(current_setting('request.headers', true), '')::json ->> 'x-batch-id';
  if v_header is not null and v_header ~ '^[0-9a-f-]{36}$' then
    select b.id, b.via into v_batch, v_via
    from public.change_batches b
    where b.id = v_header::uuid and b.actor_user_id is not distinct from v_actor;
    v_via := coalesce(v_via, 'web');
  end if;

  -- AUDIT-08: dentro de un mismo lote, varios cambios seguidos a la misma fila
  -- se juntan en una sola entrada (primer "antes", último "después").
  if tg_op = 'UPDATE' and v_batch is not null then
    select a.id into v_existing
    from public.audit_log a
    where a.batch_id = v_batch and a.table_name = tg_table_name and a.row_id = v_row_id
      and a.op in ('insert', 'update')
    order by a.id desc
    limit 1;
    if v_existing is not null then
      update public.audit_log set new_row = v_new, at = now() where id = v_existing;
      return null;
    end if;
  end if;

  insert into public.audit_log
    (world_id, page_id, batch_id, actor_user_id, via, table_name, row_id, op, old_row, new_row)
  values
    (v_world, v_page, v_batch, v_actor, v_via, tg_table_name, v_row_id, lower(tg_op), v_old, v_new);
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- La foto de una página: todo lo necesario para volver a dejarla igual
-- ---------------------------------------------------------------------------
create function public.page_snapshot(p_page_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with recursive tree as (
    -- bloques en orden: primero los contenedores, luego lo de dentro (para poder restaurarlos)
    select b.*, 0 as depth from public.blocks b
    where b.page_id = p_page_id and b.parent_block_id is null and b.deleted_at is null
    union all
    select b.*, t.depth + 1 from public.blocks b join tree t on b.parent_block_id = t.id
    where b.deleted_at is null
  )
  select jsonb_build_object(
    'title', (select title from public.pages where id = p_page_id),
    'blocks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'parent_block_id', t.parent_block_id, 'type', t.type, 'content', t.content,
        'props', t.props, 'position', t.position, 'visibility', t.visibility,
        'visible_to', to_jsonb(t.visible_to)) order by t.depth, t.position)
      from tree t), '[]'),
    'properties', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'key', d.key, 'label', d.label, 'type', d.type, 'config', d.config,
        'section', d.section, 'position', d.position, 'visibility', d.visibility,
        'visible_to', to_jsonb(d.visible_to)))
      from public.property_definitions d where d.page_id = p_page_id), '[]'),
    'values', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'property_id', v.property_id, 'value', v.value,
        'visibility', v.visibility, 'visible_to', to_jsonb(v.visible_to)))
      from public.page_property_values v where v.page_id = p_page_id), '[]'),
    'images', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'label', i.label, 'asset_id', i.asset_id, 'caption', i.caption,
        'position', i.position, 'visibility', i.visibility, 'visible_to', to_jsonb(i.visible_to)))
      from public.infobox_images i where i.page_id = p_page_id), '[]')
  );
$$;

-- ¿Hay cambios en la página desde el último punto de guardado?
create function public.page_has_unsaved_changes(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.audit_log a
    join public.pages p on p.id = p_page_id
    where a.page_id = p_page_id and a.batch_id is null
      and p.world_id = any (public.my_gm_world_ids())
  );
$$;

create function public.assert_page_gm(p_page_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select world_id into v_world from public.pages where id = p_page_id;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede hacer esto' using errcode = '42501';
  end if;
  return v_world;
end;
$$;

-- ---------------------------------------------------------------------------
-- Guardar: crea el punto, le asigna los cambios sueltos de la página y los compacta
-- ---------------------------------------------------------------------------
create function public.create_save_point(
  p_page_id uuid,
  p_label text default null,
  p_kind text default 'checkpoint'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.assert_page_gm(p_page_id);
  v_batch uuid;
begin
  if p_kind not in ('checkpoint', 'restore') then
    raise exception 'Tipo de punto no permitido' using errcode = '22023';
  end if;
  insert into public.change_batches (world_id, page_id, actor_user_id, via, kind, label, snapshot, created_at)
  values (v_world, p_page_id, (select auth.uid()),
          case when p_kind = 'restore' then 'restore' else 'web' end,
          p_kind, nullif(btrim(coalesce(p_label, '')), ''), public.page_snapshot(p_page_id), clock_timestamp())
  returning id into v_batch;

  update public.audit_log set batch_id = v_batch
  where page_id = p_page_id and batch_id is null;

  -- AUDIT-08: una entrada por fila (primer "antes", último "después")
  with grouped as (
    select table_name, row_id, min(id) as first_id, max(id) as last_id
    from public.audit_log
    where batch_id = v_batch
    group by table_name, row_id
    having count(*) > 1
  ),
  merged as (
    update public.audit_log a
    set new_row = l.new_row,
        at = l.at,
        op = case when f.op = 'insert' then 'insert' when l.op = 'delete' then 'delete' else 'update' end
    from grouped g
    join public.audit_log f on f.id = g.first_id
    join public.audit_log l on l.id = g.last_id
    where a.id = g.first_id
    returning a.id
  )
  delete from public.audit_log a
  using grouped g
  where a.batch_id = v_batch and a.table_name = g.table_name and a.row_id = g.row_id
    and a.id <> g.first_id;

  -- Algo que se creó y se borró antes de guardar no cuenta como cambio
  -- (los bloques van a la papelera: borrar es poner deleted_at), ni lo que volvió a quedar igual
  delete from public.audit_log
  where batch_id = v_batch
    and ((op = 'insert' and (new_row is null or new_row ->> 'deleted_at' is not null))
         or (op = 'update' and old_row - 'updated_at' = new_row - 'updated_at'));

  return v_batch;
end;
$$;

-- ---------------------------------------------------------------------------
-- Historial de la página: los puntos de guardado con sus cambios (antes / después)
-- ---------------------------------------------------------------------------
create function public.get_page_history(p_page_id uuid, p_limit integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_page_gm(p_page_id);
  return coalesce((
    select jsonb_agg(item order by created_at desc)
    from (
      select b.created_at, jsonb_build_object(
        'id', b.id,
        'label', b.label,
        'kind', b.kind,
        'created_at', b.created_at,
        'actor', (select display_name from public.profiles where id = b.actor_user_id),
        'changes', coalesce((
          select jsonb_agg(jsonb_build_object(
            'table', a.table_name, 'op', a.op, 'row_id', a.row_id,
            'old', a.old_row, 'new', a.new_row,
            -- para los valores de la Infobox: de qué propiedad son (nombre, tipo y opciones)
            'property', (select jsonb_build_object('label', d.label, 'type', d.type, 'config', d.config)
                         from public.property_definitions d
                         where a.table_name = 'page_property_values'
                           and d.id = (coalesce(a.new_row, a.old_row) ->> 'property_id')::uuid))
            order by a.id)
          from public.audit_log a where a.batch_id = b.id), '[]')
      ) as item
      from public.change_batches b
      where b.page_id = p_page_id and b.kind in ('checkpoint', 'restore')
      order by b.created_at desc
      limit greatest(1, least(p_limit, 100))
    ) as rows
  ), '[]');
end;
$$;

-- ---------------------------------------------------------------------------
-- Restaurar (GM): dejar la página como en un punto de guardado (ROLL-01)
-- ---------------------------------------------------------------------------
create function public.restore_save_point(p_batch_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch record;
  v_snap jsonb;
  v_restore uuid;
  v_headers text := current_setting('request.headers', true);
  v_item jsonb;
  v_before uuid;
begin
  select id, page_id, label, created_at, snapshot into v_batch
  from public.change_batches where id = p_batch_id and page_id is not null;
  if v_batch.id is null then
    raise exception 'Ese punto de guardado no existe' using errcode = 'P0002';
  end if;
  perform public.assert_page_gm(v_batch.page_id);
  v_snap := v_batch.snapshot;

  -- Volver al último punto sin nada pendiente: la página ya está así, no hay nada que hacer
  if not public.page_has_unsaved_changes(v_batch.page_id) and p_batch_id = (
    select id from public.change_batches
    where page_id = v_batch.page_id and kind in ('checkpoint', 'restore')
    order by created_at desc limit 1
  ) then
    return p_batch_id;
  end if;

  -- Lo que hubiera sin guardar no se pierde: queda en un punto "Antes de restaurar"
  -- (si al compactar no queda nada, p. ej. algo que se movió y se volvió a dejar igual, no se guarda)
  if public.page_has_unsaved_changes(v_batch.page_id) then
    v_before := public.create_save_point(v_batch.page_id, 'Antes de restaurar');
    delete from public.change_batches b
    where b.id = v_before and not exists (select 1 from public.audit_log a where a.batch_id = v_before);
  end if;

  -- Los cambios de la restauración van a su propio lote (el trigger lo lee de la cabecera)
  insert into public.change_batches (world_id, page_id, actor_user_id, via, kind, label, created_at)
  select world_id, v_batch.page_id, (select auth.uid()), 'restore', 'restore',
         'Restaurado: ' || coalesce(v_batch.label, to_char(v_batch.created_at, 'DD/MM HH24:MI')),
         clock_timestamp()
  from public.pages where id = v_batch.page_id
  returning id into v_restore;
  perform set_config('request.headers', json_build_object('x-batch-id', v_restore)::text, true);

  update public.pages set title = v_snap ->> 'title'
  where id = v_batch.page_id and title is distinct from v_snap ->> 'title';

  -- Bloques: los que no están en la foto, a la papelera; los de la foto, como estaban
  update public.blocks set deleted_at = now()
  where page_id = v_batch.page_id and deleted_at is null
    and id not in (select (x ->> 'id')::uuid from jsonb_array_elements(v_snap -> 'blocks') x);
  for v_item in select * from jsonb_array_elements(v_snap -> 'blocks') loop
    insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, props, position,
                               visibility, visible_to)
    select (v_item ->> 'id')::uuid, p.world_id, v_batch.page_id,
           (v_item ->> 'parent_block_id')::uuid, v_item ->> 'type', v_item -> 'content',
           v_item -> 'props', v_item ->> 'position',
           (v_item ->> 'visibility')::public.visibility_level,
           array(select jsonb_array_elements_text(v_item -> 'visible_to'))::uuid[]
    from public.pages p where p.id = v_batch.page_id
    on conflict (id) do update set
      parent_block_id = excluded.parent_block_id, type = excluded.type, content = excluded.content,
      props = excluded.props, position = excluded.position, visibility = excluded.visibility,
      visible_to = excluded.visible_to, deleted_at = null;
  end loop;

  -- Infobox: lo que no está en la foto se quita; lo de la foto vuelve como estaba
  delete from public.page_property_values
  where page_id = v_batch.page_id
    and id not in (select (x ->> 'id')::uuid from jsonb_array_elements(v_snap -> 'values') x);
  delete from public.property_definitions
  where page_id = v_batch.page_id
    and id not in (select (x ->> 'id')::uuid from jsonb_array_elements(v_snap -> 'properties') x);
  delete from public.infobox_images
  where page_id = v_batch.page_id
    and id not in (select (x ->> 'id')::uuid from jsonb_array_elements(v_snap -> 'images') x);

  for v_item in select * from jsonb_array_elements(v_snap -> 'properties') loop
    insert into public.property_definitions (id, world_id, page_id, key, label, type, config, section,
                                             position, visibility, visible_to)
    select (v_item ->> 'id')::uuid, p.world_id, v_batch.page_id, v_item ->> 'key', v_item ->> 'label',
           (v_item ->> 'type')::public.property_type, v_item -> 'config', v_item ->> 'section',
           v_item ->> 'position', (v_item ->> 'visibility')::public.visibility_level,
           array(select jsonb_array_elements_text(v_item -> 'visible_to'))::uuid[]
    from public.pages p where p.id = v_batch.page_id
    on conflict (id) do update set
      key = excluded.key, label = excluded.label, type = excluded.type, config = excluded.config,
      section = excluded.section, position = excluded.position, visibility = excluded.visibility,
      visible_to = excluded.visible_to;
  end loop;
  for v_item in select * from jsonb_array_elements(v_snap -> 'values') loop
    insert into public.page_property_values (id, world_id, page_id, property_id, value, visibility, visible_to)
    select (v_item ->> 'id')::uuid, p.world_id, v_batch.page_id, (v_item ->> 'property_id')::uuid,
           v_item -> 'value', (v_item ->> 'visibility')::public.visibility_level,
           array(select jsonb_array_elements_text(v_item -> 'visible_to'))::uuid[]
    from public.pages p where p.id = v_batch.page_id
    on conflict (id) do update set
      value = excluded.value, visibility = excluded.visibility, visible_to = excluded.visible_to;
  end loop;
  for v_item in select * from jsonb_array_elements(v_snap -> 'images') loop
    insert into public.infobox_images (id, world_id, page_id, label, asset_id, caption, position,
                                       visibility, visible_to)
    select (v_item ->> 'id')::uuid, p.world_id, v_batch.page_id, v_item ->> 'label',
           (v_item ->> 'asset_id')::uuid, v_item ->> 'caption', v_item ->> 'position',
           (v_item ->> 'visibility')::public.visibility_level,
           array(select jsonb_array_elements_text(v_item -> 'visible_to'))::uuid[]
    from public.pages p where p.id = v_batch.page_id
    on conflict (id) do update set
      label = excluded.label, asset_id = excluded.asset_id, caption = excluded.caption,
      position = excluded.position, visibility = excluded.visibility, visible_to = excluded.visible_to;
  end loop;

  -- La restauración queda como un punto más (con su foto): se puede deshacer
  perform set_config('request.headers', coalesce(v_headers, ''), true);
  update public.change_batches set snapshot = public.page_snapshot(v_batch.page_id)
  where id = v_restore;
  update public.change_batches set reverted_by_batch_id = v_restore where id = p_batch_id;
  return v_restore;
end;
$$;

revoke execute on function public.page_snapshot(uuid), public.page_has_unsaved_changes(uuid),
  public.assert_page_gm(uuid), public.create_save_point(uuid, text, text),
  public.get_page_history(uuid, integer), public.restore_save_point(uuid)
  from public, anon;
grant execute on function public.page_has_unsaved_changes(uuid),
  public.create_save_point(uuid, text, text), public.get_page_history(uuid, integer),
  public.restore_save_point(uuid)
  to authenticated;

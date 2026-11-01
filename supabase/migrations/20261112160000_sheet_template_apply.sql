-- Fichas modulares: guardar un molde no cambia ninguna ficha. El GM mira una vista previa y decide
-- a qué fichas aplicarlo; vista previa y aplicación leen el mismo plan (sheet_template_plan).

create function public.assert_sheet_template_gm(p_template_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select world_id into v_world from public.sheet_templates where id = p_template_id;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM cambia los moldes' using errcode = '42501';
  end if;
  return v_world;
end;
$$;

create function public.create_sheet_template(p_world_id uuid, p_name text, p_from_template uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_definition jsonb := public.sheet_preset_definition('blank');
  v_id uuid;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM crea moldes' using errcode = '42501';
  end if;
  if p_from_template is not null then
    select definition into v_definition from public.sheet_templates
    where id = p_from_template and world_id = p_world_id;
    if v_definition is null then
      raise exception 'Ese molde no es de este mundo' using errcode = '22023';
    end if;
  end if;
  insert into public.sheet_templates (world_id, name, definition)
  values (p_world_id, btrim(p_name), v_definition)
  returning id into v_id;
  return v_id;
end;
$$;

-- Devuelve la versión del molde: sube solo si algo cambió.
create function public.save_sheet_template(p_template_id uuid, p_name text, p_definition jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_template public.sheet_templates;
begin
  perform public.assert_sheet_template_gm(p_template_id);
  if not public.sheet_definition_is_valid(p_definition) then
    raise exception 'El molde no es válido' using errcode = '22023';
  end if;
  -- Para cambiar el tipo de un campo se agrega otro: los valores guardados son de ese tipo
  if exists (
    select 1
    from jsonb_array_elements(p_definition -> 'modules') as m,
         jsonb_array_elements(m.value -> 'fields') as f
    join public.sheet_fields sf on sf.key = f.value ->> 'key' and sf.origin = 'template'
    join public.character_sheets s on s.id = sf.sheet_id and s.template_id = p_template_id
    where sf.kind::text <> f.value ->> 'kind'
  ) then
    raise exception 'kind_conflict' using errcode = 'P0001',
      hint = 'Un campo que ya está en las fichas no puede cambiar de tipo.';
  end if;
  update public.sheet_templates t
  set name = btrim(p_name), definition = p_definition, version = t.version + 1, updated_at = now()
  where t.id = p_template_id and (t.name is distinct from btrim(p_name) or t.definition is distinct from p_definition);
  select * into v_template from public.sheet_templates where id = p_template_id;
  return v_template.version;
end;
$$;

create function public.delete_sheet_template(p_template_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.assert_sheet_template_gm(p_template_id);
begin
  if exists (select 1 from public.worlds w where w.id = v_world and w.default_sheet_template_id = p_template_id) then
    raise exception 'El molde predeterminado no se puede borrar' using errcode = '22023';
  end if;
  -- Las fichas conservan lo que ya tienen (template_id queda nulo)
  delete from public.sheet_templates where id = p_template_id;
end;
$$;

create function public.set_default_sheet_template(p_world_id uuid, p_template_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM cambia los moldes' using errcode = '42501';
  end if;
  if not exists (select 1 from public.sheet_templates t where t.id = p_template_id and t.world_id = p_world_id) then
    raise exception 'Ese molde no es de este mundo' using errcode = '22023';
  end if;
  update public.worlds set default_sheet_template_id = p_template_id where id = p_world_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- El plan: qué le pasaría a cada módulo y campo de una ficha con esta definición
-- ---------------------------------------------------------------------------
-- action: add, update, restore, archive, keep (nada que contar, solo su lugar) y, para campos,
-- conflict (la clave ya la usa un campo propio).
create function public.sheet_template_plan(p_definition jsonb, p_sheet_id uuid)
returns table (scope text, action text, key text, module_key text, body jsonb, "position" text)
language sql
stable
security definer
set search_path = ''
as $$
  with wanted_modules as (
    select m.value as body, m.ordinality, m.value ->> 'key' as key
    from jsonb_array_elements(p_definition -> 'modules') with ordinality as m
    where coalesce((m.value ->> 'enabled')::boolean, true)
  ), wanted_fields as (
    select f.value as body, f.ordinality, f.value ->> 'key' as key, wm.key as module_key
    from wanted_modules wm, jsonb_array_elements(wm.body -> 'fields') with ordinality as f
  ), current_modules as (
    select * from public.sheet_modules sm where sm.sheet_id = p_sheet_id
  ), current_fields as (
    select sf.*, sm.key as module_key
    from public.sheet_fields sf join public.sheet_modules sm on sm.id = sf.module_id
    where sf.sheet_id = p_sheet_id
  )
  select 'module', case
           when c.id is null then 'add'
           when c.archived_at is not null then 'restore'
           when c.label is distinct from w.body ->> 'label'
                or c."group" is distinct from w.body ->> 'group'
                or c.hud is distinct from coalesce((w.body ->> 'hud')::boolean, false) then 'update'
           else 'keep'
         end, w.key, null, w.body, public.sheet_position(w.ordinality)
  from wanted_modules w left join current_modules c on c.key = w.key
  union all
  -- Un módulo que ya no está se oculta, salvo que tenga campos propios: esos no se tocan
  select 'module', 'archive', c.key, null, null, null
  from current_modules c
  where c.archived_at is null
    and not exists (select 1 from wanted_modules w where w.key = c.key)
    and not exists (select 1 from current_fields f
                    where f.module_id = c.id and f.origin = 'player' and f.archived_at is null)
  union all
  select 'field', case
           when c.id is null then 'add'
           when c.origin = 'player' then 'conflict'
           when c.archived_at is not null then 'restore'
           when c.label is distinct from w.body ->> 'label'
                or c.config is distinct from coalesce(w.body -> 'config', '{}')
                or c.formula is distinct from w.body ->> 'formula'
                or c.module_key is distinct from w.module_key then 'update'
           else 'keep'
         end, w.key, w.module_key, w.body, public.sheet_position(w.ordinality)
  from wanted_fields w left join current_fields c on c.key = w.key
  union all
  select 'field', 'archive', c.key, c.module_key, null, null
  from current_fields c
  where c.origin = 'template' and c.archived_at is null
    and not exists (select 1 from wanted_fields w where w.key = c.key);
$$;

create function public.preview_sheet_template_apply(p_template_id uuid, p_sheet_ids uuid[])
returns table (sheet_id uuid, added text[], updated text[], archived text[], restored text[], conflicts text[])
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_definition jsonb;
begin
  perform public.assert_sheet_template_gm(p_template_id);
  select definition into v_definition from public.sheet_templates where id = p_template_id;
  return query
    select s.id,
           array(select p.key from public.sheet_template_plan(v_definition, s.id) p
                 where p.scope = 'field' and p.action in ('add', 'conflict') order by p.key),
           array(select p.key from public.sheet_template_plan(v_definition, s.id) p
                 where p.scope = 'field' and p.action = 'update' order by p.key),
           array(select p.key from public.sheet_template_plan(v_definition, s.id) p
                 where p.scope = 'field' and p.action = 'archive' order by p.key),
           array(select p.key from public.sheet_template_plan(v_definition, s.id) p
                 where p.scope = 'field' and p.action = 'restore' order by p.key),
           array(select p.key from public.sheet_template_plan(v_definition, s.id) p
                 where p.scope = 'field' and p.action = 'conflict' order by p.key)
    from public.character_sheets s
    where s.id = any (p_sheet_ids) and s.template_id = p_template_id;
end;
$$;

-- Aplica el molde a esas fichas (solo a las de ese molde): en esta misma transacción y en un mismo
-- lote del historial. Devuelve cuántas fichas se actualizaron.
create function public.apply_sheet_template(p_template_id uuid, p_sheet_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.assert_sheet_template_gm(p_template_id);
  v_template public.sheet_templates;
  v_headers text := current_setting('request.headers', true);
  v_batch uuid;
  v_sheet public.character_sheets;
  v_step record;
  v_key text;
  v_count integer := 0;
begin
  select * into v_template from public.sheet_templates where id = p_template_id;
  insert into public.change_batches (world_id, actor_user_id, via, kind, label)
  values (v_world, (select auth.uid()), 'web', 'system', 'Molde aplicado: ' || v_template.name)
  returning id into v_batch;
  perform set_config('request.headers', json_build_object('x-batch-id', v_batch)::text, true);

  for v_sheet in
    select * from public.character_sheets s where s.id = any (p_sheet_ids) and s.template_id = p_template_id
  loop
    -- Primero los módulos: los campos nuevos necesitan el suyo
    for v_step in
      select * from public.sheet_template_plan(v_template.definition, v_sheet.id) p where p.scope = 'module'
    loop
      if v_step.action = 'add' then
        insert into public.sheet_modules (world_id, sheet_id, page_id, key, label, "group", hud, is_public, position)
        values (v_sheet.world_id, v_sheet.id, v_sheet.page_id, v_step.key, v_step.body ->> 'label',
                v_step.body ->> 'group', coalesce((v_step.body ->> 'hud')::boolean, false),
                coalesce((v_step.body ->> 'public')::boolean, false), v_step.position);
      elsif v_step.action = 'archive' then
        update public.sheet_modules set archived_at = now(), updated_at = now()
        where sheet_id = v_sheet.id and key = v_step.key;
      else
        -- Lo público ya lo decidió el GM en cada ficha: no se toca
        update public.sheet_modules
        set label = v_step.body ->> 'label', "group" = v_step.body ->> 'group',
            hud = coalesce((v_step.body ->> 'hud')::boolean, false), position = v_step.position,
            archived_at = null, updated_at = now()
        where sheet_id = v_sheet.id and key = v_step.key
          and (archived_at is not null or v_step.action = 'update' or position is distinct from v_step.position);
      end if;
    end loop;

    for v_step in
      select * from public.sheet_template_plan(v_template.definition, v_sheet.id) p where p.scope = 'field'
    loop
      if v_step.action = 'archive' then
        update public.sheet_fields set archived_at = now(), updated_at = now()
        where sheet_id = v_sheet.id and key = v_step.key;
        continue;
      end if;
      if v_step.action = 'conflict' then
        -- El campo propio deja libre la clave
        v_key := left(v_step.key, 33) || '_propio';
        while exists (select 1 from public.sheet_fields f where f.sheet_id = v_sheet.id and f.key = v_key) loop
          v_key := left(v_key, 35) || '_' || left(gen_random_uuid()::text, 4);
        end loop;
        update public.sheet_fields set key = v_key, updated_at = now()
        where sheet_id = v_sheet.id and key = v_step.key;
      end if;
      if v_step.action in ('add', 'conflict') then
        insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value,
                                         formula, is_hidden, position)
        select v_sheet.world_id, v_sheet.id, v_sheet.page_id, m.id, v_step.key, v_step.body ->> 'label',
               (v_step.body ->> 'kind')::public.sheet_field_kind, coalesce(v_step.body -> 'config', '{}'),
               coalesce(v_step.body -> 'default', '{}'), v_step.body ->> 'formula',
               coalesce((v_step.body ->> 'hidden')::boolean, false), v_step.position
        from public.sheet_modules m where m.sheet_id = v_sheet.id and m.key = v_step.module_key;
      else
        -- El valor, la corrección y lo oculto de cada ficha se conservan
        update public.sheet_fields f
        set label = v_step.body ->> 'label', config = coalesce(v_step.body -> 'config', '{}'),
            formula = v_step.body ->> 'formula', position = v_step.position, archived_at = null,
            module_id = (select m.id from public.sheet_modules m
                         where m.sheet_id = v_sheet.id and m.key = v_step.module_key),
            updated_at = now()
        where f.sheet_id = v_sheet.id and f.key = v_step.key
          and (v_step.action <> 'keep' or f.position is distinct from v_step.position);
      end if;
    end loop;

    update public.character_sheets set applied_version = v_template.version, updated_at = now()
    where id = v_sheet.id;
    perform public.sheet_notify(v_sheet.id);
    v_count := v_count + 1;
  end loop;

  perform set_config('request.headers', coalesce(v_headers, ''), true);
  return v_count;
end;
$$;

revoke all on function public.assert_sheet_template_gm(uuid), public.sheet_template_plan(jsonb, uuid)
  from public, anon, authenticated;
revoke all on function public.create_sheet_template(uuid, text, uuid), public.save_sheet_template(uuid, text, jsonb),
  public.delete_sheet_template(uuid), public.set_default_sheet_template(uuid, uuid),
  public.preview_sheet_template_apply(uuid, uuid[]), public.apply_sheet_template(uuid, uuid[]) from public, anon;
grant execute on function public.create_sheet_template(uuid, text, uuid), public.save_sheet_template(uuid, text, jsonb),
  public.delete_sheet_template(uuid), public.set_default_sheet_template(uuid, uuid),
  public.preview_sheet_template_apply(uuid, uuid[]), public.apply_sheet_template(uuid, uuid[]) to authenticated;

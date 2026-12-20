-- «Ficha con tu IA», PR 4: la sección `objetos` entra en la importación (spec «bases de datos» §4).
-- Un objeto nace en `sheet_items` con las mismas reglas de siempre (el espacio que no alcanza no se salta),
-- su cuerpo es una página de objeto de solo texto, y repetir la tanda con el mismo `ref` lo actualiza.
-- Todo o nada, con vista previa y deshacer (de la más nueva a la más vieja), como los campos y las notas.
--
-- Cambian sheet_import_plan, import_sheet, undo_sheet_import y list_sheet_imports (mismas firmas): las
-- llamadas de antes siguen andando, `objetos` es una sección opcional.

-- La forma de un objeto, sin tocar la base. false = «Para revisar».
create or replace function public.sheet_import_object_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'object'
    and not exists (select 1 from jsonb_object_keys(p) as k
                    where k not in ('ref', 'nombre', 'cantidad', 'tipos', 'rareza', 'equipado', 'usos', 'efectos',
                                    'espacio', 'costo_espacio', 'cuerpo', 'habilidades'))
    and case when jsonb_typeof(p -> 'ref') = 'string'
             then char_length(btrim(p ->> 'ref')) between 1 and 80 else false end
    and case when jsonb_typeof(p -> 'nombre') = 'string'
             then char_length(btrim(p ->> 'nombre')) between 1 and 120 else false end
    and (not p ? 'cantidad' or case when jsonb_typeof(p -> 'cantidad') = 'number'
         then (p ->> 'cantidad')::numeric = trunc((p ->> 'cantidad')::numeric)
              and (p ->> 'cantidad')::numeric between 0 and 1000000 else false end)
    and (not p ? 'usos' or case jsonb_typeof(p -> 'usos')
         when 'null' then true
         when 'number' then (p ->> 'usos')::numeric = trunc((p ->> 'usos')::numeric)
                            and (p ->> 'usos')::numeric between 0 and 1000000
         else false end)
    and (not p ? 'costo_espacio' or case when jsonb_typeof(p -> 'costo_espacio') = 'number'
         then (p ->> 'costo_espacio')::numeric = trunc((p ->> 'costo_espacio')::numeric)
              and (p ->> 'costo_espacio')::numeric between 1 and 99 else false end)
    and (not p ? 'tipos' or case when jsonb_typeof(p -> 'tipos') = 'array'
         then jsonb_array_length(p -> 'tipos') <= 10
              and not exists (select 1 from jsonb_array_elements(p -> 'tipos') as t
                              where jsonb_typeof(t) <> 'string' or char_length(btrim(t #>> '{}')) not between 1 and 60)
         else false end)
    and (not p ? 'rareza' or case jsonb_typeof(p -> 'rareza')
         when 'null' then true
         when 'string' then char_length(btrim(p ->> 'rareza')) between 1 and 60
         else false end)
    and (not p ? 'equipado' or jsonb_typeof(p -> 'equipado') = 'boolean')
    and (not p ? 'efectos' or case when jsonb_typeof(p -> 'efectos') = 'string'
         then char_length(p ->> 'efectos') <= 2000 else false end)
    and (not p ? 'espacio' or case jsonb_typeof(p -> 'espacio')
         when 'null' then true
         when 'string' then (p ->> 'espacio') ~ '^[a-z0-9_]{1,40}$'
         else false end)
    and (not p ? 'cuerpo' or case when jsonb_typeof(p -> 'cuerpo') = 'string'
         then char_length(p ->> 'cuerpo') <= 20000 else false end)
    and (not p ? 'habilidades' or case when jsonb_typeof(p -> 'habilidades') = 'array'
         then jsonb_array_length(p -> 'habilidades') <= 50
              and not exists (select 1 from jsonb_array_elements(p -> 'habilidades') as h
                              where jsonb_typeof(h) <> 'string' or char_length(btrim(h #>> '{}')) not between 1 and 80)
         else false end);
$$;

-- Lo que la importación puede cambiar de un objeto (con las mismas palabras que el archivo)
create or replace function public.sheet_import_object_snapshot(p_item public.sheet_items)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'nombre', p_item.name, 'cantidad', p_item.quantity, 'tipos', to_jsonb(p_item.types),
    'rareza', p_item.rarity, 'equipado', p_item.equipped, 'usos', p_item.uses,
    'efectos', p_item.description, 'espacio', p_item.slot_key, 'costo_espacio', p_item.slot_cost);
$$;

-- El texto del objeto como bloques de párrafo de su página (que se crea si no existe). Nunca HTML.
create or replace function public.sheet_import_item_body(p_sheet public.character_sheets, p_item_id uuid, p_body text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items;
  v_page uuid;
  v_new_page boolean := false;
  v_chunk text;
  v_n integer := 0;
  v_block uuid;
  v_content jsonb;
  v_blocks jsonb := '[]';
begin
  select * into v_item from public.sheet_items where id = p_item_id and sheet_id = p_sheet.id;
  v_page := v_item.page_id;
  if v_page is null then
    insert into public.pages (world_id, playthrough_id, kind, title, visibility, visible_to)
    values (p_sheet.world_id, p_sheet.playthrough_id, 'item', v_item.name, 'custom',
            array_remove(array[p_sheet.owner_participation_id], null))
    returning id into v_page;
    update public.sheet_items set page_id = v_page where id = p_item_id;
    v_new_page := true;
  end if;
  for v_chunk in
    select btrim(c, E' \t\n') from regexp_split_to_table(replace(p_body, E'\r', ''), E'\n{2,}') as c
  loop
    continue when v_chunk = '';
    v_n := v_n + 1;
    v_block := gen_random_uuid();
    v_content := public.sheet_import_rich(v_chunk);
    insert into public.blocks (id, world_id, page_id, type, content, position)
    values (v_block, p_sheet.world_id, v_page, 'paragraph', v_content, 'a' || lpad(v_n::text, 5, '0'));
    v_blocks := v_blocks || jsonb_build_object('id', v_block, 'md5', md5(v_content::text));
  end loop;
  return jsonb_build_object('item_id', p_item_id, 'page_id', v_page, 'nueva', v_new_page, 'bloques', v_blocks);
end;
$$;

create or replace function public.sheet_import_plan(p_sheet public.character_sheets, p_data jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_values jsonb;
  v_new jsonb;
  v_notes jsonb;
  v_entry record;
  v_item jsonb;
  v_index bigint;
  v_field public.sheet_fields;
  v_module public.sheet_modules;
  v_dest uuid;
  v_merged jsonb;
  v_line jsonb;
  v_name text;
  v_kind text;
  v_ref text;
  v_targets uuid[] := '{}';
  v_refs text[] := '{}';
  v_names text[];
  v_visible integer;
  v_created integer := 0;
  v_out_values jsonb := '[]';
  v_out_new jsonb := '[]';
  v_out_notes jsonb := '[]';
  v_notes_ok boolean;
  v_objs jsonb;
  v_out_objs jsonb := '[]';
  v_has_table boolean;
  v_items_live integer;
  v_obj_created integer := 0;
  v_obj_refs text[] := '{}';
  v_options jsonb;
  v_existing public.sheet_items;
  v_old jsonb;
  v_onew jsonb;
  v_avisos jsonb;
  v_want boolean;
  v_slot_key text;
  v_cost integer;
  v_cap integer;
  v_used bigint;
  v_slot_used jsonb := '{}';
  v_body text;
  v_has_body boolean;
begin
  if jsonb_typeof(p_data) is distinct from 'object'
     or exists (select 1 from jsonb_object_keys(p_data) as k where k not in ('valores', 'nuevos', 'notas', 'objetos', 'vistos')) then
    raise exception 'La importación no tiene el formato esperado' using errcode = '22023';
  end if;
  v_values := coalesce(p_data -> 'valores', '{}');
  v_new := coalesce(p_data -> 'nuevos', '[]');
  v_notes := coalesce(p_data -> 'notas', '[]');
  v_objs := coalesce(p_data -> 'objetos', '[]');
  if jsonb_typeof(v_values) <> 'object' or jsonb_typeof(v_new) <> 'array' or jsonb_typeof(v_notes) <> 'array' or jsonb_typeof(v_objs) <> 'array'
     or jsonb_typeof(coalesce(p_data -> 'vistos', '{}')) <> 'object' then
    raise exception 'La importación no tiene el formato esperado' using errcode = '22023';
  end if;
  -- El archivo tiene 200 KB de tope; jsonb escrito como texto ocupa algo más
  if octet_length((p_data - 'vistos')::text) > 262144 then
    raise exception 'La importación es demasiado grande: partila en tandas más chicas' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_object_keys(v_values)) > 300 then
    raise exception 'Son más de 300 valores: partila en tandas más chicas' using errcode = '22023';
  end if;
  if jsonb_array_length(v_new) > 300 or jsonb_array_length(v_notes) > 200
     or jsonb_array_length(v_objs) > 300 then
    raise exception 'Son demasiados elementos: partila en tandas más chicas' using errcode = '22023';
  end if;

  -- Solo lo que el dueño ve: el tope no puede delatar cuántos campos ocultos hay
  select count(*), coalesce(array_agg(lower(f.label)), '{}') into v_visible, v_names
  from public.sheet_fields f
  join public.sheet_modules m on m.id = f.module_id
  where f.sheet_id = p_sheet.id and not f.is_hidden and f.archived_at is null and m.archived_at is null;

  for v_entry in select e.key, e.value from jsonb_each(v_values) as e order by e.key loop
    select f.* into v_field
    from public.sheet_fields f
    join public.sheet_modules m on m.id = f.module_id
    where f.sheet_id = p_sheet.id and f.key = v_entry.key and not f.is_hidden and f.archived_at is null
      and m.archived_at is null and coalesce(f.formula, '') = '' and f.kind <> 'slot';
    if not found then
      v_line := jsonb_build_object('clave', v_entry.key, 'estado', 'no_reconocido');
    else
      v_targets := v_targets || v_field.id;
      v_line := jsonb_build_object('clave', v_field.key, 'campo_id', v_field.id, 'nombre', v_field.label,
                                   'tipo', v_field.kind, 'actual', v_field.value);
      begin
        v_merged := public.sheet_merge_field_value(v_field, v_entry.value);
        v_line := v_line || jsonb_build_object(
          'nuevo', v_merged,
          'estado', public.sheet_import_state(v_field.value, v_merged,
                                              case when v_field.origin = 'template'
                                                   then public.sheet_import_default(p_sheet.template_id, v_field.key)
                                                   else '{}'::jsonb end));
      exception when invalid_parameter_value then
        v_line := v_line || '{"estado": "revisar", "motivo": "valor_invalido"}';
      end;
    end if;
    v_out_values := v_out_values || v_line;
  end loop;

  for v_item, v_index in
    select e.value, e.ordinality - 1 from jsonb_array_elements(v_new) with ordinality as e
  loop
    v_line := jsonb_build_object('indice', v_index);
    if jsonb_typeof(v_item) <> 'object'
       or exists (select 1 from jsonb_object_keys(v_item) as k where k not in ('ref', 'nombre', 'tipo', 'valor', 'modulo'))
       or jsonb_typeof(v_item -> 'nombre') is distinct from 'string'
       or char_length(btrim(v_item ->> 'nombre')) not between 1 and 120
       or coalesce(v_item ->> 'tipo', '') not in ('number', 'dice', 'text', 'checkbox', 'resource', 'training', 'status')
       or jsonb_typeof(coalesce(v_item -> 'ref', 'null')) not in ('string', 'null')
       or char_length(btrim(v_item ->> 'ref')) not between 1 and 80 then
      v_out_new := v_out_new || (v_line || '{"estado": "revisar", "motivo": "formato"}');
      continue;
    end if;
    v_name := btrim(v_item ->> 'nombre');
    v_kind := v_item ->> 'tipo';
    v_ref := btrim(v_item ->> 'ref');
    v_line := v_line || jsonb_build_object('nombre', v_name, 'tipo', v_kind, 'ref', v_ref);

    v_dest := null;
    if v_ref is not null then
      if v_ref = any (v_refs) then
        v_out_new := v_out_new || (v_line || '{"estado": "revisar", "motivo": "ref_repetido"}');
        continue;
      end if;
      v_refs := v_refs || v_ref;
      select r.destino into v_dest from public.sheet_import_refs r
      where r.sheet_id = p_sheet.id and r.tipo = 'campo' and r.ref = v_ref;
    end if;
    -- Un campo borrado, oculto o archivado se trata igual: como si nunca se hubiera importado
    v_field := null;
    if v_dest is not null then
      select f.* into v_field
      from public.sheet_fields f
      join public.sheet_modules m on m.id = f.module_id
      where f.id = v_dest and f.sheet_id = p_sheet.id and not f.is_hidden and f.archived_at is null
        and m.archived_at is null;
    end if;

    if v_field.id is not null then
      v_line := v_line || jsonb_build_object('clave', v_field.key, 'campo_id', v_field.id, 'nombre', v_field.label,
                                             'actual', v_field.value);
      if v_field.kind::text <> v_kind then
        v_line := v_line || '{"estado": "revisar", "motivo": "tipo_distinto"}';
      elsif coalesce(v_field.formula, '') <> '' then
        v_line := v_line || '{"estado": "revisar", "motivo": "calculado"}';
      elsif v_field.id = any (v_targets) then
        v_line := v_line || '{"estado": "revisar", "motivo": "repetido"}';
      else
        v_targets := v_targets || v_field.id;
        begin
          v_merged := public.sheet_merge_field_value(v_field, v_item -> 'valor');
          v_line := v_line || jsonb_build_object('nuevo', v_merged,
                                                 'estado', public.sheet_import_state(v_field.value, v_merged, '{}'));
        exception when invalid_parameter_value then
          v_line := v_line || '{"estado": "revisar", "motivo": "valor_invalido"}';
        end;
      end if;
      v_out_new := v_out_new || v_line;
      continue;
    end if;

    -- Campo nuevo. Dónde va: el módulo pedido o, si no, uno privado antes que uno que ven los compañeros
    select m.* into v_module from public.sheet_modules m
    where m.sheet_id = p_sheet.id and m.archived_at is null
      and m.key not in ('objetos', 'habilidades', 'minifichas')
      and case when v_item ? 'modulo' then m.key = v_item ->> 'modulo' else m."group" <> 'inventario' end
    order by m.is_public,
             case m."group" when 'trasfondo' then 1 when 'stats' then 2 else 3 end,
             m.position, m.key
    limit 1;
    if not found then
      v_out_new := v_out_new || (v_line || '{"estado": "revisar", "motivo": "modulo"}');
      continue;
    end if;
    begin
      v_merged := public.sheet_merge_field_value(
        jsonb_populate_record(null::public.sheet_fields, jsonb_build_object(
          'kind', v_kind, 'value', '{}'::jsonb,
          'config', public.sheet_config_for(v_kind::public.sheet_field_kind, '{}'))),
        v_item -> 'valor');
    exception when invalid_parameter_value then
      v_out_new := v_out_new || (v_line || '{"estado": "revisar", "motivo": "valor_invalido"}');
      continue;
    end;
    if v_created >= 50 then
      v_line := v_line || '{"estado": "revisar", "motivo": "tope_importacion"}';
    elsif v_visible + v_created >= 300 then
      v_line := v_line || '{"estado": "revisar", "motivo": "tope_ficha"}';
    else
      v_created := v_created + 1;
      v_line := v_line || jsonb_build_object(
        'estado', 'entra', 'nuevo', v_merged, 'modulo', v_module.key, 'modulo_id', v_module.id,
        'sin_ref', v_ref is null, 'nombre_repetido', lower(v_name) = any (v_names));
      v_names := v_names || lower(v_name);
    end if;
    v_out_new := v_out_new || v_line;
  end loop;

  -- Las notas son bloques de la página de la ficha: la misma condición que blocks_write_sheet_notes
  v_notes_ok := public.can_see_page(p_sheet.page_id);
  for v_item, v_index in
    select e.value, e.ordinality - 1 from jsonb_array_elements(v_notes) with ordinality as e
  loop
    v_line := jsonb_build_object('indice', v_index);
    if jsonb_typeof(v_item) <> 'object'
       or exists (select 1 from jsonb_object_keys(v_item) as k where k not in ('titulo', 'texto'))
       or jsonb_typeof(coalesce(v_item -> 'titulo', '""')) <> 'string'
       or jsonb_typeof(v_item -> 'texto') is distinct from 'string'
       or char_length(coalesce(v_item ->> 'titulo', '')) > 120
       or char_length(v_item ->> 'texto') > 20000
       or btrim(coalesce(v_item ->> 'titulo', '') || (v_item ->> 'texto'), E' \t\r\n') = '' then
      v_line := v_line || '{"estado": "revisar", "motivo": "formato"}';
    elsif not v_notes_ok then
      v_line := v_line || '{"estado": "revisar", "motivo": "sin_permiso"}';
    else
      v_line := v_line || jsonb_build_object('titulo', coalesce(v_item ->> 'titulo', ''), 'estado', 'entra');
    end if;
    v_out_notes := v_out_notes || v_line;
  end loop;

  -- Objetos del inventario (spec «bases de datos» §4). Se escriben con las mismas reglas de siempre:
  -- el espacio que no alcanza no se salta, el objeto entra sin equipar y se avisa.
  select exists (select 1 from public.sheet_modules m
                 where m.sheet_id = p_sheet.id and m.key = 'objetos' and m.archived_at is null) into v_has_table;
  select count(*) into v_items_live from public.sheet_items i
  where i.sheet_id = p_sheet.id and i.deleted_at is null and i.pending_to_sheet_id is null;
  select t.definition -> 'itemOptions' into v_options from public.sheet_templates t where t.id = p_sheet.template_id;
  for v_item, v_index in
    select e.value, e.ordinality - 1 from jsonb_array_elements(v_objs) with ordinality as e
  loop
    v_line := jsonb_build_object('indice', v_index);
    if not public.sheet_import_object_valid(v_item) then
      v_out_objs := v_out_objs || (v_line || '{"estado": "revisar", "motivo": "formato"}');
      continue;
    end if;
    v_ref := btrim(v_item ->> 'ref');
    v_name := btrim(v_item ->> 'nombre');
    v_line := v_line || jsonb_build_object('nombre', v_name, 'ref', v_ref);
    if v_ref = any (v_obj_refs) then
      v_out_objs := v_out_objs || (v_line || '{"estado": "revisar", "motivo": "ref_repetido"}');
      continue;
    end if;
    v_obj_refs := v_obj_refs || v_ref;
    if not v_has_table then
      v_out_objs := v_out_objs || (v_line || '{"estado": "revisar", "motivo": "sin_tabla_objetos"}');
      continue;
    end if;

    -- Un objeto que ya vino con ese «ref» se actualiza; uno borrado o en camino cuenta como nuevo
    v_existing := null;
    select i.* into v_existing
    from public.sheet_import_refs r
    join public.sheet_items i on i.id = r.destino
    where r.sheet_id = p_sheet.id and r.tipo = 'objeto' and r.ref = v_ref
      and i.sheet_id = p_sheet.id and i.deleted_at is null and i.pending_to_sheet_id is null;
    if v_existing.id is not null then
      v_old := public.sheet_import_object_snapshot(v_existing);
    else
      v_old := null;
    end if;
    v_onew := coalesce(v_old, jsonb_build_object(
               'nombre', v_name, 'cantidad', 1, 'tipos', '[]'::jsonb, 'rareza', null, 'equipado', false,
               'usos', null, 'efectos', '', 'espacio', null, 'costo_espacio', 1))
             || (v_item - 'ref' - 'cuerpo' - 'habilidades')
             || jsonb_build_object('nombre', v_name);
    v_onew := v_onew || jsonb_build_object(
      'tipos', to_jsonb(array(select btrim(t) from jsonb_array_elements_text(v_onew -> 'tipos') as t)),
      'rareza', case when jsonb_typeof(v_onew -> 'rareza') = 'string' then to_jsonb(btrim(v_onew ->> 'rareza')) else 'null'::jsonb end);
    v_avisos := '[]';

    -- Equipar: solo si el espacio existe y alcanza (igual que al equipar a mano)
    v_want := coalesce((v_onew ->> 'equipado')::boolean, false);
    v_slot_key := v_onew ->> 'espacio';
    v_cost := (v_onew ->> 'costo_espacio')::integer;
    if v_want and v_slot_key is not null then
      select coalesce((f.value ->> 'capacity')::integer, 0) into v_cap
      from public.sheet_fields f
      join public.sheet_modules m on m.id = f.module_id
      where f.sheet_id = p_sheet.id and f.key = v_slot_key and f.kind = 'slot'
        and f.archived_at is null and m.archived_at is null;
      if not found then
        v_want := false;
        v_avisos := v_avisos || '"espacio_no_existe"';
      else
        select coalesce(sum(i.slot_cost), 0) into v_used
        from public.sheet_items i
        where i.sheet_id = p_sheet.id and i.slot_key = v_slot_key
          and (v_existing.id is null or i.id <> v_existing.id)
          and i.equipped and i.deleted_at is null and i.pending_to_sheet_id is null;
        v_used := v_used + coalesce((v_slot_used ->> v_slot_key)::integer, 0);
        if v_used + v_cost > v_cap then
          v_want := false;
          v_avisos := v_avisos || '"espacio_lleno"';
        else
          v_slot_used := v_slot_used || jsonb_build_object(v_slot_key, coalesce((v_slot_used ->> v_slot_key)::integer, 0) + v_cost);
        end if;
      end if;
    end if;
    v_onew := v_onew || jsonb_build_object('equipado', v_want);

    -- Un tipo o una rareza que no está en las listas del mundo se conserva como texto, con un aviso
    if coalesce(jsonb_array_length(v_options -> 'types'), 0) > 0 and exists (
         select 1 from jsonb_array_elements_text(v_onew -> 'tipos') as t
         where not exists (select 1 from jsonb_array_elements_text(v_options -> 'types') as o where lower(o) = lower(t))) then
      v_avisos := v_avisos || '"tipo_fuera_de_lista"';
    end if;
    if coalesce(jsonb_array_length(v_options -> 'rarities'), 0) > 0 and jsonb_typeof(v_onew -> 'rareza') = 'string'
       and not exists (select 1 from jsonb_array_elements_text(v_options -> 'rarities') as o
                       where lower(o) = lower(v_onew ->> 'rareza')) then
      v_avisos := v_avisos || '"rareza_fuera_de_lista"';
    end if;

    -- El cuerpo: texto, nunca HTML. A un objeto que ya tiene página escrita no se le pisa
    v_body := nullif(btrim(coalesce(v_item ->> 'cuerpo', ''), E' \t\r\n'), '');
    if jsonb_array_length(coalesce(v_item -> 'habilidades', '[]')) > 0 then
      v_body := coalesce(v_body || E'\n\n', '') || 'Habilidades: '
                || (select string_agg(h, ', ') from jsonb_array_elements_text(v_item -> 'habilidades') as h);
    end if;
    v_has_body := v_body is not null;
    if v_has_body and v_existing.page_id is not null and exists (
         select 1 from public.blocks b where b.page_id = v_existing.page_id and b.deleted_at is null) then
      v_has_body := false;
      v_avisos := v_avisos || '"cuerpo_no_cambia"';
    end if;
    v_line := v_line || jsonb_build_object('avisos', v_avisos, 'cuerpo', v_has_body);

    if v_existing.id is not null then
      v_line := v_line || jsonb_build_object(
        'item_id', v_existing.id, 'actual', v_old, 'nuevo', v_onew,
        'estado', case when v_old = v_onew and not v_has_body then 'igual' else 'pisa' end);
    elsif v_obj_created >= 100 then
      v_line := v_line || '{"estado": "revisar", "motivo": "tope_importacion"}';
    elsif v_items_live + v_obj_created >= 500 then
      v_line := v_line || '{"estado": "revisar", "motivo": "tope_ficha"}';
    else
      v_obj_created := v_obj_created + 1;
      v_line := v_line || jsonb_build_object('estado', 'entra', 'nuevo', v_onew);
    end if;
    v_out_objs := v_out_objs || v_line;
  end loop;

  return jsonb_build_object('valores', v_out_values, 'nuevos', v_out_new, 'notas', v_out_notes, 'objetos', v_out_objs);
end;
$$;

create or replace function public.import_sheet(p_sheet_id uuid, p_import_id uuid, p_data jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.sheet_import_require_owner(p_sheet_id);
  v_done public.sheet_imports;
  v_plan jsonb;
  v_line jsonb;
  v_input jsonb;
  v_seen jsonb;
  v_field public.sheet_fields;
  v_module public.sheet_modules;
  v_merged jsonb;
  v_key text;
  v_slug text;
  v_id uuid;
  v_old_dest uuid;
  v_block uuid;
  v_position text;
  v_step integer := 0;
  v_note jsonb;
  v_block_body record;
  v_fields_before jsonb := '[]';
  v_fields_new jsonb := '[]';
  v_blocks_new jsonb := '[]';
  v_refs jsonb := '[]';
  v_result jsonb;
  v_updated integer := 0;
  v_created integer := 0;
  v_noted integer := 0;
  v_row public.sheet_items;
  v_item jsonb;
  v_new jsonb;
  v_body text;
  v_page jsonb;
  v_items_before jsonb := '[]';
  v_items_new jsonb := '[]';
  v_pages_new jsonb := '[]';
  v_objects integer := 0;
begin
  if p_import_id is null then
    raise exception 'Falta el identificador de la importación' using errcode = '22023';
  end if;
  -- Dos toques a la vez se ponen en fila acá
  perform 1 from public.character_sheets where id = p_sheet_id for no key update;
  select * into v_done from public.sheet_imports where id = p_import_id;
  if v_done.id is not null then
    if v_done.sheet_id <> p_sheet_id then
      raise exception 'Solo puedes importar en tu propia ficha' using errcode = '42501';
    end if;
    return v_done.resultado || jsonb_build_object('repetida', true, 'deshecha', v_done.undone_at is not null);
  end if;

  v_plan := public.sheet_import_plan(v_sheet, p_data);
  -- Todo o nada. El mismo mensaje sea cual sea la causa
  if exists (
    select 1 from jsonb_array_elements((v_plan -> 'valores') || (v_plan -> 'nuevos') || (v_plan -> 'notas') || (v_plan -> 'objetos')) as l
    where l ->> 'estado' in ('no_reconocido', 'revisar')
  ) then
    raise exception 'sheet_import_invalid' using errcode = '22023',
      hint = 'Hay líneas que no se pueden importar: volvé a hacer la vista previa.';
  end if;

  -- Valores, y campos que un «ref» ya había creado
  for v_line in
    select l from jsonb_array_elements((v_plan -> 'valores') || (v_plan -> 'nuevos')) as l
    where l ? 'campo_id'
    order by l ->> 'campo_id'
  loop
    select * into v_field from public.sheet_fields where id = (v_line ->> 'campo_id')::uuid for update;
    v_seen := p_data -> 'vistos' -> v_field.key;
    if v_field.id is null or v_field.is_hidden or v_field.archived_at is not null
       or v_seen is distinct from v_field.value then
      raise exception 'sheet_import_changed' using errcode = 'P0001',
        hint = 'La ficha cambió desde la vista previa: volvé a hacerla.';
    end if;
    v_input := case when v_line ? 'indice'
                    then p_data -> 'nuevos' -> (v_line ->> 'indice')::integer -> 'valor'
                    else p_data -> 'valores' -> v_field.key end;
    if public.sheet_merge_field_value(v_field, v_input) = v_field.value then
      continue;
    end if;
    v_merged := public.sheet_write_field_value(v_field, v_input);
    v_updated := v_updated + 1;
    v_fields_before := v_fields_before
      || jsonb_build_object('id', v_field.id, 'antes', v_field.value, 'despues', v_merged);
  end loop;

  -- Campos nuevos
  for v_line in
    select l from jsonb_array_elements(v_plan -> 'nuevos') as l
    where not l ? 'campo_id'
    order by (l ->> 'indice')::integer
  loop
    select * into v_module from public.sheet_modules where id = (v_line ->> 'modulo_id')::uuid;
    v_slug := left(btrim(regexp_replace(
      translate(lower(v_line ->> 'nombre'), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', '_', 'g'), '_'), 30);
    -- La clave lleva SIEMPRE sufijo al azar: así no se puede sondear qué claves están ocupadas
    loop
      v_key := coalesce(nullif(v_slug, ''), 'campo') || '_' || left(replace(gen_random_uuid()::text, '-', ''), 8);
      exit when not exists (select 1 from public.sheet_fields f where f.sheet_id = p_sheet_id and f.key = v_key);
    end loop;
    v_id := public.sheet_insert_field(v_module, v_key, v_line ->> 'nombre',
                                      (v_line ->> 'tipo')::public.sheet_field_kind, '{}');
    select * into v_field from public.sheet_fields where id = v_id;
    v_merged := public.sheet_write_field_value(v_field, p_data -> 'nuevos' -> (v_line ->> 'indice')::integer -> 'valor');
    v_created := v_created + 1;
    v_fields_new := v_fields_new || jsonb_build_object(
      'id', v_id, 'label', v_field.label, 'value', v_merged, 'config', v_field.config);

    if v_line ->> 'ref' is not null then
      v_old_dest := null;
      select r.destino into v_old_dest from public.sheet_import_refs r
      where r.sheet_id = p_sheet_id and r.tipo = 'campo' and r.ref = v_line ->> 'ref';
      insert into public.sheet_import_refs (sheet_id, world_id, tipo, ref, destino)
      values (p_sheet_id, v_sheet.world_id, 'campo', v_line ->> 'ref', v_id)
      on conflict (sheet_id, tipo, ref) do update set destino = excluded.destino;
      v_refs := v_refs || jsonb_build_object('tipo', 'campo', 'ref', v_line ->> 'ref', 'antes', v_old_dest);
    end if;
  end loop;

  -- Notas: bloques al final de la página de la ficha. La posición sale solo de lo que el dueño ve
  if jsonb_array_length(v_plan -> 'notas') > 0 then
    select coalesce(max(b.position), 'a0') into v_position
    from public.blocks b
    where b.page_id = v_sheet.page_id and b.parent_block_id is null and b.deleted_at is null
      and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id);
    for v_note in select * from jsonb_array_elements(p_data -> 'notas') loop
      for v_block_body in
        select x.type, x.content
        from (values
          (1, 'heading_3', public.sheet_import_rich(replace(coalesce(v_note ->> 'titulo', ''), E'\n', ' ')),
           btrim(coalesce(v_note ->> 'titulo', ''), E' \t\r\n') <> ''),
          (2, 'paragraph', public.sheet_import_rich(v_note ->> 'texto'),
           btrim(v_note ->> 'texto', E' \t\r\n') <> '')
        ) as x (n, type, content, wanted)
        where x.wanted
        order by x.n
      loop
        v_step := v_step + 1;
        v_block := gen_random_uuid();
        insert into public.blocks (id, world_id, page_id, type, content, position)
        values (v_block, v_sheet.world_id, v_sheet.page_id, v_block_body.type, v_block_body.content,
                v_position || lpad(v_step::text, 4, '0') || 'V');
        v_blocks_new := v_blocks_new || jsonb_build_object(
          'id', v_block, 'type', v_block_body.type, 'content', v_block_body.content);
      end loop;
      v_noted := v_noted + 1;
    end loop;
  end if;

  -- Objetos: los que ya vinieron con ese «ref» se actualizan, el resto nacen
  for v_line in
    select l from jsonb_array_elements(v_plan -> 'objetos') as l
    where l ->> 'estado' in ('entra', 'pisa')
    order by (l ->> 'indice')::integer
  loop
    v_new := v_line -> 'nuevo';
    v_item := p_data -> 'objetos' -> (v_line ->> 'indice')::integer;
    v_body := nullif(btrim(coalesce(v_item ->> 'cuerpo', ''), E' \t\r\n'), '');
    if jsonb_array_length(coalesce(v_item -> 'habilidades', '[]')) > 0 then
      v_body := coalesce(v_body || E'\n\n', '') || 'Habilidades: '
                || (select string_agg(h, ', ') from jsonb_array_elements_text(v_item -> 'habilidades') as h);
    end if;
    if not (v_line ->> 'cuerpo')::boolean then
      v_body := null;
    end if;

    if v_line ? 'item_id' then
      select * into v_row from public.sheet_items where id = (v_line ->> 'item_id')::uuid for update;
      if v_row.id is null or v_row.deleted_at is not null or v_row.pending_to_sheet_id is not null
         or p_data -> 'vistos' -> ('objeto:' || (v_line ->> 'ref')) is distinct from public.sheet_import_object_snapshot(v_row) then
        raise exception 'sheet_import_changed' using errcode = 'P0001',
          hint = 'La ficha cambió desde la vista previa: volvé a hacerla.';
      end if;
      if v_line -> 'actual' is distinct from v_new then
        update public.sheet_items
        set name = v_new ->> 'nombre', quantity = (v_new ->> 'cantidad')::integer, uses = (v_new ->> 'usos')::integer,
            types = array(select jsonb_array_elements_text(v_new -> 'tipos')), rarity = v_new ->> 'rareza',
            equipped = (v_new ->> 'equipado')::boolean, slot_key = v_new ->> 'espacio',
            slot_cost = (v_new ->> 'costo_espacio')::integer, description = coalesce(v_new ->> 'efectos', ''),
            updated_by = (select auth.uid()), updated_at = now()
        where id = v_row.id;
        v_items_before := v_items_before || jsonb_build_object('id', v_row.id, 'antes', v_line -> 'actual', 'despues', v_new);
      end if;
      v_id := v_row.id;
    else
      select coalesce(max(i.position) || 'V', 'a0') into v_position
      from public.sheet_items i where i.sheet_id = p_sheet_id;
      insert into public.sheet_items (world_id, sheet_id, name, quantity, uses, types, rarity, equipped, slot_key,
                                      slot_cost, description, position)
      values (v_sheet.world_id, p_sheet_id, v_new ->> 'nombre', (v_new ->> 'cantidad')::integer,
              (v_new ->> 'usos')::integer, array(select jsonb_array_elements_text(v_new -> 'tipos')),
              v_new ->> 'rareza', (v_new ->> 'equipado')::boolean, v_new ->> 'espacio',
              (v_new ->> 'costo_espacio')::integer, coalesce(v_new ->> 'efectos', ''), v_position)
      returning id into v_id;
      v_items_new := v_items_new || jsonb_build_object('id', v_id, 'despues', v_new);
      v_old_dest := null;
      select r.destino into v_old_dest from public.sheet_import_refs r
      where r.sheet_id = p_sheet_id and r.tipo = 'objeto' and r.ref = v_line ->> 'ref';
      insert into public.sheet_import_refs (sheet_id, world_id, tipo, ref, destino)
      values (p_sheet_id, v_sheet.world_id, 'objeto', v_line ->> 'ref', v_id)
      on conflict (sheet_id, tipo, ref) do update set destino = excluded.destino;
      v_refs := v_refs || jsonb_build_object('tipo', 'objeto', 'ref', v_line ->> 'ref', 'antes', v_old_dest);
    end if;
    if v_body is not null then
      v_page := public.sheet_import_item_body(v_sheet, v_id, v_body);
      v_pages_new := v_pages_new || v_page;
    end if;
    v_objects := v_objects + 1;
  end loop;

  v_result := jsonb_build_object('id', p_import_id, 'campos', v_updated, 'nuevos', v_created, 'notas', v_noted);
  if v_objects > 0 then
    v_result := v_result || jsonb_build_object('objetos', v_objects);
  end if;
  -- Sin cambios no hay nada que deshacer
  if v_updated + v_created + v_noted + v_objects > 0 then
    perform public.sheet_touch_session(p_sheet_id);
    perform public.sheet_notify(p_sheet_id);
    insert into public.sheet_imports (id, world_id, sheet_id, user_id, antes, creado, resultado)
    values (p_import_id, v_sheet.world_id, p_sheet_id, (select auth.uid()),
            jsonb_build_object('campos', v_fields_before, 'bloques', '[]'::jsonb,
                               'objetos', v_items_before, 'habilidades', '[]'::jsonb),
            jsonb_build_object('campos', v_fields_new, 'bloques', v_blocks_new, 'refs', v_refs,
                               'objetos', v_items_new, 'paginas', v_pages_new, 'habilidades', '[]'::jsonb),
            v_result);
    -- Las últimas 10 que se pueden deshacer (y 10 ya deshechas, para reconocer un reintento)
    delete from public.sheet_imports i
    where i.id in (
      select o.id from (
        select s.id, row_number() over (partition by s.undone_at is null order by s.seq desc) as n
        from public.sheet_imports s where s.sheet_id = p_sheet_id
      ) o where o.n > 10);
  end if;
  return v_result || '{"repetida": false, "deshecha": false}';
end;
$$;

create or replace function public.undo_sheet_import(p_sheet_id uuid, p_import_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.sheet_import_require_owner(p_sheet_id);
  v_import public.sheet_imports;
  v_entry jsonb;
  v_field public.sheet_fields;
  v_block public.blocks;
  v_row public.sheet_items;
  v_ok boolean;
begin
  perform 1 from public.character_sheets where id = p_sheet_id for no key update;
  select * into v_import from public.sheet_imports where id = p_import_id and sheet_id = p_sheet_id;
  if v_import.id is null then
    raise exception 'Solo puedes importar en tu propia ficha' using errcode = '42501';
  end if;
  if v_import.undone_at is not null then
    return v_import.resultado || '{"deshecha": true}';
  end if;
  -- De la más nueva a la más vieja
  v_ok := not exists (select 1 from public.sheet_imports i
                      where i.sheet_id = p_sheet_id and i.undone_at is null and i.seq > v_import.seq);

  -- Primero se comprueba todo, con las filas bloqueadas. Cambiado, borrado, oculto o archivado: lo mismo
  for v_entry in
    select e from jsonb_array_elements((v_import.antes -> 'campos') || (v_import.creado -> 'campos')) as e
    order by e ->> 'id'
  loop
    exit when not v_ok;
    select f.* into v_field
    from public.sheet_fields f
    join public.sheet_modules m on m.id = f.module_id
    where f.id = (v_entry ->> 'id')::uuid and f.sheet_id = p_sheet_id and not f.is_hidden
      and f.archived_at is null and m.archived_at is null
    for update of f;
    if not found then
      v_ok := false;
    elsif v_entry ? 'despues' then
      v_ok := v_field.value = v_entry -> 'despues';
    else
      v_ok := v_field.value = v_entry -> 'value' and v_field.label = v_entry ->> 'label'
              and v_field.config = v_entry -> 'config' and v_field.formula is null;
    end if;
  end loop;
  for v_entry in select e from jsonb_array_elements(v_import.creado -> 'bloques') as e loop
    exit when not v_ok;
    select * into v_block from public.blocks
    where id = (v_entry ->> 'id')::uuid and page_id = v_sheet.page_id for update;
    v_ok := found and v_block.deleted_at is null and v_block.parent_block_id is null
            and v_block.visibility = 'all' and v_block.type = v_entry ->> 'type'
            and v_block.content = v_entry -> 'content'
            and not exists (select 1 from public.blocks c
                            where c.parent_block_id = v_block.id and c.deleted_at is null);
  end loop;

  -- Objetos: siguen como los dejó la importación, y los nuevos sin efectos ni cambios en su página
  for v_entry in
    select e from jsonb_array_elements(coalesce(v_import.antes -> 'objetos', '[]') || coalesce(v_import.creado -> 'objetos', '[]')) as e
    order by e ->> 'id'
  loop
    exit when not v_ok;
    select * into v_row from public.sheet_items where id = (v_entry ->> 'id')::uuid and sheet_id = p_sheet_id for update;
    v_ok := found and v_row.deleted_at is null and v_row.pending_to_sheet_id is null
            and public.sheet_import_object_snapshot(v_row) = v_entry -> 'despues';
    if v_ok and not (v_entry ? 'antes') then
      v_ok := not exists (select 1 from public.effect_lines el where el.item_id = v_row.id);
    end if;
  end loop;
  for v_entry in select e from jsonb_array_elements(coalesce(v_import.creado -> 'paginas', '[]')) as e loop
    exit when not v_ok;
    v_ok := (select count(*) from public.blocks b
             where b.page_id = (v_entry ->> 'page_id')::uuid and b.deleted_at is null)
            = jsonb_array_length(v_entry -> 'bloques')
            and not exists (
              select 1 from jsonb_array_elements(v_entry -> 'bloques') as x
              where not exists (select 1 from public.blocks b
                                where b.id = (x ->> 'id')::uuid and b.page_id = (v_entry ->> 'page_id')::uuid
                                  and b.deleted_at is null and md5(b.content::text) = x ->> 'md5'));
  end loop;
  if not v_ok then
    raise exception 'sheet_import_undo_rejected' using errcode = 'P0001',
      hint = 'No se puede deshacer esta importación.';
  end if;

  perform public.sheet_touch_session(p_sheet_id);
  -- El valor anterior exacto, sin volver a mezclar
  update public.sheet_fields f
  set value = e -> 'antes', updated_by = (select auth.uid()), updated_at = now()
  from jsonb_array_elements(v_import.antes -> 'campos') as e
  where f.id = (e ->> 'id')::uuid and f.sheet_id = p_sheet_id;
  delete from public.sheet_fields f
  using jsonb_array_elements(v_import.creado -> 'campos') as e
  where f.id = (e ->> 'id')::uuid and f.sheet_id = p_sheet_id and f.origin = 'player';
  update public.blocks b set deleted_at = now(), updated_by = (select auth.uid())
  from jsonb_array_elements(v_import.creado -> 'bloques') as e
  where b.id = (e ->> 'id')::uuid and b.page_id = v_sheet.page_id;

  update public.sheet_items i
  set name = e -> 'antes' ->> 'nombre', quantity = (e -> 'antes' ->> 'cantidad')::integer,
      uses = (e -> 'antes' ->> 'usos')::integer, types = array(select jsonb_array_elements_text(e -> 'antes' -> 'tipos')),
      rarity = e -> 'antes' ->> 'rareza', equipped = (e -> 'antes' ->> 'equipado')::boolean,
      slot_key = e -> 'antes' ->> 'espacio', slot_cost = (e -> 'antes' ->> 'costo_espacio')::integer,
      description = coalesce(e -> 'antes' ->> 'efectos', ''), updated_by = (select auth.uid()), updated_at = now()
  from jsonb_array_elements(coalesce(v_import.antes -> 'objetos', '[]')) as e
  where i.id = (e ->> 'id')::uuid and i.sheet_id = p_sheet_id;
  delete from public.pages p
  using jsonb_array_elements(coalesce(v_import.creado -> 'paginas', '[]')) as e
  where p.id = (e ->> 'page_id')::uuid and p.kind = 'item';
  delete from public.sheet_items i
  using jsonb_array_elements(coalesce(v_import.creado -> 'objetos', '[]')) as e
  where i.id = (e ->> 'id')::uuid and i.sheet_id = p_sheet_id;
  for v_entry in select e from jsonb_array_elements(v_import.creado -> 'refs') as e loop
    if v_entry ->> 'antes' is null then
      delete from public.sheet_import_refs r
      where r.sheet_id = p_sheet_id and r.tipo = v_entry ->> 'tipo' and r.ref = v_entry ->> 'ref';
    else
      update public.sheet_import_refs r set destino = (v_entry ->> 'antes')::uuid
      where r.sheet_id = p_sheet_id and r.tipo = v_entry ->> 'tipo' and r.ref = v_entry ->> 'ref';
    end if;
  end loop;
  update public.sheet_imports set undone_at = now() where id = p_import_id;
  perform public.sheet_notify(p_sheet_id);
  return v_import.resultado || '{"deshecha": true}';
end;
$$;


create or replace function public.list_sheet_imports(p_sheet_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.sheet_import_require_owner(p_sheet_id);
  v_newest_open bigint;
begin
  select max(i.seq) into v_newest_open
  from public.sheet_imports i where i.sheet_id = v_sheet.id and i.undone_at is null;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', i.id, 'creada_en', i.created_at, 'deshecha', i.undone_at is not null,
             'deshacible', i.undone_at is null and i.seq = v_newest_open,
             'campos', coalesce((i.resultado ->> 'campos')::integer, 0),
             'nuevos', coalesce((i.resultado ->> 'nuevos')::integer, 0),
             'notas', coalesce((i.resultado ->> 'notas')::integer, 0),
             'objetos', coalesce((i.resultado ->> 'objetos')::integer, 0))
           order by i.seq desc)
    from (select * from public.sheet_imports s where s.sheet_id = v_sheet.id order by s.seq desc limit 10) i
  ), '[]');
end;
$$;

-- Lo interno no se puede llamar desde el cliente
revoke all on function public.sheet_import_object_valid(jsonb), public.sheet_import_object_snapshot(public.sheet_items),
  public.sheet_import_item_body(public.character_sheets, uuid, text) from public, anon, authenticated;

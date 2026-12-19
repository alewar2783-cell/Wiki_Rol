-- «Trabajar mi ficha con mi propia IA», parte 2 (docs/superpowers/specs/2026-12-19-ficha-con-tu-ia-design.md):
-- previsualizar, importar y deshacer una importación. Solo el dueño de la ficha de su personaje.
--
-- Payload (jsonb) de preview_sheet_import e import_sheet, por secciones opcionales:
--   {"valores": {clave: valor}, "nuevos": [{nombre, tipo, valor, ref?, modulo?}],
--    "notas": [{titulo?, texto}], "vistos": {clave: valor_que_mostro_la_vista_previa}}
--
-- Regla de la casa: una clave oculta, archivada, calculada o inexistente da exactamente la misma
-- respuesta, y los topes solo cuentan lo que el dueño ve.

-- ---------------------------------------------------------------------------
-- La escritura de un valor y la creación de un campo, en un solo lugar
-- ---------------------------------------------------------------------------

-- El valor que quedaría guardado: valida, mezcla con lo que hay y recorta los recursos.
-- No mira permisos: eso lo hace quien la llama.
create function public.sheet_merge_field_value(p_field public.sheet_fields, p_value jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_value jsonb;
  v_current numeric;
  v_old numeric;
begin
  if p_field.config ? 'coin_value' then
    if not public.sheet_coin_is_valid(p_value) then
      raise exception 'Una moneda es un número entero, sin negativos' using errcode = '22023';
    end if;
  elsif not public.sheet_value_is_valid(p_field.kind, p_value) then
    raise exception 'Ese valor no es válido para este campo' using errcode = '22023';
  end if;

  -- Lo que no viene se conserva (cambiar el número no borra la corrección manual, y viceversa);
  -- una corrección en null es que se quitó
  v_value := p_field.value || p_value;
  if p_field.kind = 'number' and jsonb_typeof(v_value -> 'override') = 'null' then
    v_value := v_value - 'override';
  end if;
  if p_field.kind = 'resource' and jsonb_typeof(v_value -> 'current') = 'number' then
    -- El piso sale del máximo guardado; el de la app puede ser más hondo (fórmulas, efectos). Editar a mano nunca
    -- sube una deuda que ya estaba: el piso no pasa de lo que la barra ya tenía
    v_old := case when jsonb_typeof(p_field.value -> 'current') = 'number'
                  then (p_field.value ->> 'current')::numeric end;
    v_current := greatest((v_value ->> 'current')::numeric,
                          least(public.sheet_resource_floor(p_field.config, v_value),
                                coalesce(v_old, public.sheet_resource_floor(p_field.config, v_value))));
    -- Con fórmula, el máximo lo calcula la app y la base no lo conoce
    if p_field.formula is null and jsonb_typeof(v_value -> 'max') = 'number' then
      v_current := least(v_current, greatest((v_value ->> 'max')::numeric, 0));
    end if;
    v_value := jsonb_set(v_value, '{current}', to_jsonb(v_current));
  end if;
  return v_value;
end;
$$;

-- Guarda el valor mezclado. p_field tiene que ser la fila leída con bloqueo.
create function public.sheet_write_field_value(p_field public.sheet_fields, p_value jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_value jsonb := public.sheet_merge_field_value(p_field, p_value);
begin
  update public.sheet_fields
  set value = v_value, updated_by = (select auth.uid()), updated_at = now()
  where id = p_field.id;
  return v_value;
end;
$$;

-- Crea un campo propio al final de su módulo. Permisos, clave y tipo ya vienen revisados.
create function public.sheet_insert_field(
  p_module public.sheet_modules,
  p_key text,
  p_label text,
  p_kind public.sheet_field_kind,
  p_config jsonb
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, origin, position)
  values (p_module.world_id, p_module.sheet_id, p_module.page_id, p_module.id, p_key, btrim(p_label), p_kind,
          public.sheet_config_for(p_kind, p_config), 'player',
          coalesce((select max(f.position) || 'V' from public.sheet_fields f where f.module_id = p_module.id), 'a0'))
  returning id into v_id;
  return v_id;
end;
$$;

-- Igual que antes (20261115210000_ability_review), con la mezcla extraída
create or replace function public.change_sheet_field(p_field_id uuid, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_field public.sheet_fields;
  v_viewer text;
begin
  select * into v_field from public.sheet_fields where id = p_field_id for update;
  v_viewer := case when v_field.id is null then null else public.sheet_viewer(v_field.sheet_id) end;
  if v_viewer is null or v_viewer = 'mate' or (v_viewer = 'owner' and v_field.is_hidden)
     or v_field.archived_at is not null then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  if v_field.kind = 'slot' and v_viewer <> 'gm' then
    raise exception 'Solo el GM cambia un límite' using errcode = '42501';
  end if;
  perform public.sheet_touch_session(v_field.sheet_id);
  return public.sheet_write_field_value(v_field, p_value);
end;
$$;

-- Igual que antes (20261113140000_inventory_coins_slots), con la inserción extraída
create or replace function public.add_sheet_field(
  p_module_id uuid,
  p_key text,
  p_label text,
  p_kind public.sheet_field_kind,
  p_config jsonb default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_module public.sheet_modules;
  v_viewer text;
  v_key text := p_key;
  v_taken record;
  v_id uuid;
begin
  select * into v_module from public.sheet_modules where id = p_module_id;
  v_viewer := case when v_module.id is null then null else public.sheet_viewer(v_module.sheet_id) end;
  if v_viewer is null or v_viewer = 'mate' or v_module.archived_at is not null then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  -- Monedas y espacios se definen en el molde: los usan la conversión y el equipo
  if p_kind = 'slot' or coalesce(p_config ? 'coin_value', false) then
    raise exception 'Las monedas y los espacios vienen del molde' using errcode = '42501';
  end if;
  if v_module.key = 'objetos' then
    raise exception 'La tabla de objetos no admite campos' using errcode = '22023';
  end if;
  if v_key !~ '^[a-z0-9_]{1,40}$' then
    raise exception 'Esa clave no es válida' using errcode = '22023';
  end if;
  select f.is_hidden, f.archived_at into v_taken
  from public.sheet_fields f where f.sheet_id = v_module.sheet_id and f.key = v_key;
  if found then
    -- Lo oculto no viaja: al jugador no se le avisa de una clave que no puede ver
    if v_viewer = 'gm' or (not v_taken.is_hidden and v_taken.archived_at is null) then
      raise exception 'Ya hay un campo con esa clave' using errcode = '23505';
    end if;
    v_key := left(v_key, 35) || '_' || left(gen_random_uuid()::text, 4);
  end if;

  perform public.sheet_touch_session(v_module.sheet_id);
  v_id := public.sheet_insert_field(v_module, v_key, p_label, p_kind, p_config);
  perform public.sheet_notify(v_module.sheet_id);
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- El orden de los campos tampoco delata lo oculto
-- ---------------------------------------------------------------------------
-- El molde numera todos los campos, ocultos incluidos, y uno nuevo va detrás del último. Quien no es GM
-- recibe de get_sheet una numeración propia, y no lee la tabla la posición guardada ni la config
-- (nombra en sus efectos campos que no ve; get_sheet ya la filtra).
revoke select on public.sheet_fields from authenticated;
grant select (id, world_id, sheet_id, page_id, module_id, key, label, kind, value, formula, origin, is_hidden,
              archived_at, updated_by, created_at, updated_at)
  on public.sheet_fields to authenticated;

-- Igual que en 20261116130000_mini_viewer, salvo la posición de los campos
create or replace function public.get_sheet(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id, p_as_participation);
  v_sheet record;
begin
  if v_viewer is null or (v_viewer = 'mate' and not public.sheet_has_public_module(p_sheet_id)) then
    return null;
  end if;
  select s.id, s.world_id, s.kind, s.participation_id, s.owner_participation_id, s.playthrough_id, s.page_id,
         s.template_id, s.applied_version, s.name as sheet_name, s.portrait_asset_id as sheet_portrait,
         s.duration_kind, s.rounds_left, s.dismissed_at, s.starred, c.name, c.portrait_asset_id,
         pr.display_name, t.name as template_name
  into v_sheet
  from public.character_sheets s
  left join public.participations pa on pa.id = s.owner_participation_id
  left join public.characters c on c.id = pa.character_id
  left join public.profiles pr on pr.id = c.player_user_id
  left join public.sheet_templates t on t.id = s.template_id
  where s.id = p_sheet_id;

  return jsonb_build_object(
    'id', v_sheet.id,
    'worldId', v_sheet.world_id,
    'kind', v_sheet.kind,
    'participationId', v_sheet.participation_id,
    'playthroughId', v_sheet.playthrough_id,
    'pageId', v_sheet.page_id,
    'templateId', v_sheet.template_id,
    'appliedVersion', v_sheet.applied_version,
    'viewer', v_viewer,
    'character', jsonb_build_object(
      'name', case when v_sheet.kind = 'character' then v_sheet.name else v_sheet.sheet_name end,
      'playerName', v_sheet.display_name,
      'portraitAssetId', case when v_sheet.kind = 'character' then v_sheet.portrait_asset_id
                              else v_sheet.sheet_portrait end),
    'mini', case when v_sheet.kind = 'character' then null else jsonb_build_object(
      'name', v_sheet.sheet_name, 'ownerParticipationId', v_sheet.owner_participation_id,
      'ownerCharacterName', v_sheet.name, 'durationKind', v_sheet.duration_kind,
      'roundsLeft', v_sheet.rounds_left, 'dismissed', v_sheet.dismissed_at is not null,
      'starred', v_sheet.starred, 'templateName', v_sheet.template_name) end,
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'key', m.key, 'label', m.label, 'group', m."group", 'hud', m.hud,
               'isPublic', m.is_public, 'position', m.position)
             order by m.position, m.key)
      from public.sheet_modules m
      where m.sheet_id = p_sheet_id and m.archived_at is null
        and (v_viewer <> 'mate' or m.is_public)), '[]'),
    'fields', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'moduleId', f.module_id, 'key', f.key, 'label', f.label,
               'kind', f.kind, 'config', public.status_config_for_viewer(p_sheet_id, f.config, v_viewer), 'value', f.value, 'formula', f.formula,
               'origin', f.origin, 'isHidden', f.is_hidden,
               -- Fuera del GM, numeradas de corrido: un salto diría que hay un campo que no ve
               'position', case when v_viewer = 'gm' then f.position else public.sheet_position(f.n) end)
             order by f.position, f.key)
      from (
        select x.*, row_number() over (partition by x.module_id order by x.position, x.key) as n
        from public.sheet_fields x
        join public.sheet_modules m on m.id = x.module_id
        where x.sheet_id = p_sheet_id and x.archived_at is null and m.archived_at is null
          and (v_viewer = 'gm' or not x.is_hidden)
          and (v_viewer <> 'mate' or m.is_public)
      ) f), '[]'));
end;
$$;

-- ---------------------------------------------------------------------------
-- El registro para deshacer. Sin políticas ni permisos: solo las funciones de abajo.
-- ---------------------------------------------------------------------------
create table public.sheet_imports (
  -- Lo elige el cliente: repetirlo (doble toque) no vuelve a importar
  id uuid primary key,
  seq bigint generated always as identity,
  world_id uuid not null,
  sheet_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  source text not null default 'file' check (source in ('file', 'mcp')),
  -- Lo que había y lo que quedó: {"campos": [{id, antes, despues}], "bloques": [], ...}
  antes jsonb not null,
  -- Lo que nació: {"campos": [...], "bloques": [...], "refs": [...], ...}
  creado jsonb not null,
  resultado jsonb not null,
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  foreign key (sheet_id, world_id) references public.character_sheets (id, world_id) on delete cascade
);
create index sheet_imports_sheet_idx on public.sheet_imports (sheet_id, seq desc);

-- El nombre estable que la IA le puso a cada cosa nueva: repetir una tanda actualiza, no duplica
create table public.sheet_import_refs (
  sheet_id uuid not null,
  world_id uuid not null,
  tipo text not null check (tipo in ('campo', 'objeto', 'habilidad')),
  ref text not null check (char_length(ref) between 1 and 80),
  destino uuid not null,
  primary key (sheet_id, tipo, ref),
  foreign key (sheet_id, world_id) references public.character_sheets (id, world_id) on delete cascade
);

alter table public.sheet_imports enable row level security;
alter table public.sheet_import_refs enable row level security;
revoke all on public.sheet_imports, public.sheet_import_refs from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ayudas internas
-- ---------------------------------------------------------------------------

-- Solo el dueño de una ficha de personaje (ni el GM ni un compañero)
create function public.sheet_import_require_owner(p_sheet_id uuid)
returns public.character_sheets
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets;
begin
  select * into v_sheet from public.character_sheets where id = p_sheet_id;
  if v_sheet.id is null or v_sheet.kind <> 'character'
     or public.sheet_viewer(p_sheet_id) is distinct from 'owner' then
    raise exception 'Solo puedes importar en tu propia ficha' using errcode = '42501';
  end if;
  return v_sheet;
end;
$$;

-- El valor por defecto que el molde le da a un campo (para saber si «está sin tocar»)
create function public.sheet_import_default(p_template_id uuid, p_key text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select f -> 'default'
    from public.sheet_templates t,
         jsonb_array_elements(t.definition -> 'modules') as m,
         jsonb_array_elements(m -> 'fields') as f
    where t.id = p_template_id and f ->> 'key' = p_key
    limit 1), '{}'::jsonb);
$$;

-- 'igual' no cambia nada; 'entra' solo llena lo vacío o lo que está como vino del molde; 'pisa' el resto
create function public.sheet_import_state(p_old jsonb, p_new jsonb, p_default jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_old = p_new then 'igual'
    when exists (
      select 1 from jsonb_object_keys(p_old || p_new) as k
      where (p_old -> k) is distinct from (p_new -> k)
        and coalesce(p_old -> k, 'null') not in ('null'::jsonb, '""'::jsonb, 'false'::jsonb)
        and (p_old -> k) is distinct from (p_default -> k)
    ) then 'pisa'
    else 'entra'
  end;
$$;

-- Qué pasaría con cada línea. No escribe nada; la usan la vista previa y el guardado.
create function public.sheet_import_plan(p_sheet public.character_sheets, p_data jsonb)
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
begin
  if jsonb_typeof(p_data) is distinct from 'object'
     or exists (select 1 from jsonb_object_keys(p_data) as k where k not in ('valores', 'nuevos', 'notas', 'vistos')) then
    raise exception 'La importación no tiene el formato esperado' using errcode = '22023';
  end if;
  v_values := coalesce(p_data -> 'valores', '{}');
  v_new := coalesce(p_data -> 'nuevos', '[]');
  v_notes := coalesce(p_data -> 'notas', '[]');
  if jsonb_typeof(v_values) <> 'object' or jsonb_typeof(v_new) <> 'array' or jsonb_typeof(v_notes) <> 'array'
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
  if jsonb_array_length(v_new) > 300 or jsonb_array_length(v_notes) > 200 then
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

  return jsonb_build_object('valores', v_out_values, 'nuevos', v_out_new, 'notas', v_out_notes);
end;
$$;

-- Texto plano como documento de TipTap: un párrafo, con saltos de línea. Nunca se interpreta.
create function public.sheet_import_rich(p_text text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  with lines as (
    select l.line, l.n
    from regexp_split_to_table(replace(p_text, E'\r', ''), E'\n') with ordinality as l (line, n)
  ), nodes as (
    select n, 0 as part, jsonb_build_object('type', 'hardBreak') as node from lines where n > 1
    union all
    select n, 1, jsonb_build_object('type', 'text', 'text', line) from lines where line <> ''
  )
  select jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_strip_nulls(jsonb_build_object(
      'type', 'paragraph', 'content', (select jsonb_agg(node order by n, part) from nodes))))));
$$;

-- ---------------------------------------------------------------------------
-- Vista previa, importar y deshacer
-- ---------------------------------------------------------------------------
create function public.preview_sheet_import(p_sheet_id uuid, p_data jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.sheet_import_require_owner(p_sheet_id);
begin
  return public.sheet_import_plan(v_sheet, p_data) || jsonb_build_object(
    -- La única que hoy se puede deshacer (la más nueva sin deshacer)
    'ultima', (select jsonb_build_object('id', i.id, 'creada_en', i.created_at)
               from public.sheet_imports i
               where i.sheet_id = p_sheet_id and i.undone_at is null
               order by i.seq desc limit 1));
end;
$$;

create function public.import_sheet(p_sheet_id uuid, p_import_id uuid, p_data jsonb)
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
    select 1 from jsonb_array_elements((v_plan -> 'valores') || (v_plan -> 'nuevos') || (v_plan -> 'notas')) as l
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

  v_result := jsonb_build_object('id', p_import_id, 'campos', v_updated, 'nuevos', v_created, 'notas', v_noted);
  -- Sin cambios no hay nada que deshacer
  if v_updated + v_created + v_noted > 0 then
    perform public.sheet_touch_session(p_sheet_id);
    perform public.sheet_notify(p_sheet_id);
    insert into public.sheet_imports (id, world_id, sheet_id, user_id, antes, creado, resultado)
    values (p_import_id, v_sheet.world_id, p_sheet_id, (select auth.uid()),
            jsonb_build_object('campos', v_fields_before, 'bloques', '[]'::jsonb,
                               'objetos', '[]'::jsonb, 'habilidades', '[]'::jsonb),
            jsonb_build_object('campos', v_fields_new, 'bloques', v_blocks_new, 'refs', v_refs,
                               'objetos', '[]'::jsonb, 'habilidades', '[]'::jsonb),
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

create function public.undo_sheet_import(p_sheet_id uuid, p_import_id uuid)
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

-- Lo interno no se puede llamar desde el cliente
revoke all on function
  public.sheet_merge_field_value(public.sheet_fields, jsonb),
  public.sheet_write_field_value(public.sheet_fields, jsonb),
  public.sheet_insert_field(public.sheet_modules, text, text, public.sheet_field_kind, jsonb),
  public.sheet_import_require_owner(uuid),
  public.sheet_import_default(uuid, text),
  public.sheet_import_state(jsonb, jsonb, jsonb),
  public.sheet_import_plan(public.character_sheets, jsonb),
  public.sheet_import_rich(text)
  from public, anon, authenticated;
revoke all on function public.preview_sheet_import(uuid, jsonb), public.import_sheet(uuid, uuid, jsonb),
  public.undo_sheet_import(uuid, uuid) from public, anon;
grant execute on function public.preview_sheet_import(uuid, jsonb), public.import_sheet(uuid, uuid, jsonb),
  public.undo_sheet_import(uuid, uuid) to authenticated;

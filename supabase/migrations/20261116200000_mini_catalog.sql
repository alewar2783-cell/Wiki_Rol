-- Mini-fichas (FM parte 5), paso 11: el catálogo de modelos. Un modelo es una ficha `model` del mundo (sin partida): el GM
-- los crea, los publica para los jugadores y los borra; un jugador solo ve el nombre, el molde y el nombre de su primer
-- recurso de los públicos, y los invoca para su personaje (la copia es suya y completa). El GM también guarda una
-- mini-ficha como modelo. Hasta 100 modelos por mundo. Un modelo nunca se lee fuera de estas funciones.

-- La carpeta oculta de los modelos de un mundo (si se borró, otra)
alter table public.worlds add column mini_models_folder_id uuid references public.pages (id) on delete set null;

create function public.mini_models_folder_for(p_world_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_folder uuid;
begin
  select p.id into v_folder from public.pages p
  where p.id = (select w.mini_models_folder_id from public.worlds w where w.id = p_world_id) and p.deleted_at is null;
  if v_folder is null then
    insert into public.pages (world_id, kind, title, icon, position)
    values (p_world_id, 'folder', 'Modelos de mini-ficha', '🐾',
            coalesce((select max(p.position) || 'V' from public.pages p
                      where p.world_id = p_world_id and p.parent_id is null), 'a0'))
    returning id into v_folder;
    update public.worlds set mini_models_folder_id = v_folder where id = p_world_id;
  end if;
  return v_folder;
end;
$$;

-- Un modelo vacío con su página de notas (interna): el límite de 100 se comprueba con el mundo bloqueado
create function public.model_create_empty(p_world_id uuid, p_name text, p_template_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_template public.sheet_templates;
  v_folder uuid;
  v_page uuid;
  v_sheet uuid;
begin
  if char_length(v_name) not between 1 and 80 then
    raise exception 'El nombre va de 1 a 80 letras' using errcode = '22023';
  end if;
  if p_template_id is not null then
    select * into v_template from public.sheet_templates t
    where t.id = p_template_id and t.world_id = p_world_id and t.kind = 'mini';
    if v_template.id is null then
      raise exception 'Ese molde no sirve para una mini-ficha' using errcode = '22023';
    end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('model:' || p_world_id::text, 0));
  if (select count(*) from public.character_sheets s where s.kind = 'model' and s.world_id = p_world_id) >= 100 then
    raise exception 'model_limit' using errcode = 'P0001', hint = 'El mundo ya tiene 100 modelos.';
  end if;
  v_folder := public.mini_models_folder_for(p_world_id);
  insert into public.pages (world_id, parent_id, title, icon, position)
  values (p_world_id, v_folder, left('Modelo: ' || v_name, 200), '🐾',
          coalesce((select max(p.position) || 'V' from public.pages p where p.parent_id = v_folder), 'a0'))
  returning id into v_page;
  insert into public.character_sheets (world_id, kind, name, template_id, applied_version, page_id, position)
  values (p_world_id, 'model', v_name, v_template.id, coalesce(v_template.version, 1), v_page,
          public.sheet_position((select count(*) + 1 from public.character_sheets s
                                 where s.kind = 'model' and s.world_id = p_world_id)))
  returning id into v_sheet;
  return v_sheet;
end;
$$;

-- El modelo que el GM maneja (bloqueado)
create function public.model_lock_gm(p_sheet_id uuid)
returns public.character_sheets
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets;
begin
  select * into v_sheet from public.character_sheets where id = p_sheet_id and kind = 'model' for update;
  if v_sheet.id is null or not (v_sheet.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM maneja los modelos' using errcode = '42501';
  end if;
  return v_sheet;
end;
$$;

revoke all on function public.mini_models_folder_for(uuid), public.model_create_empty(uuid, text, uuid),
  public.model_lock_gm(uuid) from public, anon, authenticated;

create function public.create_world_mini(p_world_id uuid, p_name text, p_template_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_template public.sheet_templates;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM crea modelos' using errcode = '42501';
  end if;
  select * into v_template from public.sheet_templates t
  where t.id = p_template_id and t.world_id = p_world_id and t.kind = 'mini';
  if v_template.id is null then
    raise exception 'Ese molde no sirve para una mini-ficha' using errcode = '22023';
  end if;
  v_id := public.model_create_empty(p_world_id, p_name, p_template_id);
  perform public.sheet_add_from_definition(v_id, v_template.definition);
  return v_id;
end;
$$;

create function public.set_world_mini_public(p_sheet_id uuid, p_public boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.model_lock_gm(p_sheet_id);
  update public.character_sheets set is_public = coalesce(p_public, false), updated_at = now() where id = p_sheet_id;
end;
$$;

-- Borrar un modelo es definitivo, con su página, la de sus objetos y la de sus habilidades; las copias no cambian
create function public.delete_world_mini(p_sheet_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets := public.model_lock_gm(p_sheet_id);
begin
  delete from public.pages
  where id in (select i.page_id from public.sheet_items i where i.sheet_id = p_sheet_id and i.page_id is not null)
     or id in (select a.page_id from public.sheet_abilities a where a.sheet_id = p_sheet_id and a.page_id is not null);
  delete from public.character_sheets where id = p_sheet_id;
  delete from public.pages where id = v_sheet.page_id;
end;
$$;

-- Los modelos del mundo: el GM, todos y con su marca de público; un jugador, solo los públicos y solo su resumen
create function public.get_world_minis(p_world_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_gm boolean := p_world_id = any (public.my_gm_world_ids());
begin
  if not (p_world_id = any (public.my_world_ids())) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(
             jsonb_build_object(
               'id', s.id,
               'name', s.name,
               'templateName', t.name,
               'primaryResourceLabel', (
                 select f.label from public.sheet_fields f
                 join public.sheet_modules m on m.id = f.module_id and m.sheet_id = f.sheet_id
                 where f.sheet_id = s.id and f.kind = 'resource' and f.archived_at is null
                   and m.archived_at is null and (v_gm or not f.is_hidden)
                 order by m.position, f.position limit 1))
             || case when v_gm then jsonb_build_object('isPublic', s.is_public) else '{}'::jsonb end
             order by s.name, s.id)
    from public.character_sheets s
    left join public.sheet_templates t on t.id = s.template_id
    where s.world_id = p_world_id and s.kind = 'model' and (v_gm or s.is_public)), '[]'::jsonb);
end;
$$;

-- Invocar un modelo: una mini-ficha nueva, completa y propia. Un jugador solo invoca modelos públicos y solo para su
-- personaje; el GM invoca cualquiera, con dueño opcional. Los permisos y los límites son los de crear una mini-ficha.
create function public.take_world_mini(p_playthrough_id uuid, p_model_id uuid, p_owner_participation_id uuid default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_model public.character_sheets;
  v_world uuid;
  v_new uuid;
begin
  select * into v_model from public.character_sheets where id = p_model_id and kind = 'model';
  select pt.world_id into v_world from public.playthroughs pt where pt.id = p_playthrough_id;
  if v_model.id is null or v_world is distinct from v_model.world_id or not (v_world = any (public.my_world_ids())) then
    raise exception 'Ese modelo no existe' using errcode = '42501';
  end if;
  if not (v_world = any (public.my_gm_world_ids())) and not v_model.is_public then
    raise exception 'Ese modelo no es público' using errcode = '42501';
  end if;
  v_new := public.create_mini_sheet(p_playthrough_id, v_model.name, v_model.template_id, p_owner_participation_id);
  -- create_mini_sheet armó los módulos del molde: se reemplazan por una copia exacta del modelo
  delete from public.sheet_modules where sheet_id = v_new;
  perform public.sheet_copy_content(p_model_id, v_new);
  update public.character_sheets set source_model_id = p_model_id where id = v_new;
  perform public.mini_sync_pages(v_new);
  perform public.mini_notify_owner((select s.owner_participation_id from public.character_sheets s where s.id = v_new));
  return v_new;
end;
$$;

-- Guardar una mini-ficha como modelo (solo el GM): una copia completa y no pública
create function public.save_mini_as_model(p_sheet_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_mini public.character_sheets;
  v_id uuid;
begin
  select * into v_mini from public.character_sheets where id = p_sheet_id and kind = 'mini';
  if v_mini.id is null or not (v_mini.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM guarda modelos' using errcode = '42501';
  end if;
  v_id := public.model_create_empty(v_mini.world_id, v_mini.name, null);
  perform public.sheet_copy_content(p_sheet_id, v_id);
  return v_id;
end;
$$;

revoke all on function public.create_world_mini(uuid, text, uuid), public.set_world_mini_public(uuid, boolean),
  public.delete_world_mini(uuid), public.get_world_minis(uuid), public.take_world_mini(uuid, uuid, uuid),
  public.save_mini_as_model(uuid) from public, anon;
grant execute on function public.create_world_mini(uuid, text, uuid), public.set_world_mini_public(uuid, boolean),
  public.delete_world_mini(uuid), public.get_world_minis(uuid), public.take_world_mini(uuid, uuid, uuid),
  public.save_mini_as_model(uuid) to authenticated;

-- F4.4: plantillas (TPL-01..04, DATA_MODEL §3.6).
--
-- Una plantilla es una COPIA de una página: su árbol de bloques (con su visibilidad), sus
-- propiedades sueltas con su valor por defecto, sus pestañas de imagen (vacías) y los valores
-- de las columnas de su colección (por la clave de la columna). Al usarla se crea una página
-- nueva, oculta como todas (R-06) e independiente: cambiar la plantilla no la cambia (TPL-03).
-- Solo el GM ve y usa plantillas (PERMISSIONS §2).

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  icon text check (icon is null or char_length(icon) <= 16),
  -- colección para la que se pensó (informativo; se guarda al hacerla desde una entrada)
  collection_id uuid,
  blocks jsonb not null default '[]' check (jsonb_typeof(blocks) = 'array'),
  infobox jsonb not null default '{}' check (jsonb_typeof(infobox) = 'object'),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  unique (world_id, name),
  foreign key (collection_id, world_id) references public.collections (id, world_id)
    on delete set null (collection_id)
);

create trigger templates_set_updated_at before update on public.templates
  for each row execute function public.set_updated_at();
create trigger templates_audit after insert or update or delete on public.templates
  for each row execute function public.audit_row();

alter table public.templates enable row level security;
create policy templates_gm on public.templates for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
revoke all on public.templates from anon, authenticated;
grant select, delete on public.templates to authenticated;
grant update (name, icon) on public.templates to authenticated;

-- Plantilla por defecto de las entradas nuevas de una colección (TPL-04)
alter table public.collections add column default_template_id uuid;
alter table public.collections add constraint collections_default_template_fkey
  foreign key (default_template_id, world_id) references public.templates (id, world_id)
  on delete set null (default_template_id);
grant select (default_template_id), update (default_template_id) on public.collections to authenticated;

-- De qué plantilla salió una página (informativo)
alter table public.pages add column template_id uuid references public.templates (id) on delete set null;
grant select (template_id) on public.pages to authenticated;

-- Las audiencias de una visibilidad guardada que siguen existiendo en el mundo (una partida o
-- un personaje pudo borrarse desde que se hizo la plantilla)
create function public.template_audiences(p_world_id uuid, p_ids jsonb)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(a::uuid), '{}')
  from jsonb_array_elements_text(case when jsonb_typeof(p_ids) = 'array' then p_ids else '[]' end) as a
  where public.is_uuid(a) and public.audiences_belong_to_world(p_world_id, array[a::uuid]);
$$;

-- ---------------------------------------------------------------------------
-- "Guardar página como plantilla" (TPL-01, TPL-02). Si ya hay una con ese nombre, se reemplaza.
-- ---------------------------------------------------------------------------
create function public.save_page_as_template(p_page_id uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.assert_page_gm(p_page_id);
  v_page record;
  v_blocks jsonb;
  v_infobox jsonb;
  v_id uuid;
begin
  if length(btrim(coalesce(p_name, ''))) not between 1 and 80 then
    raise exception 'La plantilla necesita un nombre' using errcode = '22023';
  end if;
  select p.icon, p.collection_id into v_page from public.pages p where p.id = p_page_id;

  -- Bloques por niveles (los padres antes que sus hijos), sin los de la papelera
  with recursive tree as (
    select b.*, 0 as depth from public.blocks b
    where b.page_id = p_page_id and b.parent_block_id is null and b.deleted_at is null
    union all
    select b.*, t.depth + 1 from public.blocks b join tree t on b.parent_block_id = t.id
    where b.deleted_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', t.id, 'parent_block_id', t.parent_block_id, 'type', t.type, 'content', t.content,
           'props', t.props, 'position', t.position, 'visibility', t.visibility,
           'visible_to', to_jsonb(t.visible_to)) order by t.depth, t.position, t.id), '[]')
  into v_blocks from tree t;

  v_infobox := jsonb_build_object(
    'properties', coalesce((
      select jsonb_agg(jsonb_build_object(
               'key', d.key, 'label', d.label, 'type', d.type, 'config', d.config,
               'section', d.section, 'position', d.position, 'visibility', d.visibility,
               'visible_to', to_jsonb(d.visible_to), 'value', v.value,
               'value_visibility', v.visibility, 'value_visible_to', to_jsonb(v.visible_to))
             order by d.position, d.id)
      from public.property_definitions d
      left join public.page_property_values v on v.property_id = d.id and v.page_id = p_page_id
      where d.page_id = p_page_id), '[]'),
    -- pestañas de imagen vacías: la plantilla guarda el nombre, no la imagen (TPL-02)
    'images', coalesce((
      select jsonb_agg(jsonb_build_object(
               'label', i.label, 'caption', i.caption, 'position', i.position,
               'visibility', i.visibility, 'visible_to', to_jsonb(i.visible_to))
             order by i.position, i.id)
      from public.infobox_images i where i.page_id = p_page_id), '[]'),
    -- valores de las columnas de su colección, por la clave de la columna
    'cells', coalesce((
      select jsonb_object_agg(d.key, v.value)
      from public.page_property_values v
      join public.property_definitions d on d.id = v.property_id
      where v.page_id = p_page_id and d.collection_id is not null
        and d.collection_id = v_page.collection_id), '{}'));

  insert into public.templates (world_id, name, icon, collection_id, blocks, infobox)
  values (v_world, btrim(p_name), v_page.icon, v_page.collection_id, v_blocks, v_infobox)
  on conflict (world_id, name) do update set
    icon = excluded.icon, collection_id = excluded.collection_id,
    blocks = excluded.blocks, infobox = excluded.infobox
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- "Nueva página desde plantilla" (TPL-03). Con p_collection_id la página es una entrada de
-- esa colección (en su carpeta); si no, va en p_parent_id (y si esa carpeta es una colección,
-- también es su entrada). Devuelve el id de la página nueva.
-- ---------------------------------------------------------------------------
create function public.create_page_from_template(
  p_template_id uuid,
  p_title text,
  p_parent_id uuid default null,
  p_collection_id uuid default null,
  p_position text default 'a0'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.templates;
  v_world uuid;
  v_page uuid := gen_random_uuid();
  v_parent uuid := p_parent_id;
  v_collection uuid := p_collection_id;
  v_map jsonb := '{}';
  v_item jsonb;
  v_new uuid;
begin
  select * into v_t from public.templates where id = p_template_id;
  if v_t.id is null or not (v_t.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede usar plantillas de su mundo' using errcode = '42501';
  end if;
  v_world := v_t.world_id;
  if length(btrim(coalesce(p_title, ''))) not between 1 and 200 then
    raise exception 'La página necesita un título' using errcode = '22023';
  end if;
  if v_collection is not null then
    select c.root_page_id into v_parent from public.collections c
    where c.id = v_collection and c.world_id = v_world;
    if v_parent is null then
      raise exception 'Esa colección no es de este mundo' using errcode = '22023';
    end if;
  elsif v_parent is not null then
    if not exists (select 1 from public.pages where id = v_parent and world_id = v_world) then
      raise exception 'Esa carpeta no es de este mundo' using errcode = '22023';
    end if;
    select c.id into v_collection from public.collections c where c.root_page_id = v_parent;
  end if;

  -- La página nace oculta (R-06)
  insert into public.pages (id, world_id, parent_id, collection_id, title, icon, position, template_id)
  values (v_page, v_world, v_parent, v_collection, btrim(p_title), v_t.icon,
          coalesce(nullif(p_position, ''), 'a0'), v_t.id);

  -- Bloques con ids nuevos (los padres van antes, así el hijo ya sabe el id nuevo de su padre)
  for v_item in select * from jsonb_array_elements(v_t.blocks) loop
    v_new := gen_random_uuid();
    v_map := v_map || jsonb_build_object(v_item ->> 'id', v_new);
    insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, props, position,
                               visibility, visible_to)
    values (v_new, v_world, v_page, (v_map ->> (v_item ->> 'parent_block_id'))::uuid,
            v_item ->> 'type', coalesce(v_item -> 'content', '{}'), coalesce(v_item -> 'props', '{}'),
            coalesce(v_item ->> 'position', 'a0'),
            coalesce((v_item ->> 'visibility')::public.visibility_level, 'all'),
            public.template_audiences(v_world, v_item -> 'visible_to'));
  end loop;

  -- Propiedades sueltas con su valor por defecto
  for v_item in select * from jsonb_array_elements(coalesce(v_t.infobox -> 'properties', '[]')) loop
    v_new := gen_random_uuid();
    insert into public.property_definitions (id, world_id, page_id, key, label, type, config, section,
                                             position, visibility, visible_to)
    values (v_new, v_world, v_page, v_item ->> 'key', v_item ->> 'label',
            (v_item ->> 'type')::public.property_type, coalesce(v_item -> 'config', '{}'),
            v_item ->> 'section', coalesce(v_item ->> 'position', 'a0'),
            coalesce((v_item ->> 'visibility')::public.visibility_level, 'all'),
            public.template_audiences(v_world, v_item -> 'visible_to'));
    if jsonb_typeof(v_item -> 'value') = 'object' then
      insert into public.page_property_values (world_id, page_id, property_id, value, visibility, visible_to)
      values (v_world, v_page, v_new, v_item -> 'value',
              coalesce((v_item ->> 'value_visibility')::public.visibility_level, 'all'),
              public.template_audiences(v_world, v_item -> 'value_visible_to'));
    end if;
  end loop;

  insert into public.infobox_images (world_id, page_id, label, caption, position, visibility, visible_to)
  select v_world, v_page, x ->> 'label', x ->> 'caption', coalesce(x ->> 'position', 'a0'),
         coalesce((x ->> 'visibility')::public.visibility_level, 'all'),
         public.template_audiences(v_world, x -> 'visible_to')
  from jsonb_array_elements(coalesce(v_t.infobox -> 'images', '[]')) as x;

  -- Valores de columnas: los de las columnas de su colección con la misma clave
  if v_collection is not null then
    insert into public.page_property_values (world_id, page_id, property_id, value)
    select v_world, v_page, d.id, c.value
    from jsonb_each(coalesce(v_t.infobox -> 'cells', '{}')) as c(k, value)
    join public.property_definitions d on d.collection_id = v_collection and d.key = c.k
    where jsonb_typeof(c.value) = 'object';
  end if;
  return v_page;
end;
$$;

revoke execute on function public.template_audiences(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.save_page_as_template(uuid, text),
  public.create_page_from_template(uuid, text, uuid, uuid, text)
  from public, anon;
grant execute on function public.save_page_as_template(uuid, text),
  public.create_page_from_template(uuid, text, uuid, uuid, text)
  to authenticated;

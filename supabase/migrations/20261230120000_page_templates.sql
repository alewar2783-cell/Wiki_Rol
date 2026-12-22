-- Plantillas de página, etapa 4 del plan (M1): tipo, «la habitual», descripción, editar en un borrador oculto, duplicar,
-- guardar una página sobre una plantilla por su id y crear desde contenido (la base de fábrica y lo importado).
--
-- Seguridad: las plantillas siguen siendo SOLO del GM (RLS de `templates`). Toda función responde lo mismo, 42501, a un
-- jugador, a alguien de otro mundo y con un id que no existe. Además un jugador deja de poder leer `pages.template_id`:
-- dos páginas con el mismo id delataban que habían salido de la misma plantilla.
--
-- El borrador es una página interna (`kind = 'item'`, como la de un objeto): ya queda fuera del árbol, la búsqueda, el
-- grafo, los enlaces, los avisos y la papelera. Un CHECK impide revelarla o convertirla en una página común.
--
-- Solo suma: la versión anterior de la aplicación funciona igual con esta migración puesta (`save_page_as_template` y
-- `create_page_from_template` no cambian, y ninguna versión lee `pages.template_id` desde la aplicación).
-- Volver atrás (nada de lo que había se pierde):
--   delete from public.pages where draft_template_id is not null;
--   drop function public.get_page_templates(uuid), public.get_template_draft(uuid), public.discard_template_draft(uuid),
--     public.open_template_draft(uuid), public.set_default_page_template(uuid, boolean),
--     public.duplicate_page_template(uuid), public.save_page_over_template(uuid, uuid),
--     public.save_page_as_new_template(uuid, text, text),
--     public.create_page_template(uuid, text, text, jsonb, text, text, text), public.page_template_content(uuid),
--     public.assert_page_template_gm(uuid);
--   alter table public.pages drop column draft_template_id;
--   alter table public.templates drop column kind, drop column is_default, drop column description, drop column base_key;
--   drop function public.templates_check_limit() cascade, public.templates_fill_kind() cascade,
--     public.template_kind_for_name(text);
--   grant select (template_id) on public.pages to authenticated;

-- ---------------------------------------------------------------------------
-- Columnas nuevas
-- ---------------------------------------------------------------------------
-- Los tipos del menú «Tarjeta» se llamaban igual que su plantilla: el nombre dice de qué tipo era.
create function public.template_kind_for_name(p_name text)
returns text
language sql
stable
set search_path = ''
as $$
  select case lower(public.f_unaccent(btrim(coalesce(p_name, ''))))
    when 'personaje' then 'character'
    when 'lugar' then 'place'
    when 'objeto' then 'item'
    when 'conocimiento' then 'knowledge'
    when 'mecanica' then 'mechanic'
    when 'criatura' then 'creature'
    when 'evento' then 'event'
    when 'faccion' then 'faction'
    else 'other'
  end;
$$;

alter table public.templates
  add column kind text check (kind in (
    'character', 'place', 'item', 'knowledge', 'mechanic', 'creature', 'event', 'faction', 'session', 'other')),
  add column is_default boolean not null default false,
  add column description text not null default '' check (char_length(description) <= 300),
  -- cuál es dentro de la base de fábrica: volver a cargarla no la repite aunque el GM le cambie el nombre
  add column base_key text check (length(base_key) between 1 and 60);

-- Las que ya existen toman el tipo de su nombre, una sola vez. La habitual es la que usaba el menú: la primera por nombre.
update public.templates set kind = public.template_kind_for_name(name);
update public.templates t set is_default = true
from (
  select distinct on (world_id, kind) id from public.templates
  where kind <> 'other' order by world_id, kind, name, id
) first_one
where t.id = first_one.id;

alter table public.templates alter column kind set not null;
alter table public.templates add constraint templates_default_has_kind check (not is_default or kind <> 'other');
create unique index templates_default_key on public.templates (world_id, kind) where is_default;
create unique index templates_base_key on public.templates (world_id, base_key) where base_key is not null;

-- Sin tipo dicho (la versión anterior de la aplicación) lo da el nombre. La primera de un tipo pasa a ser la habitual, y
-- cambiar de tipo no le quita el lugar a la habitual del otro.
-- DEFINER: `template_kind_for_name` no se puede llamar desde afuera y hay que ver todas las del mundo.
create function public.templates_fill_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.kind := coalesce(new.kind, public.template_kind_for_name(new.name));
  if tg_op = 'INSERT' or new.kind <> old.kind then
    new.is_default := new.kind <> 'other' and not exists (
      select 1 from public.templates t
      where t.world_id = new.world_id and t.kind = new.kind and t.id <> new.id);
  end if;
  return new;
end;
$$;
create trigger templates_fill_kind before insert or update of kind on public.templates
  for each row execute function public.templates_fill_kind();

-- Tope por mundo: 200 plantillas. Se mira después de la RLS y de los permisos: un jugador recibe siempre 42501.
create function public.templates_check_limit()
returns trigger
language plpgsql
security definer -- DEFINER: cuenta todas las del mundo, sin depender de quién inserta
set search_path = ''
as $$
declare
  v_world uuid;
begin
  for v_world in select distinct world_id from added order by world_id loop
    -- dos altas a la vez no pasan el tope juntas
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('templates' || v_world::text, 0));
    if (select count(*) from public.templates where world_id = v_world) > 200 then
      raise exception 'Este mundo ya tiene el máximo de plantillas (200)' using errcode = '54000';
    end if;
  end loop;
  return null;
end;
$$;
create trigger templates_limit after insert on public.templates
  referencing new table as added for each statement execute function public.templates_check_limit();

grant update (kind, description) on public.templates to authenticated;

-- El borrador con el que se edita una plantilla: una página interna, uno por plantilla y siempre «solo GM».
-- Sin permiso de lectura para la aplicación: el GM lo sabe por `get_template_draft`.
alter table public.pages add column draft_template_id uuid references public.templates (id) on delete cascade;
create unique index pages_draft_template_key on public.pages (draft_template_id) where draft_template_id is not null;
alter table public.pages add constraint pages_draft_is_hidden
  check (draft_template_id is null or (kind = 'item' and visibility = 'gm'));

-- De qué plantilla salió una página ya no lo puede leer (ni filtrar por eso) nadie desde afuera: el GM recibe el conteo por
-- `get_page_templates`.
revoke select (template_id) on public.pages from authenticated;
create index pages_template_idx on public.pages (template_id) where template_id is not null;

-- ---------------------------------------------------------------------------
-- Internas
-- ---------------------------------------------------------------------------
-- DEFINER: mira la plantilla sin RLS para responder lo mismo si no existe, si es de otro mundo o si no sos el GM.
create function public.assert_page_template_gm(p_template_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select t.world_id into v_world from public.templates t
  where t.id = p_template_id and t.world_id = any (public.my_gm_world_ids());
  if v_world is null then
    raise exception 'Solo el GM puede usar plantillas de su mundo' using errcode = '42501';
  end if;
  return v_world;
end;
$$;

-- DEFINER: interna; quien la llama ya comprobó que es el GM. Lo mismo que copia `save_page_as_template`, sin las columnas de
-- la colección.
create function public.page_template_content(p_page_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with recursive tree as (
    -- los padres antes que sus hijos, sin los de la papelera
    select b.*, 0 as depth from public.blocks b
    where b.page_id = p_page_id and b.parent_block_id is null and b.deleted_at is null
    union all
    select b.*, t.depth + 1 from public.blocks b join tree t on b.parent_block_id = t.id
    where b.deleted_at is null
  )
  select jsonb_build_object(
    'blocks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'parent_block_id', t.parent_block_id, 'type', t.type, 'content', t.content,
               'props', t.props, 'position', t.position, 'visibility', t.visibility,
               'visible_to', to_jsonb(t.visible_to)) order by t.depth, t.position, t.id)
      from tree t), '[]'),
    'infobox', jsonb_build_object(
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
      'images', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'label', i.label, 'caption', i.caption, 'position', i.position,
                 'visibility', i.visibility, 'visible_to', to_jsonb(i.visible_to))
               order by i.position, i.id)
        from public.infobox_images i where i.page_id = p_page_id), '[]')));
$$;

-- ---------------------------------------------------------------------------
-- Crear
-- ---------------------------------------------------------------------------
-- Desde contenido: { "blocks": [...], "infobox": { "properties": [...], "images": [...] } }, con la misma forma que guarda
-- `templates`. La aplicación ya lo validó y le quitó lo que era de otro mundo; la base no se fía: se queda solo con las
-- claves que conoce, todo lo que no sea para todos pasa a «solo GM», y prueba a usar la plantilla antes de darla por buena
-- (así valen todas las reglas de páginas, bloques e Infobox, sin copiarlas acá).
-- DEFINER: `authenticated` no puede insertar plantillas.
create function public.create_page_template(
  p_world_id uuid,
  p_name text,
  p_kind text,
  p_content jsonb default '{}',
  p_description text default '',
  p_icon text default null,
  p_base_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_blocks jsonb := coalesce(p_content -> 'blocks', '[]');
  v_properties jsonb := coalesce(p_content #> '{infobox,properties}', '[]');
  v_images jsonb := coalesce(p_content #> '{infobox,images}', '[]');
  v_id uuid;
begin
  if p_world_id is null or not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede usar plantillas de su mundo' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_name, ''))) not between 1 and 80 then
    raise exception 'La plantilla necesita un nombre' using errcode = '22023';
  end if;
  if jsonb_typeof(p_content) is distinct from 'object' or octet_length(p_content::text) > 300000
     or jsonb_typeof(v_blocks) <> 'array' or jsonb_typeof(v_properties) <> 'array'
     or jsonb_typeof(v_images) <> 'array' then
    raise exception 'El contenido de la plantilla no es válido' using errcode = '22023';
  end if;
  if jsonb_array_length(v_blocks) > 500 or jsonb_array_length(v_properties) > 100
     or jsonb_array_length(v_images) > 20
     -- cada bloque con un id propio, y su contenedor antes que él
     or exists (
       select 1 from jsonb_array_elements(v_blocks) with ordinality as b(x, n)
       where coalesce(x ->> 'id', '') = ''
          or exists (select 1 from jsonb_array_elements(v_blocks) with ordinality as o(x, n)
                     where o.n < b.n and o.x ->> 'id' = b.x ->> 'id')
          or (b.x ->> 'parent_block_id' is not null and not exists (
                select 1 from jsonb_array_elements(v_blocks) with ordinality as o(x, n)
                where o.n < b.n and o.x ->> 'id' = b.x ->> 'parent_block_id'))) then
    raise exception 'El contenido de la plantilla no es válido' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x ->> 'id', 'parent_block_id', x ->> 'parent_block_id', 'type', x ->> 'type',
           'content', coalesce(x -> 'content', '{}'), 'props', coalesce(x -> 'props', '{}'),
           'position', coalesce(x ->> 'position', 'a0'),
           'visibility', case when x ->> 'visibility' = 'all' then 'all' else 'gm' end,
           'visible_to', '[]'::jsonb) order by n), '[]')
  into v_blocks from jsonb_array_elements(v_blocks) with ordinality as b(x, n);
  select coalesce(jsonb_agg(jsonb_build_object(
           'key', x ->> 'key', 'label', x ->> 'label', 'type', x ->> 'type',
           'config', coalesce(x -> 'config', '{}'), 'section', x ->> 'section',
           'position', coalesce(x ->> 'position', 'a0'),
           'visibility', case when x ->> 'visibility' = 'all' then 'all' else 'gm' end,
           'visible_to', '[]'::jsonb, 'value', x -> 'value',
           'value_visibility', case when x ->> 'value_visibility' = 'all' then 'all' else 'gm' end,
           'value_visible_to', '[]'::jsonb) order by n), '[]')
  into v_properties from jsonb_array_elements(v_properties) with ordinality as p(x, n);
  select coalesce(jsonb_agg(jsonb_build_object(
           'label', x ->> 'label', 'caption', x ->> 'caption', 'position', coalesce(x ->> 'position', 'a0'),
           'visibility', case when x ->> 'visibility' = 'all' then 'all' else 'gm' end,
           'visible_to', '[]'::jsonb) order by n), '[]')
  into v_images from jsonb_array_elements(v_images) with ordinality as i(x, n);

  insert into public.templates (world_id, name, icon, kind, description, base_key, blocks, infobox)
  values (p_world_id, btrim(p_name), nullif(btrim(coalesce(p_icon, '')), ''), coalesce(p_kind, 'other'),
          btrim(coalesce(p_description, '')), p_base_key, v_blocks,
          jsonb_build_object('properties', v_properties, 'images', v_images, 'cells', '{}'::jsonb))
  returning id into v_id;

  -- Una página de prueba, que se deshace siempre
  begin
    perform public.instantiate_template(v_id, p_name);
    raise exception 'prueba' using errcode = 'TPLOK';
  exception
    when sqlstate 'TPLOK' then null;
    when others then
      raise exception 'El contenido de la plantilla no es válido' using errcode = '22023';
  end;
  return v_id;
end;
$$;

-- «Guardar como plantilla» sin pisar otra: un nombre repetido es un error (23505), nunca un reemplazo.
-- DEFINER: `authenticated` no puede insertar plantillas.
create function public.save_page_as_new_template(p_page_id uuid, p_name text, p_kind text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.assert_page_gm(p_page_id);
begin
  if exists (select 1 from public.templates t where t.world_id = v_world and t.name = btrim(coalesce(p_name, ''))) then
    raise exception 'Ya hay una plantilla con ese nombre' using errcode = '23505';
  end if;
  declare
    v_id uuid := public.save_page_as_template(p_page_id, p_name);
  begin
    if p_kind is not null then
      update public.templates set kind = p_kind where id = v_id and kind <> p_kind;
    end if;
    return v_id;
  end;
end;
$$;

-- Duplicar: una copia con nombre propio («Lugar (2)»), de la misma colección y expansión. Nunca es la habitual si ya hay una.
-- DEFINER: `authenticated` no puede insertar plantillas.
create function public.duplicate_page_template(p_template_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.assert_page_template_gm(p_template_id);
  v_base text;
  v_name text;
  v_n integer := 2;
  v_id uuid;
begin
  select regexp_replace(t.name, ' \(\d+\)$', '') into v_base from public.templates t where t.id = p_template_id;
  loop
    v_name := left(v_base, 74) || ' (' || v_n || ')';
    exit when not exists (select 1 from public.templates t where t.world_id = v_world and t.name = v_name);
    v_n := v_n + 1;
  end loop;
  insert into public.templates (world_id, name, icon, kind, description, collection_id, expansion_id, blocks, infobox)
  select t.world_id, v_name, t.icon, t.kind, t.description, t.collection_id, t.expansion_id, t.blocks, t.infobox
  from public.templates t where t.id = p_template_id
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Editar
-- ---------------------------------------------------------------------------
-- Guardar una página sobre una plantilla, por su id: cambia el contenido y el ícono, y conserva el nombre, el tipo, la
-- colección, la expansión y los valores de las columnas. Si la página era su borrador, se va con esto.
-- DEFINER: `authenticated` no puede cambiar el contenido de una plantilla.
create function public.save_page_over_template(p_page_id uuid, p_template_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.assert_page_template_gm(p_template_id);
  v_page record;
  v_content jsonb;
begin
  select p.world_id, p.icon, p.draft_template_id into v_page
  from public.pages p where p.id = p_page_id and p.deleted_at is null;
  if v_page.world_id is distinct from v_world then
    raise exception 'Solo el GM puede usar plantillas de su mundo' using errcode = '42501';
  end if;
  if v_page.draft_template_id is not null and v_page.draft_template_id <> p_template_id then
    raise exception 'Ese borrador es de otra plantilla' using errcode = '22023';
  end if;
  v_content := public.page_template_content(p_page_id);
  update public.templates t set
    icon = v_page.icon,
    blocks = v_content -> 'blocks',
    infobox = (v_content -> 'infobox') || jsonb_build_object('cells', coalesce(t.infobox -> 'cells', '{}'))
  where t.id = p_template_id;
  if v_page.draft_template_id is not null then
    delete from public.pages where id = p_page_id;
  end if;
  return p_template_id;
end;
$$;

-- Abrir el borrador de una plantilla: el que quedó empezado o, si no hay, uno nuevo.
-- DEFINER: crea la página interna, que `authenticated` no puede marcar como borrador.
create function public.open_template_draft(p_template_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page uuid;
  v_deleted timestamptz;
begin
  perform public.assert_page_template_gm(p_template_id);
  perform 1 from public.templates t where t.id = p_template_id for update; -- dos clics seguidos no abren dos
  select p.id, p.deleted_at into v_page, v_deleted from public.pages p where p.draft_template_id = p_template_id;
  if v_page is not null and v_deleted is null then
    return v_page;
  end if;
  delete from public.pages where id = v_page;
  v_page := public.instantiate_template(p_template_id, (select t.name from public.templates t where t.id = p_template_id));
  -- no cuenta como una página hecha con la plantilla
  update public.pages set kind = 'item', draft_template_id = p_template_id, template_id = null where id = v_page;
  return v_page;
end;
$$;

-- DEFINER: borra la página interna; solo si de verdad es un borrador.
create function public.discard_template_draft(p_page_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_page_gm(p_page_id);
  delete from public.pages where id = p_page_id and draft_template_id is not null;
end;
$$;

-- De qué plantilla es un borrador. Nulo si no es un borrador, si no existe o si no sos el GM: la misma respuesta.
-- DEFINER: `draft_template_id` no se lee desde afuera.
create function public.get_template_draft(p_page_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('templateId', t.id, 'name', t.name)
  from public.pages p join public.templates t on t.id = p.draft_template_id
  where p.id = p_page_id and p.deleted_at is null and t.world_id = any (public.my_gm_world_ids());
$$;

-- «La habitual»: la que usa el menú Tarjeta para su tipo. Una por tipo y mundo.
-- DEFINER: `is_default` no se cambia desde afuera, para que nunca haya dos.
create function public.set_default_page_template(p_template_id uuid, p_on boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.assert_page_template_gm(p_template_id);
  v_kind text;
begin
  select t.kind into v_kind from public.templates t where t.id = p_template_id;
  if v_kind = 'other' then
    raise exception 'Esa plantilla no tiene un tipo' using errcode = '22023';
  end if;
  update public.templates set is_default = false
  where world_id = v_world and kind = v_kind and is_default and (id <> p_template_id or not p_on);
  if p_on then
    update public.templates set is_default = true where id = p_template_id and not is_default;
  end if;
end;
$$;

-- Las plantillas de un mundo con su resumen y cuántas páginas salieron de cada una (sin contar la papelera).
-- DEFINER: cuenta por `pages.template_id`, que no se lee desde afuera. A quien no es el GM, una lista vacía.
create function public.get_page_templates(p_world_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', t.id, 'name', t.name, 'icon', t.icon, 'collectionId', t.collection_id, 'kind', t.kind,
           'isDefault', t.is_default, 'description', t.description,
           'fields', jsonb_array_length(coalesce(t.infobox -> 'properties', '[]')),
           'sections', (select count(*) from jsonb_array_elements(t.blocks) b where b ->> 'type' in ('heading', 'panel')),
           'uses', (select count(*) from public.pages p where p.template_id = t.id and p.deleted_at is null),
           'hasDraft', exists (select 1 from public.pages p where p.draft_template_id = t.id and p.deleted_at is null))
         order by t.name, t.id), '[]')
  from public.templates t
  where t.world_id = p_world_id and t.world_id = any (public.my_gm_world_ids());
$$;

revoke execute on function public.template_kind_for_name(text), public.templates_fill_kind(),
  public.templates_check_limit(), public.assert_page_template_gm(uuid), public.page_template_content(uuid)
  from public, anon, authenticated;
revoke execute on function
  public.create_page_template(uuid, text, text, jsonb, text, text, text),
  public.save_page_as_new_template(uuid, text, text), public.duplicate_page_template(uuid),
  public.save_page_over_template(uuid, uuid), public.open_template_draft(uuid),
  public.discard_template_draft(uuid), public.get_template_draft(uuid),
  public.set_default_page_template(uuid, boolean), public.get_page_templates(uuid)
  from public, anon;
grant execute on function
  public.create_page_template(uuid, text, text, jsonb, text, text, text),
  public.save_page_as_new_template(uuid, text, text), public.duplicate_page_template(uuid),
  public.save_page_over_template(uuid, uuid), public.open_template_draft(uuid),
  public.discard_template_draft(uuid), public.get_template_draft(uuid),
  public.set_default_page_template(uuid, boolean), public.get_page_templates(uuid)
  to authenticated;

comment on column public.templates.kind is 'Para qué tipo de tarjeta es. El menú «Tarjeta» la busca por acá, no por el nombre.';
comment on column public.templates.is_default is 'La habitual de su tipo en este mundo (una sola). Se cambia con set_default_page_template.';
comment on column public.pages.draft_template_id is 'Página interna con la que el GM edita esa plantilla. Nunca se revela.';

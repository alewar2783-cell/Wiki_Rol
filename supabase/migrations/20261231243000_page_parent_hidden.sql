-- `pages.parent_id` deja de leerse por la API (F-22).
--
-- Un jugador podía pedirle a la base en qué carpeta está una página que ve. Si la carpeta está oculta, le llegaba igual su
-- id: sabía que existe y qué otras páginas comparten ese lugar. La web nunca se lo mandó (usa `visible_parent_id`, de
-- get_world_tree), pero la columna estaba a la vista. Se sigue pudiendo escribir (solo el GM, con las reglas de siempre).
--
-- Lo que la leía pasa a tres funciones: la última posición (cualquiera, sobre lo que ve) y dos solo del GM. Las páginas que
-- lee la IA de un jugador también cuelgan ahora del ancestro visible más cercano, como en la web: antes salían en el primer
-- nivel, y esa diferencia contaba que había una carpeta oculta en el medio.
--
-- Orden: aplicar esta migración y publicar la web enseguida. En el medio, con la web anterior, lo que el GM crea queda al
-- principio de la carpeta en vez del final, y borrar una sección o convertir una carpeta en colección puede fallar. No se
-- pierde nada.
-- Volver atrás:
--   grant select (parent_id) on public.pages to authenticated;
--   volver a crear ai_pages y ai_list_pages (20261231231000);
--   drop function public.last_page_position(uuid, uuid), public.gm_page_parent(uuid), public.gm_child_pages(uuid);

revoke select (parent_id) on public.pages from authenticated;

-- La posición de la última página de una carpeta (o del primer nivel), para poner otra después. A quien no es GM le da la
-- última de todo lo que ve en el mundo, sin mirar carpetas: sirve igual para ir al final, y no cuenta dónde está cada una.
-- DEFINER: la columna no se lee desde afuera.
create function public.last_page_position(p_world_id uuid, p_parent_id uuid default null)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_world_id = any (public.my_gm_world_ids()) then (
      select p.position::text from public.pages p
      where p.world_id = p_world_id and p.parent_id is not distinct from p_parent_id
      order by p.position desc limit 1)
    when p_world_id = any (public.my_world_ids()) then (
      select p.position::text from public.pages p
      where p.world_id = p_world_id and p.deleted_at is null
        and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
      order by p.position desc limit 1) end;
$$;

-- En qué carpeta está una página. Solo para el GM; a cualquier otro, nulo, exista o no.
-- DEFINER: la columna no se lee desde afuera.
create function public.gm_page_parent(p_page_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.parent_id from public.pages p
  where p.id = p_page_id and p.world_id = any (public.my_gm_world_ids());
$$;

-- Lo que cuelga directamente de una página, también lo de la papelera. Solo para el GM; a cualquier otro, nada.
-- DEFINER: la columna no se lee desde afuera.
create function public.gm_child_pages(p_page_id uuid)
returns table (id uuid, kind public.page_kind, collection_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.kind, p.collection_id from public.pages p
  where p.parent_id = p_page_id and p.world_id = any (public.my_gm_world_ids());
$$;

-- Es la de 20261231231000 sin `parent_id`. Las páginas que puede leer la IA: las que ve la persona (RLS), en el mundo de la
-- conexión, fuera de la papelera, sin los diarios de los demás.
drop function public.ai_pages();
create function public.ai_pages()
returns table (id uuid, title text, kind public.page_kind, collection_id uuid,
               journal_participation_id uuid, page_position text, created_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, p.title, p.kind, p.collection_id, p.journal_participation_id, p.position::text, p.created_at
  from public.pages p
  where p.world_id = (select public.ai_world_id())
    and p.kind in ('page', 'folder')
    and (p.journal_participation_id is null
         or p.journal_participation_id = any ((select public.my_participation_ids())::uuid[]))
    and public.page_is_live(p.id);
$$;

-- Es la de 20261231231000, con el lugar que da get_world_tree: el ancestro visible más cercano.
create or replace function public.ai_list_pages(p_folder_id uuid default null, p_from int default 0)
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $$
  with visible as materialized (
    select a.*, t.visible_parent_id as parent_id
    from public.ai_pages() a
    left join public.get_world_tree((select public.ai_world_id())) t on t.id = a.id
  )
  select case when p_folder_id is null or exists (select 1 from visible v where v.id = p_folder_id) then
    jsonb_build_object('folder', (select v.title from visible v where v.id = p_folder_id))
    || public.ai_slice((
      select jsonb_agg(jsonb_build_object('id', v.id, 'title', v.title, 'folder', v.kind = 'folder',
                                          'has_more', exists (select 1 from visible c where c.parent_id = v.id
                                                              and c.collection_id is null))
                       order by v.page_position collate "C", v.id)
      from visible v
      where v.collection_id is null and v.journal_participation_id is null
        and case when p_folder_id is null
                 then not exists (select 1 from visible up where up.id = v.parent_id)
                 else v.parent_id = p_folder_id end), p_from) end;
$$;

revoke execute on function public.last_page_position(uuid, uuid), public.gm_page_parent(uuid),
  public.gm_child_pages(uuid), public.ai_pages() from public, anon;
grant execute on function public.last_page_position(uuid, uuid), public.gm_page_parent(uuid),
  public.gm_child_pages(uuid), public.ai_pages() to authenticated;

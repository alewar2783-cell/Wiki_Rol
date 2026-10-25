-- F1.6: mover páginas en el árbol (TREE-04) y papelera (TREE-05, ROLL-02).
-- deleted_at no es legible por la app (permisos por columna de F1.5), así que la papelera
-- se maneja con funciones SECURITY DEFINER que comprueban a mano que quien llama es el GM.

-- 1) Mover: el nuevo padre no puede ser la propia página, una descendiente ni algo en la papelera
create or replace function public.pages_check_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.parent_id is null then
    return new;
  end if;

  if exists (select 1 from public.pages p where p.id = new.parent_id and p.deleted_at is not null)
     and new.deleted_at is null then
    raise exception 'parent is in the trash' using errcode = '23514';
  end if;

  if exists (
    with recursive up as (
      select p.id, p.parent_id from public.pages p where p.id = new.parent_id
      union all
      select p.id, p.parent_id from public.pages p join up on p.id = up.parent_id
    )
    select 1 from up where up.id = new.id
  ) then
    raise exception 'a page cannot be moved inside itself' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger pages_check_parent
  before update of parent_id on public.pages
  for each row
  when (new.parent_id is distinct from old.parent_id)
  execute function public.pages_check_parent();

-- 2) Papelera: borrar una página se lleva todo lo que tiene dentro, con la misma hora
--    (así luego se restaura junto)
create or replace function public.trash_page(p_page_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select world_id into v_world from public.pages where id = p_page_id and deleted_at is null;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'only the GM can trash pages' using errcode = '42501';
  end if;

  with recursive tree as (
    select p.id from public.pages p where p.id = p_page_id
    union all
    select p.id from public.pages p join tree t on p.parent_id = t.id where p.deleted_at is null
  )
  update public.pages set deleted_at = now() where id in (select id from tree);
end;
$$;

-- Restaurar devuelve lo que se borró junto. Si su carpeta sigue en la papelera, vuelve a la raíz.
create or replace function public.restore_page(p_page_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page record;
begin
  select id, world_id, parent_id, deleted_at into v_page
  from public.pages where id = p_page_id and deleted_at is not null;
  if v_page.id is null or not (v_page.world_id = any (public.my_gm_world_ids())) then
    raise exception 'only the GM can restore pages' using errcode = '42501';
  end if;

  if exists (select 1 from public.pages p where p.id = v_page.parent_id and p.deleted_at is not null) then
    update public.pages set parent_id = null where id = p_page_id;
  end if;

  with recursive tree as (
    select p.id from public.pages p where p.id = p_page_id
    union all
    select p.id from public.pages p join tree t on p.parent_id = t.id
    where p.deleted_at = v_page.deleted_at
  )
  update public.pages set deleted_at = null where id in (select id from tree);
end;
$$;

-- Lo que hay en la papelera de un mundo: solo lo que se borró "a mano" (no sus hijas,
-- que vuelven con ella). purge_at = cuándo se borra de verdad (30 días, ROLL-02).
create or replace function public.list_trash(p_world_id uuid)
returns table (
  id uuid,
  kind public.page_kind,
  title text,
  deleted_at timestamptz,
  purge_at timestamptz,
  inner_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.kind,
    p.title,
    p.deleted_at,
    p.deleted_at + interval '30 days',
    (
      with recursive tree as (
        select c.id from public.pages c where c.parent_id = p.id and c.deleted_at = p.deleted_at
        union all
        select c.id from public.pages c join tree t on c.parent_id = t.id
        where c.deleted_at = p.deleted_at
      )
      select count(*) from tree
    )
  from public.pages p
  where p.world_id = p_world_id
    and p_world_id = any (public.my_gm_world_ids())
    and p.deleted_at is not null
    and not exists (
      select 1 from public.pages q where q.id = p.parent_id and q.deleted_at = p.deleted_at
    )
  order by p.deleted_at desc, p.title;
$$;

-- Borrar de verdad (no se puede deshacer). Lo que no estaba en la papelera y colgaba de aquí
-- se rescata a la raíz antes, para que el borrado en cascada no se lo lleve.
create or replace function public.purge_page(p_page_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select world_id into v_world from public.pages where id = p_page_id and deleted_at is not null;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'only the GM can purge pages' using errcode = '42501';
  end if;

  with recursive tree as (
    select p.id from public.pages p where p.id = p_page_id
    union all
    select p.id from public.pages p join tree t on p.parent_id = t.id
  )
  update public.pages set parent_id = null
  where parent_id in (select id from tree) and deleted_at is null;

  delete from public.pages where id = p_page_id;
end;
$$;

-- Vaciar la papelera de un mundo entero
create or replace function public.empty_trash(p_world_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'only the GM can empty the trash' using errcode = '42501';
  end if;

  for v_id in select t.id from public.list_trash(p_world_id) t loop
    perform public.purge_page(v_id);
  end loop;
end;
$$;

-- Para el futuro cron (FP): borra lo que lleva más de 30 días en la papelera. Solo el servidor.
create or replace function public.purge_expired_trash()
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.pages p
    where p.deleted_at < now() - interval '30 days'
      and not exists (
        select 1 from public.pages q where q.id = p.parent_id and q.deleted_at = p.deleted_at
      )
    returning 1
  )
  select count(*)::integer from gone;
$$;

revoke execute on function public.purge_expired_trash() from public, anon, authenticated;
revoke execute on function public.trash_page(uuid), public.restore_page(uuid),
  public.list_trash(uuid), public.purge_page(uuid), public.empty_trash(uuid) from public, anon;
grant execute on function public.trash_page(uuid), public.restore_page(uuid),
  public.list_trash(uuid), public.purge_page(uuid), public.empty_trash(uuid) to authenticated;

-- F2.3: operación "restore" en apply_block_ops, para deshacer (ED-11).
-- Deshacer compara la página con una foto anterior y manda lo necesario para volver a ella;
-- un bloque que se había borrado vuelve con su mismo id (y sus enlaces y su historial).
-- Las demás operaciones no cambian.

create or replace function public.apply_block_ops(p_page_id uuid, p_ops jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_world uuid;
  v_op jsonb;
  v_id uuid;
  v_count integer;
begin
  if jsonb_typeof(p_ops) <> 'array' then
    raise exception 'ops must be an array' using errcode = '22023';
  end if;
  select world_id into v_world from public.pages where id = p_page_id;
  if v_world is null then
    raise exception 'page not found' using errcode = 'P0002';
  end if;

  for v_op in select * from jsonb_array_elements(p_ops) loop
    v_id := (v_op ->> 'id')::uuid;
    case v_op ->> 'op'
      when 'insert' then
        insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, props, position)
        values (
          v_id, v_world, p_page_id, (v_op ->> 'parent_id')::uuid, v_op ->> 'type',
          coalesce(v_op -> 'content', '{}'), coalesce(v_op -> 'props', '{}'),
          coalesce(v_op ->> 'position', 'a0')
        );
        v_count := 1;
      when 'update' then
        update public.blocks
        set type = coalesce(v_op ->> 'type', type),
            content = coalesce(v_op -> 'content', content),
            props = coalesce(v_op -> 'props', props),
            updated_by = (select auth.uid())
        where id = v_id and page_id = p_page_id and deleted_at is null;
        get diagnostics v_count = row_count;
      when 'move' then
        update public.blocks
        set parent_block_id = (v_op ->> 'parent_id')::uuid,
            position = v_op ->> 'position',
            updated_by = (select auth.uid())
        where id = v_id and page_id = p_page_id and deleted_at is null;
        get diagnostics v_count = row_count;
      when 'delete' then
        with recursive tree as (
          select b.id from public.blocks b
          where b.id = v_id and b.page_id = p_page_id and b.deleted_at is null
          union all
          select b.id from public.blocks b join tree t on b.parent_block_id = t.id
          where b.deleted_at is null
        )
        update public.blocks set deleted_at = now(), updated_by = (select auth.uid())
        where id in (select tree.id from tree);
        get diagnostics v_count = row_count;
      when 'restore' then
        -- Deshacer (F2.3): vuelve a poner un bloque tal como estaba. Si se borró (papelera) lo
        -- resucita con el mismo id; si nunca llegó a guardarse, lo crea.
        insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, props, position)
        values (
          v_id, v_world, p_page_id, (v_op ->> 'parent_id')::uuid, v_op ->> 'type',
          coalesce(v_op -> 'content', '{}'), coalesce(v_op -> 'props', '{}'),
          coalesce(v_op ->> 'position', 'a0')
        )
        on conflict (id) do update
          set deleted_at = null,
              parent_block_id = excluded.parent_block_id,
              type = excluded.type,
              content = excluded.content,
              props = excluded.props,
              position = excluded.position,
              updated_by = (select auth.uid())
          where public.blocks.page_id = p_page_id;
        get diagnostics v_count = row_count;
      when 'setVisibility' then
        update public.blocks
        set visibility = (v_op ->> 'visibility')::public.visibility_level,
            visible_to = coalesce(
              array(select jsonb_array_elements_text(v_op -> 'visible_to'))::uuid[], '{}'),
            updated_by = (select auth.uid())
        where id = v_id and page_id = p_page_id and deleted_at is null;
        get diagnostics v_count = row_count;
      else
        raise exception 'unknown op %', v_op ->> 'op' using errcode = '22023';
    end case;

    if v_count = 0 then
      raise exception 'block % not found on this page', v_id using errcode = 'P0002';
    end if;
  end loop;
end;
$$;


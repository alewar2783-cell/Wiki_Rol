-- Borrar del todo un mundo en el que se usó alguna habilidad.
--
-- `sheet_ability_uses.log_id` apunta a una tirada con `on delete set null`. Al borrar el mundo, sus tiradas se van en
-- cascada y esa columna cambia: es un UPDATE de una fila de un mundo que ya no existe, y audit_row() lo quería anotar. La
-- clave foránea de `audit_log` lo rechazaba y no se borraba nada: ni con «Borrar definitivamente» ni con el robot nocturno,
-- que además se cortaba ahí y dejaba de vaciar el resto de la papelera.
--
-- Es la función de 20261204120000 con un solo cambio: lo que ya valía para DELETE vale también para UPDATE.
-- No toca datos. Volver atrás: crear audit_row() como está en 20261204120000.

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
    -- F11b/F11d: el enlace de un evento o de una misión no es contenido de la página (no la deja «sin guardar»)
    when tg_table_name in ('timeline_events', 'quests') then null
    else nullif(v_row ->> 'page_id', '')::uuid
  end;

  -- FP.3: al borrar un mundo de verdad, sus filas se van en cascada y el mundo ya no
  -- existe. Su historial se borra con él, así que no hay nada que anotar.
  -- También un UPDATE: la cascada pone en nulo lo que apuntaba a otra fila que se fue antes.
  if tg_op in ('DELETE', 'UPDATE') and v_world is not null
     and not exists (select 1 from public.worlds w where w.id = v_world) then
    return null;
  end if;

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

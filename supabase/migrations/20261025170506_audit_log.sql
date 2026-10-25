-- F1.2 — Auditoría desde el día uno (SPECS AUDIT-01/02/08, DATA_MODEL §3.11, STRUCTURE ADR-009)
-- La base de datos anota sola cada creación, cambio y borrado: quién, cuándo, antes y después.
-- No depende de que la app "se acuerde": lo hace un trigger en cada tabla de contenido.

-- ---------------------------------------------------------------------------
-- Lotes: cambios que se deshacen juntos (un "Guardar", una propuesta de IA…)
-- ---------------------------------------------------------------------------
create table public.change_batches (
  id uuid primary key default gen_random_uuid(),
  world_id uuid references public.worlds (id) on delete cascade,
  actor_user_id uuid references public.profiles (id) on delete set null,
  via text not null default 'web' check (via in ('web', 'ai', 'system', 'restore')),
  kind text not null default 'checkpoint'
    check (kind in ('checkpoint', 'proposal', 'ai_conversation', 'restore', 'system')),
  label text,
  playthrough_id uuid,
  created_at timestamptz not null default now(),
  reverted_by_batch_id uuid references public.change_batches (id) on delete set null
);
create index change_batches_world_idx on public.change_batches (world_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Registro: una fila por cambio. Solo se añade; nadie lo edita ni lo borra.
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  world_id uuid references public.worlds (id) on delete cascade,
  at timestamptz not null default now(),
  batch_id uuid references public.change_batches (id) on delete set null,
  actor_user_id uuid references public.profiles (id) on delete set null,
  via text not null default 'web',
  table_name text not null,
  row_id text,
  op text not null check (op in ('insert', 'update', 'delete')),
  old_row jsonb,
  new_row jsonb
);
create index audit_log_world_idx on public.audit_log (world_id, at desc);
create index audit_log_row_idx on public.audit_log (table_name, row_id, at desc);
create index audit_log_batch_idx on public.audit_log (batch_id);

comment on table public.audit_log is
  'Historial de cambios (AUDIT-01). Lo escriben los triggers audit_row(); solo lo lee el GM.';

-- ---------------------------------------------------------------------------
-- Abrir un lote desde la app
-- ---------------------------------------------------------------------------
-- DEFINER: valida que quien lo pide es miembro del mundo y lo registra a su nombre.
-- La app manda el id del lote en la cabecera "x-batch-id" de las peticiones siguientes.
create function public.start_change_batch(
  p_world_id uuid,
  p_kind text default 'checkpoint',
  p_label text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  if p_world_id is not null and not (p_world_id = any (public.my_world_ids())) then
    raise exception 'No eres miembro de ese mundo' using errcode = '42501';
  end if;
  if p_kind not in ('checkpoint', 'proposal', 'ai_conversation') then
    raise exception 'Tipo de lote no permitido' using errcode = '22023';
  end if;

  insert into public.change_batches (world_id, actor_user_id, via, kind, label)
  values (p_world_id, (select auth.uid()), 'web', p_kind, p_label)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.start_change_batch(uuid, text, text) from anon;

-- ---------------------------------------------------------------------------
-- El trigger genérico
-- ---------------------------------------------------------------------------
-- Argumentos opcionales: los nombres de las columnas que forman la clave (por defecto "id").
-- DEFINER: escribe en audit_log aunque el usuario no tenga permiso sobre esa tabla.
create function public.audit_row()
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

  insert into public.audit_log (world_id, batch_id, actor_user_id, via, table_name, row_id, op, old_row, new_row)
  values (v_world, v_batch, v_actor, v_via, tg_table_name, v_row_id, lower(tg_op), v_old, v_new);
  return null;
end;
$$;

-- Tablas auditadas (CODESTYLE §6: toda tabla nueva de contenido lleva este trigger)
create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function public.audit_row();
create trigger worlds_audit after insert or update or delete on public.worlds
  for each row execute function public.audit_row();
create trigger world_members_audit after insert or update or delete on public.world_members
  for each row execute function public.audit_row('world_id', 'user_id');
create trigger campaigns_audit after insert or update or delete on public.campaigns
  for each row execute function public.audit_row();
create trigger playthroughs_audit after insert or update or delete on public.playthroughs
  for each row execute function public.audit_row();
create trigger characters_audit after insert or update or delete on public.characters
  for each row execute function public.audit_row();
create trigger participations_audit after insert or update or delete on public.participations
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- RLS: solo el GM lee el historial de sus mundos (guarda valores antiguos, incluidos secretos).
-- Sin políticas de insert/update/delete: nadie lo modifica desde fuera (PERMISSIONS §5.2).
-- ---------------------------------------------------------------------------
alter table public.change_batches enable row level security;
alter table public.audit_log enable row level security;

create policy change_batches_select on public.change_batches for select to authenticated
  using (
    actor_user_id = (select auth.uid())
    or world_id = any ((select public.my_gm_world_ids())::uuid[])
  );

create policy audit_log_select_gm on public.audit_log for select to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]));

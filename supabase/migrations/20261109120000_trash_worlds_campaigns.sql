-- FP.3 — Borrar mundos, campañas y partidas a la papelera (30 días, como las páginas, ROLL-02).
-- Decisión (2026-10-31): nada se borra al momento. Lo que va a la papelera desaparece para todos
-- y se puede recuperar durante 30 días; después lo borra el robot nocturno, justo DESPUÉS del
-- respaldo (.github/workflows/respaldo.yml).
--
-- - Mundo: solo su dueño (el GM). Mientras está en la papelera nadie lo ve (ni el GM): las
--   funciones my_world_ids / my_gm_world_ids lo dejan fuera, y con ellas todas las reglas RLS.
--   Se recupera desde "Tu panel".
-- - Campaña o partida: se va con todo lo suyo (sus partidas, sus páginas de lore y diarios y
--   las subpáginas de esas). Todo lleva la MISMA hora en deleted_at: así se recupera junto.
--   Se recupera desde la papelera del mundo.

alter table public.worlds add column deleted_at timestamptz;
alter table public.campaigns add column deleted_at timestamptz;
alter table public.playthroughs add column deleted_at timestamptz;

-- ---------------------------------------------------------------------------
-- Un mundo en la papelera no es de nadie (hasta que se recupere)
-- ---------------------------------------------------------------------------
create or replace function public.my_world_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(m.world_id), '{}')
  from public.world_members m
  join public.worlds w on w.id = m.world_id
  where m.user_id = (select auth.uid()) and w.deleted_at is null;
$$;

create or replace function public.my_gm_world_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(m.world_id), '{}')
  from public.world_members m
  join public.worlds w on w.id = m.world_id
  where m.user_id = (select auth.uid()) and m.role = 'gm' and w.deleted_at is null;
$$;

-- ---------------------------------------------------------------------------
-- Campañas, partidas y participaciones en la papelera: invisibles para todos (también el GM).
-- El GM ya no tiene una regla "for all" (que incluía leer): lee como los demás y escribe aparte.
-- Nadie mueve algo a la papelera con un update directo: solo con las funciones de abajo.
-- ---------------------------------------------------------------------------
drop policy campaigns_select_member on public.campaigns;
drop policy campaigns_write_gm on public.campaigns;
create policy campaigns_select_member on public.campaigns for select to authenticated
  using (world_id = any ((select public.my_world_ids())::uuid[]) and deleted_at is null);
create policy campaigns_insert_gm on public.campaigns for insert to authenticated
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]) and deleted_at is null);
create policy campaigns_update_gm on public.campaigns for update to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]) and deleted_at is null)
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]) and deleted_at is null);
create policy campaigns_delete_gm on public.campaigns for delete to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]));

drop policy playthroughs_select_member on public.playthroughs;
drop policy playthroughs_write_gm on public.playthroughs;
create policy playthroughs_select_member on public.playthroughs for select to authenticated
  using (world_id = any ((select public.my_world_ids())::uuid[]) and deleted_at is null);
create policy playthroughs_insert_gm on public.playthroughs for insert to authenticated
  with check (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    and deleted_at is null
    -- no se crean partidas dentro de una campaña que está en la papelera
    and exists (select 1 from public.campaigns c where c.id = campaign_id)
  );
create policy playthroughs_update_gm on public.playthroughs for update to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]) and deleted_at is null)
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]) and deleted_at is null);
create policy playthroughs_delete_gm on public.playthroughs for delete to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]));

drop policy participations_select_member on public.participations;
drop policy participations_write_gm on public.participations;
create policy participations_select_member on public.participations for select to authenticated
  using (
    world_id = any ((select public.my_world_ids())::uuid[])
    -- (la partida pasa por su propia regla: si está en la papelera, no aparece)
    and exists (select 1 from public.playthroughs t where t.id = playthrough_id)
  );
create policy participations_insert_gm on public.participations for insert to authenticated
  with check (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    and exists (select 1 from public.playthroughs t where t.id = playthrough_id)
  );
create policy participations_update_gm on public.participations for update to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy participations_delete_gm on public.participations for delete to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]));

-- ---------------------------------------------------------------------------
-- Mundos: a la papelera, recuperar, borrar de verdad (solo su dueño)
-- ---------------------------------------------------------------------------
create function public.trash_world(p_world_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.worlds set deleted_at = now()
  where id = p_world_id and owner_id = (select auth.uid()) and deleted_at is null;
  if not found then
    raise exception 'only the owner can trash a world' using errcode = '42501';
  end if;
end;
$$;

create function public.restore_world(p_world_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.worlds set deleted_at = null
  where id = p_world_id and owner_id = (select auth.uid()) and deleted_at is not null;
  if not found then
    raise exception 'only the owner can restore a world' using errcode = '42501';
  end if;
end;
$$;

create function public.purge_world(p_world_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.worlds
  where id = p_world_id and owner_id = (select auth.uid()) and deleted_at is not null;
  if not found then
    raise exception 'only the owner can purge a world in the trash' using errcode = '42501';
  end if;
end;
$$;

-- Mis mundos en la papelera (para "Tu panel")
create function public.list_trashed_worlds()
returns table (id uuid, name text, deleted_at timestamptz, purge_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select w.id, w.name, w.deleted_at, w.deleted_at + interval '30 days'
  from public.worlds w
  where w.owner_id = (select auth.uid()) and w.deleted_at is not null
  order by w.deleted_at desc;
$$;

-- ---------------------------------------------------------------------------
-- Campañas y partidas
-- ---------------------------------------------------------------------------
-- Manda a la papelera las páginas de un ámbito (y sus subpáginas) con la hora indicada.
create function public.trash_scope_pages(
  p_world_id uuid,
  p_campaign_id uuid,
  p_playthrough_ids uuid[],
  p_at timestamptz
)
returns void
language sql
security definer
set search_path = ''
as $$
  with recursive tree as (
    select p.id from public.pages p
    where p.world_id = p_world_id and p.deleted_at is null
      and (p.campaign_id = p_campaign_id or p.playthrough_id = any (p_playthrough_ids))
    union
    select p.id from public.pages p join tree t on p.parent_id = t.id where p.deleted_at is null
  )
  update public.pages set deleted_at = p_at where id in (select id from tree);
$$;

-- Nadie sigue "jugando" ni "dirigiendo" una partida que está en la papelera
create function public.forget_trashed_playthroughs(p_playthrough_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.world_members set active_participation_id = null
  where active_participation_id in (
    select p.id from public.participations p where p.playthrough_id = any (p_playthrough_ids)
  );
  update public.world_members set current_playthrough_id = null
  where current_playthrough_id = any (p_playthrough_ids);
$$;

create function public.trash_campaign(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
  v_at timestamptz := now();
  v_playthroughs uuid[];
begin
  select world_id into v_world from public.campaigns where id = p_campaign_id and deleted_at is null;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'only the GM can trash a campaign' using errcode = '42501';
  end if;

  update public.campaigns set deleted_at = v_at where id = p_campaign_id;
  with gone as (
    update public.playthroughs set deleted_at = v_at
    where campaign_id = p_campaign_id and deleted_at is null
    returning id
  )
  select coalesce(array_agg(id), '{}') into v_playthroughs from gone;

  perform public.trash_scope_pages(v_world, p_campaign_id, v_playthroughs, v_at);
  perform public.forget_trashed_playthroughs(v_playthroughs);
end;
$$;

create function public.trash_playthrough(p_playthrough_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
  v_at timestamptz := now();
begin
  select world_id into v_world
  from public.playthroughs where id = p_playthrough_id and deleted_at is null;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'only the GM can trash a playthrough' using errcode = '42501';
  end if;

  update public.playthroughs set deleted_at = v_at where id = p_playthrough_id;
  perform public.trash_scope_pages(v_world, null, array[p_playthrough_id], v_at);
  perform public.forget_trashed_playthroughs(array[p_playthrough_id]);
end;
$$;

-- Recuperar: vuelve todo lo que se fue a la vez (misma hora)
create function public.restore_campaign(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign public.campaigns;
begin
  select * into v_campaign from public.campaigns where id = p_campaign_id and deleted_at is not null;
  if v_campaign.id is null or not (v_campaign.world_id = any (public.my_gm_world_ids())) then
    raise exception 'only the GM can restore a campaign' using errcode = '42501';
  end if;

  update public.playthroughs set deleted_at = null
  where campaign_id = p_campaign_id and deleted_at = v_campaign.deleted_at;
  update public.pages set deleted_at = null
  where world_id = v_campaign.world_id and deleted_at = v_campaign.deleted_at;
  update public.campaigns set deleted_at = null where id = p_campaign_id;
end;
$$;

create function public.restore_playthrough(p_playthrough_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_playthrough public.playthroughs;
begin
  select * into v_playthrough
  from public.playthroughs where id = p_playthrough_id and deleted_at is not null;
  if v_playthrough.id is null or not (v_playthrough.world_id = any (public.my_gm_world_ids())) then
    raise exception 'only the GM can restore a playthrough' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.campaigns c where c.id = v_playthrough.campaign_id and c.deleted_at is not null
  ) then
    raise exception 'restore its campaign first' using errcode = '22023';
  end if;

  update public.pages set deleted_at = null
  where world_id = v_playthrough.world_id and deleted_at = v_playthrough.deleted_at;
  update public.playthroughs set deleted_at = null where id = p_playthrough_id;
end;
$$;

-- Borrar de verdad (con todo lo suyo, en cascada). Solo lo que ya está en la papelera.
create function public.purge_campaign(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.campaigns
  where id = p_campaign_id and deleted_at is not null
    and world_id = any (public.my_gm_world_ids());
  if not found then
    raise exception 'only the GM can purge a campaign in the trash' using errcode = '42501';
  end if;
end;
$$;

create function public.purge_playthrough(p_playthrough_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.playthroughs
  where id = p_playthrough_id and deleted_at is not null
    and world_id = any (public.my_gm_world_ids());
  if not found then
    raise exception 'only the GM can purge a playthrough in the trash' using errcode = '42501';
  end if;
end;
$$;

-- Campañas y partidas en la papelera de un mundo (las partidas que se fueron con su campaña
-- no salen aparte: vuelven con ella)
create function public.list_trashed_scopes(p_world_id uuid)
returns table (
  kind text,
  id uuid,
  name text,
  campaign_name text,
  deleted_at timestamptz,
  purge_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select 'campaign', c.id, c.name, null::text, c.deleted_at, c.deleted_at + interval '30 days'
  from public.campaigns c
  where c.world_id = p_world_id and c.deleted_at is not null
    and p_world_id = any (public.my_gm_world_ids())
  union all
  select 'playthrough', t.id, t.name, c.name, t.deleted_at, t.deleted_at + interval '30 days'
  from public.playthroughs t
  join public.campaigns c on c.id = t.campaign_id
  where t.world_id = p_world_id and t.deleted_at is not null and c.deleted_at is null
    and p_world_id = any (public.my_gm_world_ids())
  order by 5 desc;
$$;

-- ---------------------------------------------------------------------------
-- La papelera de páginas no muestra las que se fueron con una campaña o partida
-- (se recuperan con ella, no sueltas)
-- ---------------------------------------------------------------------------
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
    and not exists (
      select 1 from public.campaigns c where c.world_id = p.world_id and c.deleted_at = p.deleted_at
    )
    and not exists (
      select 1 from public.playthroughs t where t.world_id = p.world_id and t.deleted_at = p.deleted_at
    )
  order by p.deleted_at desc, p.title;
$$;

-- ---------------------------------------------------------------------------
-- El robot nocturno (después del respaldo) borra lo que lleva más de 30 días en la papelera
-- ---------------------------------------------------------------------------
create or replace function public.purge_expired_trash()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit timestamptz := now() - interval '30 days';
  v_count integer := 0;
  v_step integer;
begin
  delete from public.worlds where deleted_at < v_limit;
  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  delete from public.campaigns where deleted_at < v_limit;
  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  delete from public.playthroughs where deleted_at < v_limit;
  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  delete from public.pages p
  where p.deleted_at < v_limit
    and not exists (
      select 1 from public.pages q where q.id = p.parent_id and q.deleted_at = p.deleted_at
    );
  get diagnostics v_step = row_count;
  return v_count + v_step;
end;
$$;

-- ---------------------------------------------------------------------------
-- Una invitación a una partida en la papelera no sirve
-- ---------------------------------------------------------------------------
create or replace function public.join_playthrough(
  p_code text,
  p_character_id uuid default null,
  p_character_name text default null
)
returns table (world_slug text, participation_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_invite public.playthrough_invites;
  v_character uuid;
  v_participation uuid;
  v_name text := nullif(trim(coalesce(p_character_name, '')), '');
begin
  if v_user is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;

  select * into v_invite
  from public.playthrough_invites
  where code = upper(trim(p_code))
  for update;

  if v_invite.id is null
     or v_invite.revoked_at is not null
     or (v_invite.expires_at is not null and v_invite.expires_at <= now())
     or (v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses)
     or exists (
       select 1 from public.playthroughs t join public.worlds w on w.id = t.world_id
       where t.id = v_invite.playthrough_id and (t.deleted_at is not null or w.deleted_at is not null)
     ) then
    raise exception 'Invitación no válida' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.world_members
    where world_id = v_invite.world_id and user_id = v_user and role = 'gm'
  ) then
    raise exception 'El GM no necesita invitación' using errcode = '22023';
  end if;

  -- 1. Miembro del mundo (si ya lo era por otra partida, no pasa nada)
  insert into public.world_members (world_id, user_id, role)
  values (v_invite.world_id, v_user, 'player')
  on conflict (world_id, user_id) do nothing;

  -- 2. Personaje: uno existente suyo de ese mundo, o uno nuevo
  if p_character_id is not null then
    select id into v_character
    from public.characters
    where id = p_character_id and world_id = v_invite.world_id and player_user_id = v_user;
    if v_character is null then
      raise exception 'Ese personaje no es tuyo o no es de este mundo' using errcode = '42501';
    end if;
  else
    if v_name is null or char_length(v_name) > 120 then
      raise exception 'El nombre del personaje debe tener entre 1 y 120 caracteres' using errcode = '23514';
    end if;
    insert into public.characters (world_id, name, player_user_id)
    values (v_invite.world_id, v_name, v_user)
    returning id into v_character;
  end if;

  -- 3. Participación (personaje en esta partida)
  insert into public.participations (world_id, playthrough_id, character_id)
  values (v_invite.world_id, v_invite.playthrough_id, v_character)
  on conflict (playthrough_id, character_id) do nothing;

  select id into v_participation
  from public.participations
  where playthrough_id = v_invite.playthrough_id and character_id = v_character;

  -- 4. Si todavía no tenía participación activa en este mundo, esta pasa a serlo
  update public.world_members
  set active_participation_id = v_participation
  where world_id = v_invite.world_id and user_id = v_user and active_participation_id is null;

  update public.playthrough_invites set uses = uses + 1 where id = v_invite.id;

  return query
    select w.slug, v_participation from public.worlds w where w.id = v_invite.world_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Auditoría: borrar un mundo de verdad (purge_world, purge_expired_trash)
-- ---------------------------------------------------------------------------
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
    else nullif(v_row ->> 'page_id', '')::uuid
  end;

  -- FP.3: al borrar un mundo de verdad, sus filas se van en cascada y el mundo ya no
  -- existe. Su historial se borra con él, así que no hay nada que anotar.
  if tg_op = 'DELETE' and v_world is not null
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

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
revoke execute on function public.trash_scope_pages(uuid, uuid, uuid[], timestamptz),
  public.forget_trashed_playthroughs(uuid[]) from public, anon, authenticated;
revoke execute on function public.trash_world(uuid), public.restore_world(uuid),
  public.purge_world(uuid), public.list_trashed_worlds(), public.trash_campaign(uuid),
  public.trash_playthrough(uuid), public.restore_campaign(uuid), public.restore_playthrough(uuid),
  public.purge_campaign(uuid), public.purge_playthrough(uuid), public.list_trashed_scopes(uuid)
  from public, anon;
grant execute on function public.trash_world(uuid), public.restore_world(uuid),
  public.purge_world(uuid), public.list_trashed_worlds(), public.trash_campaign(uuid),
  public.trash_playthrough(uuid), public.restore_campaign(uuid), public.restore_playthrough(uuid),
  public.purge_campaign(uuid), public.purge_playthrough(uuid), public.list_trashed_scopes(uuid)
  to authenticated;

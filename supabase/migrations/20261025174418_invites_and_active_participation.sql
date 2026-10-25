-- F1.4 — Invitaciones a partidas, unirse con código y participación activa
-- (SPECS ROLE-03/05/07, HIER-04, DATA_MODEL §3.2)
-- Decisión del usuario (2026-10-25): las invitaciones NO caducan; el GM puede anularlas.

-- ---------------------------------------------------------------------------
-- Códigos legibles: 8 caracteres sin letras que se confunden (0/O, 1/I/L)
-- ---------------------------------------------------------------------------
create function public.generate_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text;
begin
  loop
    v_bytes := extensions.gen_random_bytes(8);
    v_code := '';
    for i in 0..7 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % length(v_alphabet)) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.playthrough_invites where code = v_code);
  end loop;
  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invitaciones (una por partida; el GM puede crear varias y anularlas)
-- ---------------------------------------------------------------------------
create table public.playthrough_invites (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null,
  playthrough_id uuid not null,
  code text not null unique default public.generate_invite_code(),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  -- null = no caduca nunca (decisión del usuario)
  expires_at timestamptz,
  -- null = usos ilimitados
  max_uses integer check (max_uses is null or max_uses > 0),
  uses integer not null default 0,
  revoked_at timestamptz,
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade
);
create index playthrough_invites_playthrough_idx on public.playthrough_invites (playthrough_id);

alter table public.playthrough_invites enable row level security;

-- Solo el GM ve, crea, anula y borra invitaciones. Los jugadores usan las RPC de abajo.
create policy playthrough_invites_gm on public.playthrough_invites for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

create trigger playthrough_invites_audit after insert or update or delete on public.playthrough_invites
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- La participación activa tiene que ser del propio jugador
-- ---------------------------------------------------------------------------
create function public.check_active_participation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.active_participation_id is not null and not exists (
    select 1
    from public.participations p
    join public.characters c on c.id = p.character_id
    where p.id = new.active_participation_id and c.player_user_id = new.user_id
  ) then
    raise exception 'La participación activa debe ser de un personaje de ese jugador' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger world_members_before_write_check_active
  before insert or update of active_participation_id on public.world_members
  for each row execute function public.check_active_participation();

-- ---------------------------------------------------------------------------
-- Ver a qué te invita un código, antes de unirte
-- ---------------------------------------------------------------------------
-- DEFINER: quien aún no es miembro no puede leer el mundo; solo se devuelven los nombres
-- de lo que el código invita, y solo si el código es válido.
create function public.get_invite_preview(p_code text)
returns table (
  world_name text,
  world_slug text,
  campaign_name text,
  playthrough_name text,
  is_gm boolean,
  already_in_playthrough boolean,
  my_characters jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    w.name,
    w.slug,
    c.name,
    pt.name,
    exists (
      select 1 from public.world_members m
      where m.world_id = w.id and m.user_id = (select auth.uid()) and m.role = 'gm'
    ),
    exists (
      select 1 from public.participations p
      join public.characters ch on ch.id = p.character_id
      where p.playthrough_id = pt.id and ch.player_user_id = (select auth.uid())
    ),
    coalesce((
      select jsonb_agg(jsonb_build_object('id', ch.id, 'name', ch.name) order by ch.name)
      from public.characters ch
      where ch.world_id = w.id and ch.player_user_id = (select auth.uid())
    ), '[]'::jsonb)
  from public.playthrough_invites i
  join public.playthroughs pt on pt.id = i.playthrough_id
  join public.campaigns c on c.id = pt.campaign_id
  join public.worlds w on w.id = i.world_id
  where i.code = upper(trim(p_code))
    and (select auth.uid()) is not null
    and i.revoked_at is null
    and (i.expires_at is null or i.expires_at > now())
    and (i.max_uses is null or i.uses < i.max_uses);
$$;

-- ---------------------------------------------------------------------------
-- Unirse a una partida con un código
-- ---------------------------------------------------------------------------
-- El jugador entra con un personaje suyo de ese mundo (W-04: el mismo personaje puede
-- jugar varias partidas) o crea uno nuevo. El GM puede renombrarlo o quitarlo después.
-- DEFINER: el jugador aún no es miembro; la función valida todo antes de escribir.
create function public.join_playthrough(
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
     or (v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses) then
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
-- Elegir con qué personaje (y en qué partida) estás jugando (R-02)
-- ---------------------------------------------------------------------------
-- DEFINER: los jugadores no pueden editar world_members; esta función solo toca su propia fila.
create function public.set_active_participation(p_participation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select p.world_id into v_world
  from public.participations p
  join public.characters c on c.id = p.character_id
  where p.id = p_participation_id and c.player_user_id = (select auth.uid());

  if v_world is null then
    raise exception 'Esa participación no es tuya' using errcode = '42501';
  end if;

  update public.world_members
  set active_participation_id = p_participation_id
  where world_id = v_world and user_id = (select auth.uid());
end;
$$;

revoke execute on function public.get_invite_preview(text) from anon;
revoke execute on function public.join_playthrough(text, uuid, text) from anon;
revoke execute on function public.set_active_participation(uuid) from anon;
revoke execute on function public.generate_invite_code() from anon;

-- F1.1 — Jerarquía Mundo → Campañas → Partidas → Personajes (DATA_MODEL §3.1–3.2)
-- Reglas: un solo GM por mundo (R-01); campañas, partidas y personajes no son secretos
-- para los miembros del mundo (W-06); solo el GM los crea y modifica.

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('gm', 'player');
create type public.campaign_status as enum ('planned', 'active', 'finished');
create type public.playthrough_status as enum ('active', 'paused', 'finished');
create type public.character_status as enum ('active', 'retired', 'dead');
create type public.participation_status as enum ('active', 'left', 'dead');

-- ---------------------------------------------------------------------------
-- Mundos
-- ---------------------------------------------------------------------------
create table public.worlds (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  -- slug: el nombre en la dirección web (/w/eldoria): minúsculas, números y guiones
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  description text,
  owner_id uuid not null references public.profiles (id) on delete restrict,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.world_members (
  world_id uuid not null references public.worlds (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null default 'player',
  joined_at timestamptz not null default now(),
  primary key (world_id, user_id)
);

-- Un solo GM por mundo (R-01)
create unique index world_members_one_gm on public.world_members (world_id) where role = 'gm';
create index world_members_user_idx on public.world_members (user_id);

-- ---------------------------------------------------------------------------
-- Campañas y partidas
-- ---------------------------------------------------------------------------
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text,
  status public.campaign_status not null default 'planned',
  -- Inicio de la campaña en la línea de tiempo (W-02). Se usa en F11.
  start_day bigint,
  position text not null default 'a0' collate "C",
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id)
);
create index campaigns_world_idx on public.campaigns (world_id, position);

create table public.playthroughs (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null,
  campaign_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  status public.playthrough_status not null default 'active',
  -- Fecha actual del mundo para esta partida (TL-08). Se usa en F11.
  current_day bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  -- La partida pertenece a una campaña DEL MISMO mundo
  foreign key (campaign_id, world_id) references public.campaigns (id, world_id) on delete cascade
);
create index playthroughs_campaign_idx on public.playthroughs (campaign_id);
create index playthroughs_world_idx on public.playthroughs (world_id);

-- ---------------------------------------------------------------------------
-- Personajes y participaciones (personaje en partida)
-- ---------------------------------------------------------------------------
create table public.characters (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  -- null = personaje sin jugador asignado todavía
  player_user_id uuid references public.profiles (id) on delete set null,
  status public.character_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id)
);
create index characters_world_idx on public.characters (world_id);
create index characters_player_idx on public.characters (player_user_id);

create table public.participations (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null,
  playthrough_id uuid not null,
  character_id uuid not null,
  status public.participation_status not null default 'active',
  joined_at timestamptz not null default now(),
  unique (id, world_id),
  unique (playthrough_id, character_id),
  -- Partida y personaje tienen que ser del MISMO mundo
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  foreign key (character_id, world_id) references public.characters (id, world_id) on delete cascade
);
create index participations_world_idx on public.participations (world_id);
create index participations_character_idx on public.participations (character_id);

-- La participación activa del jugador en cada mundo (R-02). Debe ser suya y del mismo mundo
-- (lo comprueba un trigger en F1.4, cuando el jugador pueda elegirla).
alter table public.world_members
  add column active_participation_id uuid,
  add foreign key (active_participation_id, world_id)
    references public.participations (id, world_id) on delete set null (active_participation_id);

-- ---------------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------------
create trigger worlds_before_update_set_updated_at before update on public.worlds
  for each row execute function public.set_updated_at();
create trigger campaigns_before_update_set_updated_at before update on public.campaigns
  for each row execute function public.set_updated_at();
create trigger playthroughs_before_update_set_updated_at before update on public.playthroughs
  for each row execute function public.set_updated_at();
create trigger characters_before_update_set_updated_at before update on public.characters
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- El creador de un mundo se convierte en su GM automáticamente
-- ---------------------------------------------------------------------------
-- DEFINER: el creador aún no es miembro, así que RLS no le dejaría insertarse a sí mismo.
create function public.handle_new_world()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.world_members (world_id, user_id, role)
  values (new.id, new.owner_id, 'gm');
  return new;
end;
$$;

create trigger worlds_after_insert_add_gm
  after insert on public.worlds
  for each row execute function public.handle_new_world();

-- ---------------------------------------------------------------------------
-- Funciones auxiliares para las reglas RLS (PERMISSIONS §3.4)
-- ---------------------------------------------------------------------------
-- DEFINER + stable: leen world_members/participations sin pasar por RLS (evita recursión).
-- Solo devuelven datos del propio usuario (auth.uid()), nunca de otros.
create function public.my_world_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(world_id), '{}')
  from public.world_members
  where user_id = (select auth.uid());
$$;

create function public.my_gm_world_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(world_id), '{}')
  from public.world_members
  where user_id = (select auth.uid()) and role = 'gm';
$$;

create function public.my_participation_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.id), '{}')
  from public.participations p
  join public.characters c on c.id = p.character_id
  where c.player_user_id = (select auth.uid());
$$;

create function public.my_playthrough_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct p.playthrough_id), '{}')
  from public.participations p
  join public.characters c on c.id = p.character_id
  where c.player_user_id = (select auth.uid());
$$;

revoke execute on function public.my_world_ids(), public.my_gm_world_ids(),
  public.my_participation_ids(), public.my_playthrough_ids() from anon;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.worlds enable row level security;
alter table public.world_members enable row level security;
alter table public.campaigns enable row level security;
alter table public.playthroughs enable row level security;
alter table public.characters enable row level security;
alter table public.participations enable row level security;

-- Mundos: los ven sus miembros; cualquiera con sesión puede crear uno (y queda como GM);
-- solo el GM lo cambia o lo borra.
create policy worlds_select_member on public.worlds for select to authenticated
  using (id = any ((select public.my_world_ids())::uuid[]));
create policy worlds_insert_own on public.worlds for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy worlds_update_gm on public.worlds for update to authenticated
  using (id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (id = any ((select public.my_gm_world_ids())::uuid[]));
create policy worlds_delete_gm on public.worlds for delete to authenticated
  using (id = any ((select public.my_gm_world_ids())::uuid[]));

-- Miembros: los ven los demás miembros; los gestiona el GM (unirse con código llega en F1.4).
-- El GM no puede nombrar otro GM: el índice único lo impide.
create policy world_members_select_member on public.world_members for select to authenticated
  using (world_id = any ((select public.my_world_ids())::uuid[]));
create policy world_members_insert_gm on public.world_members for insert to authenticated
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]) and role = 'player');
create policy world_members_update_gm on public.world_members for update to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy world_members_delete_gm on public.world_members for delete to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]) and role = 'player');

-- Campañas, partidas, personajes y participaciones: visibles para los miembros (W-06),
-- editables solo por el GM. Mismo patrón en las cuatro tablas.
create policy campaigns_select_member on public.campaigns for select to authenticated
  using (world_id = any ((select public.my_world_ids())::uuid[]));
create policy campaigns_write_gm on public.campaigns for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

create policy playthroughs_select_member on public.playthroughs for select to authenticated
  using (world_id = any ((select public.my_world_ids())::uuid[]));
create policy playthroughs_write_gm on public.playthroughs for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

create policy characters_select_member on public.characters for select to authenticated
  using (world_id = any ((select public.my_world_ids())::uuid[]));
create policy characters_write_gm on public.characters for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

create policy participations_select_member on public.participations for select to authenticated
  using (world_id = any ((select public.my_world_ids())::uuid[]));
create policy participations_write_gm on public.participations for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

-- Perfiles: además del propio, cada uno ve los perfiles de quienes comparten algún mundo con él
-- (para mostrar nombres y fotos de los compañeros).
create policy profiles_select_world_mates on public.profiles for select to authenticated
  using (
    id in (
      select wm.user_id from public.world_members wm
      where wm.world_id = any ((select public.my_world_ids())::uuid[])
    )
  );

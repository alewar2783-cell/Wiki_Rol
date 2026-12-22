-- DM invitados (A-14, ROLE-02b): solo crea mundos quien el administrador habilite.
--
-- Hasta ahora, cualquiera con una cuenta de Google podía crear un mundo. `world_creators` guarda dos clases de fila:
--   · administradores: por su cuenta (user_id). Crean mundos y manejan la lista.
--   · invitados: por su email, así se los puede habilitar antes de que entren por primera vez.
-- Unirse a una partida con un enlace no cambia: no pasa por acá.
--
-- Los dueños de los mundos que ya existen quedan como administradores (hoy es solo el dueño del proyecto). En una
-- instalación nueva no hay ninguno: se agrega a mano, ver docs/guias/crear-mundos.md.
-- Volver atrás: recrear worlds_insert_own solo con `owner_id = auth.uid()` y borrar la tabla y las dos funciones.

create table public.world_creators (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.profiles (id) on delete cascade,
  email text unique check (
    email = lower(btrim(email)) and char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+$'
  ),
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  -- Un administrador es una cuenta concreta; un invitado, un email
  check (case when is_admin then user_id is not null else user_id is null and email is not null end)
);

insert into public.world_creators (user_id, is_admin)
select distinct owner_id, true from public.worlds;

-- DEFINER: leen la lista (que no ve casi nadie) y auth.users. Solo responden sobre quien pregunta.
create function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.world_creators
    where is_admin and user_id = (select auth.uid())
  );
$$;

-- El email se lee de auth.users y tiene que estar confirmado: el del token podría ser viejo
create function public.can_create_worlds()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_app_admin() or exists (
    select 1
    from auth.users u
    join public.world_creators c on not c.is_admin and c.email = lower(u.email)
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
  );
$$;

revoke execute on function public.is_app_admin(), public.can_create_worlds() from public, anon;
grant execute on function public.is_app_admin(), public.can_create_worlds() to authenticated;

alter table public.world_creators enable row level security;
revoke all on public.world_creators from anon, authenticated;
grant select, insert, delete on public.world_creators to authenticated;

-- La lista es del administrador: agrega y quita invitados. Los administradores no se tocan desde la app.
create policy world_creators_select_admin on public.world_creators for select to authenticated
  using ((select public.is_app_admin()));
create policy world_creators_insert_admin on public.world_creators for insert to authenticated
  with check ((select public.is_app_admin()) and not is_admin);
create policy world_creators_delete_admin on public.world_creators for delete to authenticated
  using ((select public.is_app_admin()) and not is_admin);

drop policy worlds_insert_own on public.worlds;
create policy worlds_insert_own on public.worlds for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.can_create_worlds()));

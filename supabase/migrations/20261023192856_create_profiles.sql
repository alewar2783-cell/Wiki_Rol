-- F0 — Perfiles de usuario (DATA_MODEL §3.1)
-- Cada cuenta de Supabase Auth (login con Google) tiene un perfil público con su nombre y avatar.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Perfil público de cada usuario (1:1 con auth.users).';

-- Denegar por defecto (PERMISSIONS §1): sin política = sin acceso.
alter table public.profiles enable row level security;

-- Cada usuario ve y edita SOLO su perfil.
-- En F1, los miembros de un mismo mundo podrán ver los perfiles de sus compañeros.
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Nadie inserta ni borra perfiles directamente: los crea el trigger de abajo
-- y se borran solos al borrar la cuenta (on delete cascade).

-- updated_at automático
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_before_update_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Crear el perfil automáticamente cuando alguien se registra.
-- DEFINER: se ejecuta desde auth.users, donde el usuario aún no tiene permisos sobre public.profiles.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(new.email, '@', 1),
      'Sin nombre'
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger auth_users_after_insert_create_profile
  after insert on auth.users
  for each row execute function public.handle_new_user();

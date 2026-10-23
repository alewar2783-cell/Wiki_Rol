-- EJERCICIO 4 — Una MIGRACIÓN: un archivo SQL que cambia la estructura de la base de datos.
--
-- SQL es el idioma de las bases de datos. Las líneas que empiezan con -- son comentarios.
-- Las migraciones se guardan en orden (por la fecha del nombre del archivo) y así
-- cualquiera puede reconstruir la base de datos desde cero, paso a paso.

-- 1. Crear la TABLA "personajes": como una hoja de cálculo con columnas fijas.
create table public.personajes (
  -- id: un número único para cada fila, que la base de datos asigna sola
  id bigint generated always as identity primary key,
  -- text = texto. "not null" = obligatorio
  nombre text not null,
  raza text not null,
  clase text not null,
  -- integer = número entero. "check" = una regla: el nivel va de 1 a 20
  nivel integer not null default 1 check (nivel between 1 and 20),
  descripcion text,
  -- fecha y hora de creación, automática
  created_at timestamptz not null default now()
);

-- 2. Activar la SEGURIDAD POR FILA (RLS: Row Level Security).
-- Con RLS activado, NADIE puede leer ni escribir la tabla salvo que una REGLA (policy) lo permita.
-- Es el mecanismo que usará la wiki para que los secretos nunca lleguen a un jugador.
alter table public.personajes enable row level security;

-- 3. Una REGLA: cualquiera (incluso sin iniciar sesión, el rol "anon") puede LEER.
-- Nadie puede escribir desde la web, porque no hay ninguna regla que lo permita.
create policy "Cualquiera puede leer personajes"
  on public.personajes
  for select
  to anon, authenticated
  using (true);

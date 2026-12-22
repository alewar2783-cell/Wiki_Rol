-- Bestiario por piezas (parte 1): las piezas sueltas (especie, modificador, equipo, material, habilidad,
-- tipo y grupo) y las recetas (combinaciones y grupos de criaturas).
--
-- Una receta guarda REFERENCIAS a piezas, cantidades y ajustes; nunca una criatura calculada. Si falta una
-- pieza (se borró), la aplicación la saltea: por eso no hay claves foráneas dentro del `jsonb` y «Deshacer»
-- solo tiene que vaciar `deleted_at`.
--
-- Seguridad: las dos tablas son SOLO del GM del mundo (leer y escribir). No llevan visibilidad: ningún dato
-- del bestiario llega a un jugador, ni contadores ni errores distintos. La forma exacta de `data` la valida
-- la aplicación (src/lib/bestiary/schema.ts); la base vigila que sea un objeto, su tamaño y los topes.
--
-- Solo agrega cosas nuevas: la versión anterior de la aplicación funciona igual con esta migración puesta.
-- Volver atrás: drop table public.bestiary_recipes, public.bestiary_pieces;
--               drop function public.bestiary_check_limit();

create table public.bestiary_pieces (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  kind text not null check (kind in (
    'species', 'modifier', 'gear', 'material', 'ability', 'type', 'group')),
  name text not null check (length(btrim(name)) between 1 and 60),
  data jsonb not null default '{}'
    check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 12000),
  origin text not null default 'own' check (origin in ('base', 'own')),
  -- cuál es dentro de la base de fábrica: volver a cargarla no la repite aunque el GM le cambie el nombre
  base_key text check (length(base_key) between 1 and 60),
  starred boolean not null default false,
  hidden boolean not null default false, -- fuera del armador (no es la visibilidad de los jugadores)
  position text not null default 'a0' collate "C" check (length(position) <= 200), -- índice fraccionario
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((origin = 'base') = (base_key is not null))
);

create table public.bestiary_recipes (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  kind text not null check (kind in ('combo', 'group')),
  name text not null default '' check (char_length(name) <= 120), -- vacío: el nombre se arma solo
  data jsonb not null
    check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 24000),
  position text not null default 'a0' collate "C" check (length(position) <= 200),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index bestiary_pieces_world_idx on public.bestiary_pieces (world_id, kind, position);
-- dos clics seguidos en «Empezar con la base» no la cargan dos veces
create unique index bestiary_pieces_base_key on public.bestiary_pieces (world_id, kind, base_key)
  where deleted_at is null and base_key is not null;
create index bestiary_recipes_world_idx on public.bestiary_recipes (world_id, kind, position);

create trigger bestiary_pieces_set_updated_at before update on public.bestiary_pieces
  for each row execute function public.set_updated_at();
create trigger bestiary_recipes_set_updated_at before update on public.bestiary_recipes
  for each row execute function public.set_updated_at();
create trigger bestiary_pieces_audit after insert or update or delete on public.bestiary_pieces
  for each row execute function public.audit_row();
create trigger bestiary_recipes_audit after insert or update or delete on public.bestiary_recipes
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Topes por mundo: 600 piezas y 300 recetas vivas. Se mira una vez por sentencia (no por fila), después de
-- que la RLS ya aceptó las filas: un jugador recibe siempre 42501, nunca el aviso del tope.
-- De paso se vacía lo borrado hace más de 30 días (el «Deshacer» dura segundos).
-- ---------------------------------------------------------------------------
-- DEFINER: `authenticated` no tiene permiso de borrar filas.
create function public.bestiary_check_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max integer := tg_argv[0]::integer;
  v_world uuid;
  v_count integer;
begin
  for v_world in select distinct world_id from changed order by world_id loop
    -- dos altas a la vez no pasan el tope juntas
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(tg_table_name || v_world::text, 0));
    execute format('select count(*) from public.%I where world_id = $1 and deleted_at is null', tg_table_name)
      into v_count using v_world;
    if v_count > v_max then
      raise exception 'El bestiario de este mundo está lleno (máximo %)', v_max using errcode = '54000';
    end if;
    if tg_op = 'INSERT' then
      execute format(
        'delete from public.%I where world_id = $1 and deleted_at < now() - interval ''30 days''', tg_table_name)
        using v_world;
    end if;
  end loop;
  return null;
end;
$$;

create trigger bestiary_pieces_limit_insert after insert on public.bestiary_pieces
  referencing new table as changed for each statement execute function public.bestiary_check_limit('600');
create trigger bestiary_pieces_limit_update after update on public.bestiary_pieces
  referencing new table as changed for each statement execute function public.bestiary_check_limit('600');
create trigger bestiary_recipes_limit_insert after insert on public.bestiary_recipes
  referencing new table as changed for each statement execute function public.bestiary_check_limit('300');
create trigger bestiary_recipes_limit_update after update on public.bestiary_recipes
  referencing new table as changed for each statement execute function public.bestiary_check_limit('300');

-- ---------------------------------------------------------------------------
-- Permisos: solo el GM. Borrar es poner `deleted_at`; mundo, clase y origen no cambian nunca.
-- ---------------------------------------------------------------------------
alter table public.bestiary_pieces enable row level security;
alter table public.bestiary_recipes enable row level security;

create policy bestiary_pieces_gm on public.bestiary_pieces for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy bestiary_recipes_gm on public.bestiary_recipes for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.bestiary_pieces, public.bestiary_recipes from anon, authenticated;
grant select, insert on public.bestiary_pieces, public.bestiary_recipes to authenticated;
grant update (name, data, starred, hidden, position, deleted_at) on public.bestiary_pieces to authenticated;
grant update (name, data, position, deleted_at) on public.bestiary_recipes to authenticated;
revoke execute on function public.bestiary_check_limit() from public, anon, authenticated;

comment on table public.bestiary_pieces is
  'Bestiario por piezas: especies, modificadores, equipo, materiales, habilidades, tipos y grupos. Lee y escribe solo el GM.';
comment on table public.bestiary_recipes is
  'Bestiario: combinaciones y grupos guardados (referencias a piezas, nunca criaturas calculadas). Lee y escribe solo el GM.';

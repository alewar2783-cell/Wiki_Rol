-- F11a (calendarios): calendarios del mundo, sus lunas y la validación de las propiedades de tipo "date".
--
-- Una fecha se guarda como número de día; el calendario dice cómo se lee (src/engines/calendar). Los calendarios los
-- leen todos los miembros; las lunas van en tabla aparte para que una secreta no viaje (las reglas filtran filas, no
-- partes de un JSON). Escribe solo el GM. La app lee con get_calendars, que respeta "ver como".

create table public.calendars (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  epoch_day bigint not null default 0 check (abs(epoch_day) <= 1000000000000),
  config jsonb not null check (jsonb_typeof(config) = 'object' and char_length(config::text) <= 20000),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id)
);

create index calendars_world_idx on public.calendars (world_id);
create unique index calendars_one_default on public.calendars (world_id) where is_default;

-- position de 0 a 5 y sin repetir: así la base tampoco deja más de 6 lunas por calendario
create table public.calendar_moons (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  calendar_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  cycle_days int not null check (cycle_days between 2 and 1000),
  offset_days bigint not null default 0 check (abs(offset_days) <= 1000000000000),
  color text not null check (color in ('plata', 'rojo', 'azul', 'verde', 'violeta', 'dorado')),
  secret boolean not null default false,
  position int not null check (position between 0 and 5),
  unique (calendar_id, position),
  foreign key (calendar_id, world_id) references public.calendars (id, world_id) on delete cascade
);

create index calendar_moons_world_idx on public.calendar_moons (world_id);

create trigger calendars_updated_at before update on public.calendars
  for each row execute function public.set_updated_at();
create trigger calendars_audit after insert or update or delete on public.calendars
  for each row execute function public.audit_row();
create trigger calendar_moons_audit after insert or update or delete on public.calendar_moons
  for each row execute function public.audit_row();

alter table public.calendars enable row level security;
alter table public.calendar_moons enable row level security;

create policy calendars_select_member on public.calendars for select to authenticated
  using (world_id = any ((select public.my_world_ids())::uuid[]));
create policy calendars_write_gm on public.calendars for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

create policy calendar_moons_select on public.calendar_moons for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or (world_id = any ((select public.my_world_ids())::uuid[]) and not secret)
  );
create policy calendar_moons_write_gm on public.calendar_moons for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.calendars, public.calendar_moons from public, anon, authenticated;
grant select, delete on public.calendars, public.calendar_moons to authenticated;
grant insert (id, world_id, name, epoch_day, config, is_default) on public.calendars to authenticated;
grant update (name, epoch_day, config, is_default) on public.calendars to authenticated;
grant insert (id, world_id, calendar_id, name, cycle_days, offset_days, color, secret, position)
  on public.calendar_moons to authenticated;
grant update (name, cycle_days, offset_days, color, secret, position) on public.calendar_moons to authenticated;

comment on table public.calendars is
  'Calendarios del mundo (F11a). config = meses, semana y eras. Se guarda con save_calendar.';

-- ── No se borra un calendario en uso ──
-- Al purgar un mundo (borrado en cascada) el mundo ya no existe y la regla deja pasar.
create function public.calendars_check_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.worlds w where w.id = old.world_id)
     and (exists (select 1 from public.property_definitions d
                  where d.world_id = old.world_id and d.config ->> 'calendar_id' = old.id::text)
          or exists (select 1 from public.templates t
                     where t.world_id = old.world_id and strpos(t.infobox::text, old.id::text) > 0)) then
    raise exception 'Ese calendario está en uso en alguna propiedad o plantilla' using errcode = '23503';
  end if;
  return old;
end;
$$;

create trigger calendars_before_delete_check before delete on public.calendars
  for each row execute function public.calendars_check_delete();

-- Si se borra el predeterminado, pasa a serlo el más antiguo
create function public.calendars_promote_default()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_default and exists (select 1 from public.worlds w where w.id = old.world_id) then
    update public.calendars set is_default = true
    where id = (select c.id from public.calendars c
                where c.world_id = old.world_id order by c.created_at, c.id limit 1);
  end if;
  return null;
end;
$$;

create trigger calendars_after_delete_promote after delete on public.calendars
  for each row execute function public.calendars_promote_default();

-- ── Leer: la forma del motor (src/engines/calendar/types.ts) ──
create function public.get_calendars(p_world_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_is_gm boolean;
  v_result jsonb;
begin
  perform public.apply_view_as(p_world_id, p_as_participation);
  if p_world_id is null or not (p_world_id = any (public.my_world_ids())) then
    return '[]';
  end if;
  v_is_gm := public.acts_as_gm(p_world_id);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'name', c.name, 'epochDay', c.epoch_day, 'isDefault', c.is_default, 'config', c.config,
           'moons', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'id', m.id, 'name', m.name, 'cycleDays', m.cycle_days, 'offsetDays', m.offset_days,
                      'color', m.color, 'secret', m.secret) order by m.position, m.id)
             from public.calendar_moons m
             where m.calendar_id = c.id and (v_is_gm or not m.secret)), '[]'))
           order by c.is_default desc, c.created_at, c.name, c.id), '[]')
  into v_result
  from public.calendars c
  where c.world_id = p_world_id;
  return v_result;
end;
$$;

-- ── Guardar un calendario y sus lunas (todo o nada). p_id nulo = crear ──
create function public.save_calendar(
  p_world_id uuid,
  p_id uuid,
  p_name text,
  p_epoch_day bigint,
  p_config jsonb,
  p_moons jsonb
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_moons jsonb := coalesce(p_moons, '[]');
begin
  if p_world_id is null or not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM cambia los calendarios' using errcode = '42501';
  end if;
  if jsonb_typeof(v_moons) <> 'array' then
    raise exception 'Las lunas tienen que ser una lista' using errcode = '23514';
  end if;
  if jsonb_array_length(v_moons) > 6 then
    raise exception 'Un calendario tiene como mucho 6 lunas' using errcode = '23514';
  end if;

  if v_id is null then
    insert into public.calendars (world_id, name, epoch_day, config, is_default)
    values (p_world_id, btrim(p_name), coalesce(p_epoch_day, 0), p_config,
            not exists (select 1 from public.calendars c where c.world_id = p_world_id and c.is_default))
    returning id into v_id;
  else
    update public.calendars
    set name = btrim(p_name), epoch_day = coalesce(p_epoch_day, 0), config = p_config
    where id = v_id and world_id = p_world_id;
    if not found then
      raise exception 'Ese calendario no es de este mundo' using errcode = '22023';
    end if;
    delete from public.calendar_moons where calendar_id = v_id;
  end if;

  insert into public.calendar_moons (world_id, calendar_id, name, cycle_days, offset_days, color, secret, position)
  select p_world_id, v_id, btrim(m.value ->> 'name'), (m.value ->> 'cycleDays')::int,
         coalesce((m.value ->> 'offsetDays')::bigint, 0), m.value ->> 'color',
         coalesce((m.value ->> 'secret')::boolean, false), (m.n - 1)::int
  from jsonb_array_elements(v_moons) with ordinality as m(value, n);
  return v_id;
end;
$$;

create function public.set_default_calendar(p_id uuid)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select c.world_id into v_world from public.calendars c where c.id = p_id;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM cambia el calendario predeterminado' using errcode = '42501';
  end if;
  -- primero se quita y después se pone: el índice único se comprueba fila por fila
  update public.calendars set is_default = false where world_id = v_world and is_default and id <> p_id;
  update public.calendars set is_default = true where id = p_id and not is_default;
end;
$$;

-- ── El valor de una propiedad "date": { day: entero | null, precision } ──
create or replace function public.page_property_values_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_def record;
  v_collection uuid;
  v_target_collection text;
  v_ids uuid[];
  v_day jsonb;
  v_valid boolean;
begin
  select d.page_id, d.collection_id, d.type, d.config into v_def
  from public.property_definitions d where d.id = new.property_id;
  select p.collection_id into v_collection from public.pages p where p.id = new.page_id;
  if v_def.page_id is distinct from new.page_id
     and (v_def.collection_id is null or v_def.collection_id is distinct from v_collection) then
    raise exception 'La propiedad no es de esta página ni de su colección' using errcode = '23514';
  end if;

  if v_def.type = 'relation' then
    v_target_collection := v_def.config ->> 'collection_id';
    select coalesce(array_agg(p.id order by x.n), '{}') into v_ids
    from (
      select distinct on (t.e) t.e, t.n
      from jsonb_array_elements_text(
             case when jsonb_typeof(new.value -> 'page_ids') = 'array'
                  then new.value -> 'page_ids' else '[]' end) with ordinality as t(e, n)
      where public.is_uuid(t.e)
      order by t.e, t.n
    ) as x
    join public.pages p on p.id = x.e::uuid
    where p.world_id = new.world_id
      and p.id <> new.page_id
      and (v_target_collection is null or p.collection_id::text = v_target_collection);
    -- "una sola" página si la columna lo pide; nunca más de 50
    if v_def.config ->> 'multiple' = 'false' then
      v_ids := v_ids[1:1];
    end if;
    new.value := jsonb_build_object('page_ids', to_jsonb(coalesce(v_ids[1:50], '{}')));
  elsif v_def.type = 'date' then
    v_day := new.value -> 'day';
    v_valid := coalesce(new.value ->> 'precision' in ('year', 'month', 'day'), false);
    -- el case evita convertir a número algo que no lo es
    v_valid := v_valid and coalesce(case jsonb_typeof(v_day)
      when 'null' then true
      when 'number' then (v_day #>> '{}')::numeric % 1 = 0 and abs((v_day #>> '{}')::numeric) <= 1000000000000
      else false
    end, false);
    if not v_valid then
      raise exception 'Una fecha es un número de día (o vacío) y una precisión' using errcode = '23514';
    end if;
    new.value := jsonb_build_object('day', v_day, 'precision', new.value ->> 'precision');
  end if;
  return new;
end;
$$;

revoke all on function public.calendars_check_delete(), public.calendars_promote_default()
  from public, anon, authenticated;
revoke all on function public.get_calendars(uuid, uuid),
  public.save_calendar(uuid, uuid, text, bigint, jsonb, jsonb), public.set_default_calendar(uuid)
  from public, anon;
grant execute on function public.get_calendars(uuid, uuid),
  public.save_calendar(uuid, uuid, text, bigint, jsonb, jsonb), public.set_default_calendar(uuid)
  to authenticated;

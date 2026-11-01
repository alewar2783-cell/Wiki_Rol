-- Fichas modulares, parte 1 (docs/superpowers/specs/2026-11-01-fichas-modulares-base-design.md).
--
-- El MOLDE (sheet_templates) es del mundo y dice qué módulos y campos tiene una ficha.
-- La FICHA (character_sheets) es una por participación y copia su molde en filas:
-- un módulo por fila (sheet_modules) y un campo por fila (sheet_fields). Así el GM y el jugador
-- pueden cambiar datos distintos a la vez sin pisarse y cada cambio entra en el historial.
--
-- Nadie escribe directamente en estas tablas: las escrituras van por funciones.
-- Lo que se lee sigue la regla de siempre: lo oculto no viaja.

create type public.sheet_field_kind as enum
  ('number', 'dice', 'text', 'checkbox', 'resource', 'training', 'status');
-- template: viene del molde. player: lo agregó alguien a esta ficha (aplicar un molde no lo toca).
create type public.sheet_field_origin as enum ('template', 'player');

create table public.sheet_templates (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  preset text check (preset in ('dnd_simplificado', 'rolleandou', 'blank')),
  definition jsonb not null default '{"modules": []}',
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id)
);
create index sheet_templates_world_idx on public.sheet_templates (world_id);

alter table public.worlds add column default_sheet_template_id uuid;
alter table public.worlds add constraint worlds_default_sheet_template_fkey
  foreign key (default_sheet_template_id, id) references public.sheet_templates (id, world_id)
  on delete set null (default_sheet_template_id);

alter table public.characters add column portrait_asset_id uuid;
alter table public.characters add constraint characters_portrait_fkey
  foreign key (portrait_asset_id, world_id) references public.assets (id, world_id)
  on delete set null (portrait_asset_id);

create table public.character_sheets (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  participation_id uuid not null unique,
  template_id uuid,
  applied_version integer not null default 0,
  page_id uuid not null unique references public.pages (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  foreign key (participation_id, world_id) references public.participations (id, world_id) on delete cascade,
  foreign key (template_id, world_id) references public.sheet_templates (id, world_id)
    on delete set null (template_id)
);
create index character_sheets_world_idx on public.character_sheets (world_id);
create index character_sheets_template_idx on public.character_sheets (template_id);

create table public.sheet_modules (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null,
  sheet_id uuid not null,
  page_id uuid,
  key text not null check (key ~ '^[a-z0-9_]{1,40}$'),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  "group" text not null check ("group" in ('hud', 'trasfondo', 'stats')),
  hud boolean not null default false,
  is_public boolean not null default false,
  position text not null default 'a0',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sheet_id, key),
  unique (id, sheet_id),
  foreign key (sheet_id, world_id) references public.character_sheets (id, world_id) on delete cascade
);

create table public.sheet_fields (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null,
  sheet_id uuid not null,
  -- La página de la ficha: el historial y el informe de sesión filtran por ella
  page_id uuid,
  module_id uuid not null,
  key text not null check (key ~ '^[a-z0-9_]{1,40}$'),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  kind public.sheet_field_kind not null,
  config jsonb not null default '{}',
  value jsonb not null default '{}',
  formula text check (char_length(formula) <= 500),
  origin public.sheet_field_origin not null default 'template',
  is_hidden boolean not null default false,
  position text not null default 'a0',
  archived_at timestamptz,
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sheet_id, key),
  foreign key (sheet_id, world_id) references public.character_sheets (id, world_id) on delete cascade,
  foreign key (module_id, sheet_id) references public.sheet_modules (id, sheet_id) on delete cascade
);
create index sheet_fields_module_idx on public.sheet_fields (module_id);

create trigger sheet_templates_audit after insert or update or delete on public.sheet_templates
  for each row execute function public.audit_row();
create trigger sheet_modules_audit after insert or update or delete on public.sheet_modules
  for each row execute function public.audit_row();
create trigger sheet_fields_audit after insert or update or delete on public.sheet_fields
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Quién mira
-- ---------------------------------------------------------------------------

-- 'gm', 'owner' (su jugador), 'mate' (alguien de su partida) o null.
-- p_as_participation es "Ver como…": solo vale para el GM de ese mundo.
create function public.sheet_viewer(p_sheet_id uuid, p_as_participation uuid default null)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sheet record;
  v_parts uuid[];
begin
  select s.world_id, s.participation_id, pa.playthrough_id, s.page_id into v_sheet
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  where s.id = p_sheet_id;
  if v_sheet.world_id is null or not public.page_is_live(v_sheet.page_id) then
    return null;
  end if;
  if v_sheet.world_id = any (public.my_gm_world_ids()) then
    if p_as_participation is null then
      return 'gm';
    end if;
    v_parts := array[p_as_participation];
  else
    v_parts := public.my_participation_ids();
  end if;
  if v_sheet.participation_id = any (v_parts) then
    return 'owner';
  end if;
  if exists (select 1 from public.participations pa
             where pa.id = any (v_parts) and pa.playthrough_id = v_sheet.playthrough_id) then
    return 'mate';
  end if;
  return null;
end;
$$;

-- ¿Le llega algo de esta ficha a alguien de su partida? (hay algún módulo público)
create function public.sheet_has_public_module(p_sheet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.sheet_modules m
                 where m.sheet_id = p_sheet_id and m.is_public and m.archived_at is null);
$$;

-- ¿El usuario puede leer las filas de esta ficha, y hasta dónde? Las políticas usan esto.
create function public.sheet_row_readable(p_sheet_id uuid, p_is_public boolean, p_is_hidden boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case public.sheet_viewer(p_sheet_id)
    when 'gm' then true
    when 'owner' then not p_is_hidden
    when 'mate' then p_is_public and not p_is_hidden
    else false
  end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos de lectura
-- ---------------------------------------------------------------------------
alter table public.sheet_templates enable row level security;
alter table public.character_sheets enable row level security;
alter table public.sheet_modules enable row level security;
alter table public.sheet_fields enable row level security;

-- Los moldes son herramientas del GM
create policy sheet_templates_select on public.sheet_templates for select to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]));

create policy character_sheets_select on public.character_sheets for select to authenticated
  using (case public.sheet_viewer(id)
           when 'gm' then true
           when 'owner' then true
           when 'mate' then public.sheet_has_public_module(id)
           else false
         end);

create policy sheet_modules_select on public.sheet_modules for select to authenticated
  using (archived_at is null and public.sheet_row_readable(sheet_id, is_public, false));

create policy sheet_fields_select on public.sheet_fields for select to authenticated
  using (archived_at is null and exists (
    select 1 from public.sheet_modules m
    where m.id = module_id and m.archived_at is null
      and public.sheet_row_readable(sheet_id, m.is_public, is_hidden)));

revoke all on public.sheet_templates, public.character_sheets, public.sheet_modules,
  public.sheet_fields from anon, authenticated;
grant select on public.sheet_templates, public.character_sheets, public.sheet_modules,
  public.sheet_fields to authenticated;

-- ---------------------------------------------------------------------------
-- Leer una ficha: lo que quien mira puede ver, listo para dibujar
-- ---------------------------------------------------------------------------
create function public.get_sheet(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id, p_as_participation);
  v_sheet record;
begin
  if v_viewer is null or (v_viewer = 'mate' and not public.sheet_has_public_module(p_sheet_id)) then
    return null;
  end if;
  select s.id, s.world_id, s.participation_id, pa.playthrough_id, s.page_id, s.template_id,
         s.applied_version, c.name, c.portrait_asset_id, pr.display_name
  into v_sheet
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  join public.characters c on c.id = pa.character_id
  left join public.profiles pr on pr.id = c.player_user_id
  where s.id = p_sheet_id;

  return jsonb_build_object(
    'id', v_sheet.id,
    'worldId', v_sheet.world_id,
    'participationId', v_sheet.participation_id,
    'playthroughId', v_sheet.playthrough_id,
    'pageId', v_sheet.page_id,
    'templateId', v_sheet.template_id,
    'appliedVersion', v_sheet.applied_version,
    'viewer', v_viewer,
    'character', jsonb_build_object('name', v_sheet.name, 'playerName', v_sheet.display_name,
                                    'portraitAssetId', v_sheet.portrait_asset_id),
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'key', m.key, 'label', m.label, 'group', m."group", 'hud', m.hud,
               'isPublic', m.is_public, 'position', m.position)
             order by m.position, m.key)
      from public.sheet_modules m
      where m.sheet_id = p_sheet_id and m.archived_at is null
        and (v_viewer <> 'mate' or m.is_public)), '[]'),
    'fields', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'moduleId', f.module_id, 'key', f.key, 'label', f.label,
               'kind', f.kind, 'config', f.config, 'value', f.value, 'formula', f.formula,
               'origin', f.origin, 'isHidden', f.is_hidden, 'position', f.position)
             order by f.position, f.key)
      from public.sheet_fields f
      join public.sheet_modules m on m.id = f.module_id
      where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
        and (v_viewer = 'gm' or not f.is_hidden)
        and (v_viewer <> 'mate' or m.is_public)), '[]'));
end;
$$;

revoke all on function public.sheet_viewer(uuid, uuid), public.sheet_has_public_module(uuid),
  public.sheet_row_readable(uuid, boolean, boolean), public.get_sheet(uuid, uuid) from public, anon;
grant execute on function public.sheet_viewer(uuid, uuid), public.sheet_has_public_module(uuid),
  public.sheet_row_readable(uuid, boolean, boolean), public.get_sheet(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Tiempo real: el mismo aviso sin datos de siempre
-- ---------------------------------------------------------------------------
create function public.sheet_fields_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.page_id is not null then
    insert into public.sheet_events (world_id, page_id) values (new.world_id, new.page_id);
  end if;
  return null;
end;
$$;
create trigger sheet_fields_notify after update on public.sheet_fields
  for each row
  when (old.value is distinct from new.value or old.label is distinct from new.label
        or old.formula is distinct from new.formula or old.is_hidden is distinct from new.is_hidden
        or old.archived_at is distinct from new.archived_at)
  execute function public.sheet_fields_notify();
revoke execute on function public.sheet_fields_notify() from public, anon, authenticated;

drop policy sheet_events_select on public.sheet_events;
create policy sheet_events_select on public.sheet_events for select to authenticated
  using (world_id = any (public.my_gm_world_ids())
         or public.can_see_page(page_id)
         or exists (select 1 from public.character_sheets s where s.page_id = sheet_events.page_id));

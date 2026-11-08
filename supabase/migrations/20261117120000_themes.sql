-- F7 (Theming Engine), paso 1: los temas de mundo y de campaña.
--
-- Una fila por mundo (campaign_id nulo: el tema completo) y una por campaña (solo lo que esa campaña cambia, que se mezcla
-- encima del tema del mundo). Un tema no es secreto: lo leen todos los miembros del mundo. Se escribe SOLO con funciones
-- que validan todo (colores #rrggbb, números en rango, fuentes de la lista, fondo = una imagen de ese mundo): nada de CSS
-- libre. La app vuelve a verificar al dibujar (src/lib/theme/css.ts).

create table public.themes (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  campaign_id uuid,
  colors jsonb not null default '{}',
  fonts jsonb not null default '{}',
  shape jsonb not null default '{}',
  background jsonb not null default '{}',
  preset text check (preset is null or char_length(preset) <= 40),
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (campaign_id, world_id) references public.campaigns (id, world_id) on delete cascade
);

-- Una por mundo y una por campaña (el nulo del mundo cuenta como un valor aparte)
create unique index themes_one_per_scope
  on public.themes (world_id, coalesce(campaign_id, '00000000-0000-0000-0000-000000000000'::uuid));

alter table public.themes enable row level security;
revoke all on public.themes from public, anon, authenticated;
grant select on public.themes to authenticated;
create policy themes_select_member on public.themes for select to authenticated
  using (world_id = any ((select public.my_world_ids())::uuid[]));

create trigger themes_updated_at before update on public.themes
  for each row execute function public.set_updated_at();
create trigger themes_audit after insert or update or delete on public.themes
  for each row execute function public.audit_row();

comment on table public.themes is
  'Temas visuales (F7). campaign_id nulo = tema del mundo; si no, solo lo que la campaña cambia. Se escribe con save_theme.';

-- ── Las fuentes permitidas (la misma lista que src/lib/theme/fonts.ts; lo vigila db-fonts.test.ts) ──
create function public.theme_font_ids()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['inter', 'lora', 'eb-garamond', 'cormorant-garamond', 'merriweather', 'playfair-display', 'roboto-slab',
               'cinzel', 'medievalsharp', 'uncial-antiqua', 'almendra', 'im-fell-english', 'special-elite', 'orbitron',
               'rajdhani', 'caveat', 'creepster', 'press-start-2p', 'vt323'];
$$;

-- ── La validación: devuelve null si todo está bien, o por qué no ──
create function public.theme_problem(
  p_world_id uuid,
  p_colors jsonb,
  p_fonts jsonb,
  p_shape jsonb,
  p_background jsonb
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_value jsonb;
  v_color_keys constant text[] := array['bg', 'canvas', 'panel_bg', 'panel_border', 'panel_header_bg', 'panel_header_fg',
    'text', 'text_muted', 'link', 'link_missing', 'accent', 'success', 'warning', 'danger'];
begin
  if jsonb_typeof(p_colors) is distinct from 'object' or jsonb_typeof(p_fonts) is distinct from 'object'
     or jsonb_typeof(p_shape) is distinct from 'object' or jsonb_typeof(p_background) is distinct from 'object' then
    return 'Los grupos del tema tienen que ser objetos.';
  end if;

  for v_key, v_value in select * from jsonb_each(p_colors) loop
    if not (v_key = any (v_color_keys)) then return 'Color desconocido: ' || left(v_key, 40); end if;
    if jsonb_typeof(v_value) is distinct from 'string' or (v_value #>> '{}') !~* '^#[0-9a-f]{6}$' then
      return 'El color ' || v_key || ' tiene que ser #rrggbb.';
    end if;
  end loop;

  for v_key, v_value in select * from jsonb_each(p_fonts) loop
    if v_key not in ('display', 'body') then return 'Fuente desconocida: ' || left(v_key, 40); end if;
    if jsonb_typeof(v_value) is distinct from 'string'
       or not ((v_value #>> '{}') = any (public.theme_font_ids())) then
      return 'La fuente ' || v_key || ' no está en la lista.';
    end if;
  end loop;

  for v_key, v_value in select * from jsonb_each(p_shape) loop
    if v_key = 'radius' then
      if jsonb_typeof(v_value) is distinct from 'number' or (v_value #>> '{}') !~ '^[0-9]{1,2}$'
         or (v_value #>> '{}')::int > 24 then return 'El radio va de 0 a 24.'; end if;
    elsif v_key = 'borderWidth' then
      if jsonb_typeof(v_value) is distinct from 'number' or (v_value #>> '{}') !~ '^[0-4]$' then
        return 'El grosor del borde va de 0 a 4.';
      end if;
    elsif v_key = 'shadow' then
      if jsonb_typeof(v_value) is distinct from 'string' or (v_value #>> '{}') not in ('none', 'soft', 'strong') then
        return 'La sombra es none, soft o strong.';
      end if;
    else
      return 'Medida desconocida: ' || left(v_key, 40);
    end if;
  end loop;

  for v_key, v_value in select * from jsonb_each(p_background) loop
    if v_key = 'assetId' then
      if jsonb_typeof(v_value) = 'null' then
        continue;
      end if;
      if jsonb_typeof(v_value) is distinct from 'string' or (v_value #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         or not exists (select 1 from public.assets a
                        where a.id = (v_value #>> '{}')::uuid and a.world_id = p_world_id
                          and a.kind = 'image' and a.deleted_at is null) then
        return 'El fondo tiene que ser una imagen de este mundo.';
      end if;
    elsif v_key = 'fit' then
      if jsonb_typeof(v_value) is distinct from 'string' or (v_value #>> '{}') not in ('cover', 'repeat', 'center') then
        return 'El ajuste del fondo es cover, repeat o center.';
      end if;
    elsif v_key = 'veil' then
      if jsonb_typeof(v_value) is distinct from 'number' or (v_value #>> '{}') !~ '^[0-9]{1,3}$'
         or (v_value #>> '{}')::int > 100 then return 'La capa del fondo va de 0 a 100.'; end if;
    elsif v_key = 'fixed' then
      if jsonb_typeof(v_value) is distinct from 'boolean' then return 'Fijo es sí o no.'; end if;
    else
      return 'Dato de fondo desconocido: ' || left(v_key, 40);
    end if;
  end loop;

  return null;
end;
$$;

-- ── Guardar el tema del mundo (campaña nula) o el de una campaña ──
create function public.save_theme(
  p_world_id uuid,
  p_campaign_id uuid,
  p_colors jsonb,
  p_fonts jsonb,
  p_shape jsonb,
  p_background jsonb,
  p_preset text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_problem text;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM cambia el tema' using errcode = '42501';
  end if;
  if p_campaign_id is not null and not exists (
       select 1 from public.campaigns c where c.id = p_campaign_id and c.world_id = p_world_id) then
    raise exception 'Esa campaña no es de este mundo' using errcode = '22023';
  end if;
  v_problem := public.theme_problem(p_world_id, coalesce(p_colors, '{}'), coalesce(p_fonts, '{}'),
                                    coalesce(p_shape, '{}'), coalesce(p_background, '{}'));
  if v_problem is not null then
    raise exception '%', v_problem using errcode = '22023';
  end if;
  if p_preset is not null and char_length(p_preset) > 40 then
    raise exception 'El nombre del estilo es demasiado largo' using errcode = '22023';
  end if;

  insert into public.themes (world_id, campaign_id, colors, fonts, shape, background, preset, updated_by)
  values (p_world_id, p_campaign_id, coalesce(p_colors, '{}'), coalesce(p_fonts, '{}'), coalesce(p_shape, '{}'),
          coalesce(p_background, '{}'), p_preset, (select auth.uid()))
  on conflict (world_id, (coalesce(campaign_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  do update set colors = excluded.colors, fonts = excluded.fonts, shape = excluded.shape,
                background = excluded.background, preset = excluded.preset, updated_by = excluded.updated_by;
end;
$$;

-- «Volver a heredar todo»: borra el tema de una campaña
create function public.reset_campaign_theme(p_world_id uuid, p_campaign_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM cambia el tema' using errcode = '42501';
  end if;
  delete from public.themes where world_id = p_world_id and campaign_id = p_campaign_id;
end;
$$;

-- ── El interruptor personal: «usar siempre el aspecto estándar» ──
alter table public.profiles add column use_world_themes boolean not null default true;

create function public.set_use_world_themes(p_enabled boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  update public.profiles set use_world_themes = coalesce(p_enabled, true) where id = (select auth.uid());
end;
$$;

revoke all on function public.theme_font_ids(), public.theme_problem(uuid, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.save_theme(uuid, uuid, jsonb, jsonb, jsonb, jsonb, text),
  public.reset_campaign_theme(uuid, uuid), public.set_use_world_themes(boolean) from public, anon;
grant execute on function public.save_theme(uuid, uuid, jsonb, jsonb, jsonb, jsonb, text),
  public.reset_campaign_theme(uuid, uuid), public.set_use_world_themes(boolean) to authenticated;

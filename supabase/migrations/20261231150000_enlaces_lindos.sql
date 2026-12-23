-- Enlaces lindos (T11, docs/PLAN-ENLACES.md): /w/eldoria/fichas/los-lobos/lyra y /w/eldoria/p/la-cueva
--
--   · En una partida no hay dos personajes de jugador activos con el mismo nombre (al unirse, renombrar, reactivar o asignar).
--     Solo cuentan los que los jugadores ya ven: uno sin jugador es un secreto del GM y no provoca ningún error.
--   · Buscar una ficha o una página por su nombre, entre lo que ve quien pregunta. Oculto e inexistente dan lo mismo: nada.
--   · La dirección linda de una ficha o página, o null si le queda el código.
--   · ¿Ya hay una página con este título, entre las que ves?
--
-- Solo agrega: la versión anterior de la app sigue andando. Para volver atrás alcanza con borrar los dos triggers y las
-- funciones de este archivo; ningún dato cambia.

-- ---------------------------------------------------------------------------
-- Comparar nombres
-- ---------------------------------------------------------------------------
-- «  LYRÁ   Vientoalto » y «Lyra Vientoalto» son el mismo nombre
create function public.name_key(p_text text)
returns text
language sql
immutable
parallel safe
return btrim(regexp_replace(public.normalize_text(p_text), '\s+', ' ', 'g'));

-- El tramo legible de una dirección: «La cueva de Ébano» → «la-cueva-de-ebano» (igual que slugify, src/lib/slug.ts).
-- Sin "set search_path" a propósito, como normalize_text: así se usa en un índice y se copia dentro de la consulta.
create function public.address_slug(p_text text)
returns text
language sql
immutable
parallel safe
return rtrim(left(btrim(regexp_replace(
  lower(regexp_replace(normalize(coalesce(p_text, ''), NFD), '[\u0300-\u036f]', '', 'g') collate "C"),
  '[^a-z0-9]+', '-', 'g'), '-'), 60), '-');

revoke execute on function public.name_key(text), public.address_slug(text) from public, anon;
grant execute on function public.name_key(text), public.address_slug(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Un nombre por partida
-- ---------------------------------------------------------------------------
-- DEFINER: quien se une todavía no ve los personajes de la partida; y bloquea la partida para que dos personas que se unen
-- a la vez no se queden con el mismo nombre. Solo mira personajes CON jugador (los que ve cualquier miembro del mundo): si
-- el nombre lo tiene uno sin jugador, no pasa nada, ni acá ni en la respuesta.
create function public.check_character_name()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_character uuid;
  v_playthroughs uuid[];
begin
  if tg_table_name = 'characters' then
    if new.player_user_id is null or new.status <> 'active' then
      return null;
    end if;
    -- Ya contaba y se sigue llamando igual: no hay nada nuevo que revisar
    if old.player_user_id is not null and old.status = 'active'
       and public.name_key(old.name) = public.name_key(new.name) then
      return null;
    end if;
    v_character := new.id;
    select coalesce(array_agg(pa.playthrough_id), '{}') into v_playthroughs
    from public.participations pa where pa.character_id = new.id and pa.status = 'active';
  else
    if new.status <> 'active' then
      return null;
    end if;
    v_character := new.character_id;
    v_playthroughs := array[new.playthrough_id];
  end if;

  perform 1 from public.playthroughs t where t.id = any (v_playthroughs) order by t.id for no key update;

  if exists (
    select 1
    from public.characters me
    join public.participations pa on pa.playthrough_id = any (v_playthroughs)
      and pa.character_id <> me.id and pa.status = 'active'
    join public.characters other on other.id = pa.character_id
      and other.player_user_id is not null and other.status = 'active'
      and public.name_key(other.name) = public.name_key(me.name)
    where me.id = v_character and me.player_user_id is not null and me.status = 'active'
  ) then
    raise exception 'Ya hay un personaje con ese nombre en la partida' using errcode = '23505';
  end if;
  return null;
end;
$$;
revoke execute on function public.check_character_name() from public, anon, authenticated;

create trigger characters_after_update_check_name
  after update of name, status, player_user_id on public.characters
  for each row execute function public.check_character_name();
create trigger participations_after_write_check_name
  after insert or update of status, character_id, playthrough_id on public.participations
  for each row execute function public.check_character_name();

-- ---------------------------------------------------------------------------
-- Fichas: /fichas/<partida>/<nombre>
-- ---------------------------------------------------------------------------
-- INVOKER: cada tabla pasa por su RLS. Un personaje sin jugador, una partida en la papelera o una ficha sin nada público
-- para ese compañero no aparecen, igual que un nombre inventado. Mini-fichas y modelos quedan afuera.
create function public.resolve_sheet_address(p_world_slug text, p_playthrough text, p_name text)
returns table (id uuid, character_name text, playthrough_name text, campaign_name text)
language sql
stable
security invoker
set search_path = ''
as $$
  with named as materialized (
    select pa.id, c.name as character_name, t.name as playthrough_name, ca.name as campaign_name
    from public.worlds w
    join public.playthroughs t on t.world_id = w.id
      and public.address_slug(t.name) = nullif(public.address_slug(p_playthrough), '')
    join public.campaigns ca on ca.id = t.campaign_id
    join public.participations pa on pa.playthrough_id = t.id
    join public.characters c on c.id = pa.character_id
      and public.address_slug(c.name) = nullif(public.address_slug(p_name), '')
    where w.slug = p_world_slug
  )
  select s.id, n.character_name, n.playthrough_name, n.campaign_name
  from named n
  join public.character_sheets s on s.participation_id = n.id and s.kind = 'character'
  order by n.campaign_name, n.playthrough_name, n.character_name, s.id
  limit 20;
$$;

-- La dirección linda de una ficha para quien pregunta («los-lobos/lyra»), o null si le queda el código: no la ve, ve dos con
-- la misma, el nombre es solo de símbolos, o se llama como una pantalla de la ficha (/importar).
create function public.get_sheet_address(p_sheet_id uuid)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select me.playthrough || '/' || me.name
  from (
    select w.slug, public.address_slug(t.name) as playthrough, public.address_slug(c.name) as name
    from public.character_sheets s
    join public.participations pa on pa.id = s.participation_id
    join public.characters c on c.id = pa.character_id
    join public.playthroughs t on t.id = pa.playthrough_id
    join public.worlds w on w.id = s.world_id
    where s.id = p_sheet_id and s.kind = 'character'
  ) me
  where me.name <> 'importar'
    and (select count(*) from public.resolve_sheet_address(me.slug, me.playthrough, me.name)) = 1;
$$;

-- ---------------------------------------------------------------------------
-- Páginas: /p/<título>, o /p/<campaña o partida>/<título> si es de una
-- ---------------------------------------------------------------------------
create index pages_address_idx on public.pages (world_id, public.address_slug(title));

-- DEFINER: con la RLS de pages el índice no se usaría (address_slug no es "leakproof") y se revisarían todas las páginas del
-- mundo. Quién ve qué se calcula una vez con viewer_scope + scope_sees, como en el árbol y la búsqueda. Lo oculto se descarta
-- acá mismo: quien pregunta recibe lo mismo que por un título inventado.
create function public.resolve_page_address(p_world_slug text, p_scope text, p_title text)
returns table (id uuid, title text, kind public.page_kind, scope_name text, folder_title text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_world uuid;
  v_see record;
  v_scope text := public.address_slug(p_scope);
  v_title text := public.address_slug(p_title);
begin
  select w.id into v_world from public.worlds w where w.slug = p_world_slug;
  if v_world is null or v_title = '' or (p_scope is not null and v_scope = '') then
    return;
  end if;
  v_see := public.viewer_scope(v_world);
  if not coalesce(v_see.member, false) then
    return;
  end if;
  return query
  select p.id, p.title, p.kind, coalesce(t.name, ca.name),
    -- La carpeta ayuda a elegir entre dos iguales: solo si también se ve
    case when f.deleted_at is null and public.scope_sees(v_see.sees_all, v_see.member, v_see.parts, v_see.viewer,
                                                        f.eff_visibility, f.eff_visible_to, f.owner_user_id)
         then f.title end
  from public.pages p
  left join public.playthroughs t on t.id = p.playthrough_id and t.deleted_at is null
  left join public.campaigns ca on ca.id = p.campaign_id and ca.deleted_at is null
  left join public.pages f on f.id = p.parent_id
  where p.world_id = v_world
    and public.address_slug(p.title) = v_title
    and p.deleted_at is null
    and p.kind not in ('item', 'ability')
    and public.scope_sees(v_see.sees_all, v_see.member, v_see.parts, v_see.viewer,
                          p.eff_visibility, p.eff_visible_to, p.owner_user_id)
    and case when p_scope is null then p.playthrough_id is null and p.campaign_id is null
             else public.address_slug(coalesce(t.name, ca.name)) = v_scope end
  order by p.title, p.id
  limit 20;
end;
$$;

-- La dirección linda de una página para quien pregunta («la-cueva» o «los-lobos/la-cueva»), o null si le queda el código.
-- DEFINER: arma el tramo con el título, pero solo contesta si resolve_page_address le devuelve esa página y ninguna otra.
create function public.get_page_address(p_page_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page record;
  v_title text;
  v_found uuid[];
begin
  select w.slug, p.title, coalesce(t.name, ca.name) as scope_name,
         p.playthrough_id is not null or p.campaign_id is not null as scoped
  into v_page
  from public.pages p
  join public.worlds w on w.id = p.world_id
  left join public.playthroughs t on t.id = p.playthrough_id and t.deleted_at is null
  left join public.campaigns ca on ca.id = p.campaign_id and ca.deleted_at is null
  where p.id = p_page_id;
  if v_page.slug is null or (v_page.scoped and v_page.scope_name is null) then
    return null;
  end if;
  v_title := public.address_slug(v_page.title);
  -- Un título que termina como un código («Sala 12345678») se confundiría con uno
  if not v_page.scoped and v_title ~ '(^|-)([0-9a-f]{8}|[0-9a-f]{12})$' then
    return null;
  end if;
  select array_agg(a.id) into v_found
  from public.resolve_page_address(v_page.slug, v_page.scope_name, v_page.title) a;
  if v_found is distinct from array[p_page_id] then
    return null;
  end if;
  return case when v_page.scoped then public.address_slug(v_page.scope_name) || '/' || v_title else v_title end;
end;
$$;

-- ¿Ya hay una página con este título, entre las que ve quien pregunta? Para avisar al crear, sin impedirlo.
-- DEFINER: por lo mismo que resolve_page_address. Una página oculta para quien pregunta da false, como si no existiera.
create function public.page_title_taken(p_world_id uuid, p_title text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_see record;
begin
  v_see := public.viewer_scope(p_world_id);
  if not coalesce(v_see.member, false) then
    return false;
  end if;
  return exists (
    select 1 from public.pages p
    where p.world_id = p_world_id
      and public.address_slug(p.title) = public.address_slug(p_title)
      and public.name_key(p.title) = public.name_key(p_title)
      and p.deleted_at is null
      and p.kind not in ('item', 'ability')
      and public.scope_sees(v_see.sees_all, v_see.member, v_see.parts, v_see.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id));
end;
$$;

revoke execute on function public.resolve_sheet_address(text, text, text), public.get_sheet_address(uuid),
  public.resolve_page_address(text, text, text), public.get_page_address(uuid),
  public.page_title_taken(uuid, text) from public, anon;
grant execute on function public.resolve_sheet_address(text, text, text), public.get_sheet_address(uuid),
  public.resolve_page_address(text, text, text), public.get_page_address(uuid),
  public.page_title_taken(uuid, text) to authenticated;

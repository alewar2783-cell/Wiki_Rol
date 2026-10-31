-- F6.6: campana de avisos (NOTIF-01..04, REQ-05, S-04).
--
-- Avisos al GM: nueva solicitud de conocimiento. Avisos al jugador: su solicitud cambió de
-- estado y nueva información revelada (S-04: cuando el GM le revela algo de una página).
--
-- NOTIF-04 / F-31: el aviso guarda solo ids. El texto se arma AL LEERLO con lo que el
-- destinatario puede ver en ese momento: un título que ya no ve sale como "???" (y un "nueva
-- información" de una página que no ve ni se muestra). Nadie lee la tabla directamente.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('knowledge_request', 'request_resolved', 'revealed')),
  request_id uuid references public.knowledge_requests (id) on delete cascade,
  page_id uuid references public.pages (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, world_id, created_at desc);
-- Un solo "nueva información en X" sin leer por persona y página (las cascadas de visibilidad
-- tocan muchos bloques a la vez)
create unique index notifications_revealed_unread_idx on public.notifications (user_id, page_id)
  where kind = 'revealed' and read_at is null;

comment on table public.notifications is
  'Avisos de la campana (NOTIF). Solo ids; el texto se arma al leer (my_notifications).';

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Revelaciones (S-04): cuando el GM hace visible algo de una página a alguien que antes no lo
-- veía, ese jugador recibe "Nueva información en «página»". Solo cuando revela el GM (no cuando
-- alguien entra en una partida ni cuando un jugador publica su diario).
-- ---------------------------------------------------------------------------
-- El GM puede revelar en silencio (S-04): Ajustes → "Avisar a los jugadores al revelarles algo"
alter table public.worlds add column notify_reveals boolean not null default true;

-- Las participaciones que ven algo con esta visibilidad efectiva
create function public.parts_seeing(
  p_world_id uuid,
  p_eff_visibility public.visibility_level,
  p_eff_visible_to uuid[]
)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select case p_eff_visibility
    when 'all' then coalesce((select array_agg(id) from public.participations where world_id = p_world_id), '{}')
    when 'custom' then p_eff_visible_to
    else '{}'::uuid[]
  end;
$$;

create function public.notify_reveal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_page uuid;
  v_new uuid[];
begin
  if v_actor is null or not (new.world_id = any (public.my_gm_world_ids()))
     or not (select w.notify_reveals from public.worlds w where w.id = new.world_id) then
    return null;
  end if;
  v_page := case when tg_table_name = 'pages' then new.id
                 else (to_jsonb(new) ->> 'page_id')::uuid end;
  if v_page is null then
    return null; -- una columna de colección: no es de una página
  end if;
  v_new := array(select unnest(public.parts_seeing(new.world_id, new.eff_visibility, new.eff_visible_to))
                 except
                 select unnest(public.parts_seeing(old.world_id, old.eff_visibility, old.eff_visible_to)));
  if cardinality(v_new) = 0 then
    return null;
  end if;
  insert into public.notifications (world_id, user_id, kind, page_id)
  select distinct new.world_id, c.player_user_id, 'revealed', v_page
  from public.participations pa
  join public.characters c on c.id = pa.character_id
  where pa.id = any (v_new) and c.player_user_id is not null and c.player_user_id <> v_actor
  on conflict (user_id, page_id) where kind = 'revealed' and read_at is null
    do update set created_at = now();
  return null;
end;
$$;

create trigger pages_notify_reveal after update on public.pages
  for each row when (old.eff_visibility is distinct from new.eff_visibility
                     or old.eff_visible_to is distinct from new.eff_visible_to)
  execute function public.notify_reveal();
create trigger blocks_notify_reveal after update on public.blocks
  for each row when (old.eff_visibility is distinct from new.eff_visibility
                     or old.eff_visible_to is distinct from new.eff_visible_to)
  execute function public.notify_reveal();
create trigger property_definitions_notify_reveal after update on public.property_definitions
  for each row when (old.eff_visibility is distinct from new.eff_visibility
                     or old.eff_visible_to is distinct from new.eff_visible_to)
  execute function public.notify_reveal();
create trigger page_property_values_notify_reveal after update on public.page_property_values
  for each row when (old.eff_visibility is distinct from new.eff_visibility
                     or old.eff_visible_to is distinct from new.eff_visible_to)
  execute function public.notify_reveal();
create trigger infobox_images_notify_reveal after update on public.infobox_images
  for each row when (old.eff_visibility is distinct from new.eff_visibility
                     or old.eff_visible_to is distinct from new.eff_visible_to)
  execute function public.notify_reveal();

-- ---------------------------------------------------------------------------
-- Solicitudes: nueva → aviso al GM; resuelta → aviso a quien la pidió. Ese ya recibe "tu
-- solicitud fue aprobada": no hace falta además "nueva información" para él (para los demás a
-- los que se revela, sí)
-- ---------------------------------------------------------------------------
create function public.notify_knowledge_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (world_id, user_id, kind, request_id)
    select new.world_id, w.owner_id, 'knowledge_request', new.id
    from public.worlds w where w.id = new.world_id;
  elsif old.status = 'pending' and new.status <> 'pending' then
    delete from public.notifications n
    where n.user_id = new.requester_user_id and n.kind = 'revealed' and n.page_id = new.page_id
      and n.read_at is null and n.created_at >= now() - interval '1 minute';
    insert into public.notifications (world_id, user_id, kind, request_id)
    values (new.world_id, new.requester_user_id, 'request_resolved', new.id);
  end if;
  return null;
end;
$$;

create trigger knowledge_requests_notify
  after insert or update of status on public.knowledge_requests
  for each row execute function public.notify_knowledge_request();

-- ---------------------------------------------------------------------------
-- Leer los avisos: el texto con lo que HOY veo (NOTIF-04)
-- ---------------------------------------------------------------------------
create function public.my_notifications(p_world_id uuid, p_limit integer default 30)
returns table (
  id uuid,
  kind text,
  created_at timestamptz,
  read boolean,
  -- el destino al pulsar (solo si lo veo)
  request_id uuid,
  page_id uuid,
  -- piezas del texto: título de la página (null = "???"), quién y el estado
  page_title text,
  who text,
  status public.request_status
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.kind, n.created_at, n.read_at is not null,
         n.request_id,
         vp.id,
         vp.title,
         case when n.kind = 'knowledge_request' then c.name || ' · ' || pt.name end,
         r.status
  from public.notifications n
  left join public.knowledge_requests r on r.id = n.request_id
  left join public.participations pa on pa.id = r.participation_id
  left join public.characters c on c.id = pa.character_id
  left join public.playthroughs pt on pt.id = pa.playthrough_id
  left join lateral (
    select p.id, p.title from public.pages p
    where p.id = coalesce(n.page_id, r.page_id) and p.world_id = n.world_id
      and (n.world_id = any (public.my_gm_world_ids())
           or (p.deleted_at is null
               and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
               -- una solicitud desde un "???" a un bloque: también hay que ver ese bloque
               and (r.target_block_id is null or exists (
                     select 1 from public.blocks tb
                     where tb.id = r.target_block_id and tb.deleted_at is null
                       and public.can_see(tb.world_id, tb.eff_visibility, tb.eff_visible_to,
                                          tb.eff_owner_user_id)))))
  ) vp on true
  where n.user_id = (select auth.uid()) and n.world_id = p_world_id
    -- "nueva información" de algo que ya no veo: no se muestra
    and (n.kind <> 'revealed' or vp.id is not null)
  order by n.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

create function public.my_unread_notifications(p_world_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.my_notifications(p_world_id, 100) where not read;
$$;

-- Marcar como leídos (todos, o los indicados)
create function public.mark_notifications_read(p_world_id uuid, p_ids uuid[] default null)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.notifications
  set read_at = now()
  where user_id = (select auth.uid()) and world_id = p_world_id and read_at is null
    and (p_ids is null or id = any (p_ids));
$$;

revoke all on function public.notify_knowledge_request(), public.notify_reveal(),
  public.parts_seeing(uuid, public.visibility_level, uuid[])
  from public, anon, authenticated;
revoke all on function public.my_notifications(uuid, integer), public.my_unread_notifications(uuid),
  public.mark_notifications_read(uuid, uuid[])
  from public, anon;
grant execute on function public.my_notifications(uuid, integer), public.my_unread_notifications(uuid),
  public.mark_notifications_read(uuid, uuid[])
  to authenticated;

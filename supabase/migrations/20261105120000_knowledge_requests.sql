-- F6.3: solicitudes de conocimiento, lado del jugador (REQ-01a/b, REQ-04, REQ-05, REQ-06, K-03, K-04).
--
-- Un jugador pide "más información" sobre una página que ve, o sobre una parte concreta (un
-- bloque que ve), con un motivo y, si quiere, entradas de su diario como prueba. La solicitud
-- queda en su participación activa. El GM decide (F6.4).
--
-- Pedir no revela nada (REQ-04): el jugador solo puede pedir sobre lo que ya ve, y su lista de
-- solicitudes solo le devuelve el estado, su mensaje y el del GM (más el título de la página si
-- HOY la ve). Nadie lee la tabla directamente: todo pasa por las funciones de abajo.

create type public.request_status as enum ('pending', 'approved', 'partially_approved', 'rejected');

create table public.knowledge_requests (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  participation_id uuid not null references public.participations (id) on delete cascade,
  requester_user_id uuid not null references auth.users (id) on delete cascade,
  page_id uuid not null references public.pages (id) on delete cascade,
  -- si se pidió desde una mención a un bloque concreto (F6.5)
  target_block_id uuid references public.blocks (id) on delete set null,
  -- la parte desde donde se pidió: el bloque seleccionado (o el de la mención ???, F6.5)
  source_block_id uuid references public.blocks (id) on delete set null,
  message text not null check (char_length(message) between 1 and 1000),
  evidence_page_ids uuid[] not null default '{}' check (cardinality(evidence_page_ids) <= 5),
  status public.request_status not null default 'pending',
  gm_message text check (char_length(gm_message) <= 1000),
  revealed jsonb,
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index knowledge_requests_world_idx on public.knowledge_requests (world_id, status, created_at desc);
create index knowledge_requests_requester_idx on public.knowledge_requests (requester_user_id, world_id, status);

comment on table public.knowledge_requests is
  'Solicitudes de conocimiento (REQ). Sin acceso directo: create/withdraw/my_knowledge_requests.';

-- Sin políticas: page_id puede ser una página oculta para quien la pidió (F6.5) y las
-- solicitudes de un compañero no se ven (K-04)
alter table public.knowledge_requests enable row level security;
revoke all on public.knowledge_requests from public, anon, authenticated;

-- Máximo de solicitudes pendientes por jugador y mundo (K-03)
create function public.max_pending_requests()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 5;
$$;

-- ---------------------------------------------------------------------------
-- Pedir información (REQ-01a: la página; REQ-01b: una parte de ella)
-- ---------------------------------------------------------------------------
create function public.create_knowledge_request(
  p_page_id uuid,
  p_message text,
  p_source_block_id uuid default null,
  p_evidence_page_ids uuid[] default '{}'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_page public.pages;
  v_user uuid := (select auth.uid());
  v_part uuid;
  v_message text := btrim(coalesce(p_message, ''));
  v_evidence uuid[] := coalesce(array(select distinct unnest(p_evidence_page_ids)), '{}');
  v_id uuid;
begin
  select * into v_page from public.pages where id = p_page_id;
  -- Una página que no ve es como si no existiera (misma respuesta)
  if v_page.id is null or v_page.deleted_at is not null
     or not (v_page.world_id = any (public.my_world_ids()))
     or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                           v_page.owner_user_id) then
    raise exception 'page not found' using errcode = 'P0002';
  end if;
  if v_page.world_id = any (public.my_gm_world_ids()) then
    raise exception 'Solo los jugadores piden información' using errcode = '42501';
  end if;
  v_part := public.my_active_participation(v_page.world_id);
  if v_part is null then
    raise exception 'no_active' using errcode = 'P0001', hint = 'Elige con qué personaje juegas.';
  end if;
  if char_length(v_message) not between 1 and 1000 then
    raise exception 'La solicitud necesita un motivo' using errcode = '22023';
  end if;

  -- La parte: un bloque vivo de esa página que quien pide ve
  if p_source_block_id is not null and not exists (
       select 1 from public.blocks b
       where b.id = p_source_block_id and b.page_id = v_page.id and b.deleted_at is null
         and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)) then
    raise exception 'block not found' using errcode = 'P0002';
  end if;

  -- Las pruebas: entradas vivas de SU diario en esa partida
  if cardinality(v_evidence) > 5 or exists (
       select 1 from unnest(v_evidence) as e(id)
       where not public.is_my_journal_entry(e.id)
          or not exists (select 1 from public.pages p
                         where p.id = e.id and p.journal_participation_id = v_part)) then
    raise exception 'Las pruebas tienen que ser entradas de tu diario' using errcode = '22023';
  end if;

  -- Una a la vez por jugador para contar bien las pendientes
  perform pg_advisory_xact_lock(hashtext('knowledge_requests:' || v_user::text || ':' || v_page.world_id::text));
  if exists (select 1 from public.knowledge_requests r
             where r.participation_id = v_part and r.page_id = v_page.id and r.status = 'pending'
               and r.source_block_id is not distinct from p_source_block_id) then
    raise exception 'duplicate' using errcode = 'P0001', hint = 'Ya pediste esto y está pendiente.';
  end if;
  if (select count(*) from public.knowledge_requests r
      where r.requester_user_id = v_user and r.world_id = v_page.world_id and r.status = 'pending')
     >= public.max_pending_requests() then
    raise exception 'too_many' using errcode = 'P0001',
      hint = 'Tienes 5 solicitudes pendientes: espera a que el GM responda o retira alguna.';
  end if;

  insert into public.knowledge_requests (world_id, participation_id, requester_user_id, page_id,
                                         source_block_id, message, evidence_page_ids)
  values (v_page.world_id, v_part, v_user, v_page.id, p_source_block_id, v_message, v_evidence)
  returning id into v_id;
  return v_id;
end;
$$;

-- Retirar una solicitud pendiente (no deja rastro: nada se reveló)
create function public.withdraw_knowledge_request(p_request_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from public.knowledge_requests
  where id = p_request_id and requester_user_id = (select auth.uid()) and status = 'pending';
  if not found then
    raise exception 'request not found' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Mis solicitudes (REQ-05): solo las mías, y de cada una lo que HOY puedo ver
-- ---------------------------------------------------------------------------
create function public.my_knowledge_requests(p_world_id uuid)
returns table (
  id uuid,
  status public.request_status,
  message text,
  gm_message text,
  created_at timestamptz,
  resolved_at timestamptz,
  participation_label text,
  -- null si hoy no la ve (la pantalla dice "???")
  page_id uuid,
  page_title text,
  -- el texto de la parte sobre la que preguntó, si la sigue viendo
  source_snippet text,
  evidence jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.message, r.gm_message, r.created_at, r.resolved_at,
         c.name || ' · ' || pt.name,
         case when vp.id is not null then r.page_id end,
         vp.title,
         (select nullif(left(public.block_plain_text(b.content, b.world_id), 200), '')
          from public.blocks b
          where b.id = r.source_block_id and b.deleted_at is null and vp.id is not null
            and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)),
         coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title) order by e.title)
                   from public.pages e
                   where e.id = any (r.evidence_page_ids) and e.deleted_at is null
                     and public.can_see(e.world_id, e.eff_visibility, e.eff_visible_to, e.owner_user_id)),
                  '[]')
  from public.knowledge_requests r
  join public.participations pa on pa.id = r.participation_id
  join public.characters c on c.id = pa.character_id
  join public.playthroughs pt on pt.id = pa.playthrough_id
  left join lateral (
    select p.id, p.title from public.pages p
    where p.id = r.page_id and p.deleted_at is null
      and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  ) vp on true
  where r.world_id = p_world_id and r.requester_user_id = (select auth.uid())
  order by (r.status = 'pending') desc, r.created_at desc;
$$;

revoke all on function public.create_knowledge_request(uuid, text, uuid, uuid[]),
  public.withdraw_knowledge_request(uuid), public.my_knowledge_requests(uuid)
  from public, anon;
grant execute on function public.create_knowledge_request(uuid, text, uuid, uuid[]),
  public.withdraw_knowledge_request(uuid), public.my_knowledge_requests(uuid)
  to authenticated;

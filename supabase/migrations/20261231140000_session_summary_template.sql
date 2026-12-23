-- T3 (M3 del plan de plantillas): con qué plantilla nace el resumen de cada sesión de una partida.
--
-- La elección va en una tabla aparte y no en `playthroughs` porque los jugadores leen esa tabla: así un jugador no se
-- entera de que hay una plantilla, ni de cuál es. Sin fila, todo sigue como antes (página en blanco).
--
-- Volver atrás: correr de nuevo `start_game_session` de 20261102120000_auto_sessions_audit.sql y después
--   drop table public.playthrough_session_templates;
-- (los resúmenes ya creados no cambian).

create table public.playthrough_session_templates (
  world_id uuid not null references public.worlds (id) on delete cascade,
  playthrough_id uuid not null,
  template_id uuid not null,
  -- Con el mundo adelante: si la clave fuera solo la partida, el GM de otro mundo sabría por el código de error si una
  -- partida ajena tiene plantilla
  primary key (world_id, playthrough_id),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  -- Si se borra la plantilla, la partida vuelve a la página en blanco
  foreign key (template_id, world_id) references public.templates (id, world_id) on delete cascade
);
create index playthrough_session_templates_playthrough_idx
  on public.playthrough_session_templates (playthrough_id);
create index playthrough_session_templates_template_idx
  on public.playthrough_session_templates (template_id);

create trigger playthrough_session_templates_audit
  after insert or update or delete on public.playthrough_session_templates
  for each row execute function public.audit_row('playthrough_id');

alter table public.playthrough_session_templates enable row level security;
create policy playthrough_session_templates_gm on public.playthrough_session_templates
  for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
revoke all on public.playthrough_session_templates from anon, authenticated;
grant select, insert, update, delete on public.playthrough_session_templates to authenticated;

comment on table public.playthrough_session_templates is
  'Plantilla del resumen de sesión de cada partida. Lee y escribe solo el GM.';

-- ---------------------------------------------------------------------------
-- Iniciar sesión: igual que en 20261102120000, salvo de dónde sale la página de resumen
-- ---------------------------------------------------------------------------
create or replace function public.start_game_session(
  p_world_id uuid,
  p_playthrough_id uuid,
  p_title text default null,
  p_folder_position text default 'a0',
  p_page_position text default 'a0'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_playthrough public.playthroughs;
  v_folder uuid;
  v_number int;
  v_title text := nullif(trim(p_title), '');
  v_page uuid;
  v_session uuid;
  v_template uuid;
  v_page_title text;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM inicia sesiones' using errcode = '42501';
  end if;
  -- Bloquea la partida: dos "Iniciar" a la vez no pueden sacar el mismo número
  select * into v_playthrough from public.playthroughs
  where id = p_playthrough_id and world_id = p_world_id
  for update;
  if not found then
    raise exception 'Esa partida no es de este mundo' using errcode = '22023';
  end if;
  -- Una sesión automática en curso se cierra: empieza la de verdad (AUDIT-05)
  perform public.close_idle_sessions(p_playthrough_id);
  update public.game_sessions set ended_at = clock_timestamp()
  where playthrough_id = p_playthrough_id and ended_at is null and auto_created;
  if exists (select 1 from public.game_sessions
             where playthrough_id = p_playthrough_id and ended_at is null) then
    raise exception 'session_active' using errcode = 'P0001',
      hint = 'Termina la sesión en curso antes de empezar otra.';
  end if;

  select coalesce(max(number), 0) + 1 into v_number
  from public.game_sessions where playthrough_id = p_playthrough_id;

  -- La carpeta de sesiones (si se borró o está en la papelera, se crea otra)
  select id into v_folder from public.pages
  where id = v_playthrough.sessions_folder_id and deleted_at is null;
  if v_folder is null then
    insert into public.pages (world_id, playthrough_id, kind, title, icon, position)
    values (p_world_id, p_playthrough_id, 'folder',
            left('Sesiones · ' || v_playthrough.name, 200), '🎲', coalesce(p_folder_position, 'a0'))
    returning id into v_folder;
    update public.playthroughs set sessions_folder_id = v_folder where id = p_playthrough_id;
  end if;

  v_page_title := left('Sesión ' || v_number || coalesce(': ' || v_title, ''), 200);
  -- La plantilla de la partida. Si es de una expansión que esta partida no tiene activa no se usa: la página nacería
  -- dentro de esa expansión y, al revelarla, sus jugadores no la verían
  select t.id into v_template
  from public.playthrough_session_templates st
  join public.templates t on t.id = st.template_id and t.world_id = st.world_id
  where st.world_id = p_world_id and st.playthrough_id = p_playthrough_id
    and (t.expansion_id is null or exists (
      select 1 from public.playthrough_expansions pe
      where pe.playthrough_id = p_playthrough_id and pe.expansion_id = t.expansion_id and pe.active));
  if v_template is null then
    insert into public.pages (world_id, playthrough_id, parent_id, title, icon, position)
    values (p_world_id, p_playthrough_id, v_folder, v_page_title, '📜', coalesce(p_page_position, 'a0'))
    returning id into v_page;
  else
    v_page := public.instantiate_template(v_template, v_page_title, v_folder, null, p_page_position);
    update public.pages set playthrough_id = p_playthrough_id, icon = coalesce(icon, '📜')
    where id = v_page;
  end if;

  insert into public.game_sessions (world_id, playthrough_id, number, title, summary_page_id)
  values (p_world_id, p_playthrough_id, v_number, v_title, v_page)
  returning id into v_session;

  -- Avisa a los paneles de dados abiertos (vuelven a pedir el registro)
  insert into public.roll_events (world_id, playthrough_id) values (p_world_id, p_playthrough_id);
  return v_session;
end;
$$;

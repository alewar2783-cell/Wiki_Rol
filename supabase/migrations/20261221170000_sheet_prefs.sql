-- Preferencias de la ficha de cada jugador: sus recordatorios («1 punto de inspiración») y las
-- pestañas propias que arma con bloques.
-- Son personales: solo los ve y los cambia el dueño de la ficha y el GM del mundo. Un compañero de
-- partida no recibe ni la fila (ni un error distinto: la lectura le devuelve una lista vacía).
-- Se leen y escriben solo con las dos funciones de abajo; la tabla no tiene permisos directos.

create table public.sheet_prefs (
  sheet_id uuid primary key references public.character_sheets (id) on delete cascade,
  reminders jsonb not null default '[]'::jsonb
    check (jsonb_typeof(reminders) = 'array' and jsonb_array_length(reminders) <= 30),
  tabs jsonb not null default '[]'::jsonb
    check (jsonb_typeof(tabs) = 'array' and jsonb_array_length(tabs) <= 12
           and pg_column_size(tabs) <= 200000),
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.sheet_prefs enable row level security;
revoke all on public.sheet_prefs from anon, authenticated;

create trigger sheet_prefs_audit after insert or update or delete on public.sheet_prefs
  for each row execute function public.audit_row();

-- Los recordatorios de la ficha: una lista de textos; vacía si quien pregunta no es el dueño ni el GM.
-- DEFINER: la tabla no tiene permisos directos; el permiso se valida adentro con sheet_viewer.
create function public.get_sheet_reminders(p_sheet_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') not in ('gm', 'owner') then
    return '[]'::jsonb;
  end if;
  return coalesce((select p.reminders from public.sheet_prefs p where p.sheet_id = p_sheet_id),
                  '[]'::jsonb);
end;
$$;

-- Reemplaza la lista. Cada recordatorio es un texto de 1 a 200 letras; hasta 30.
-- DEFINER: ver arriba.
create function public.set_sheet_reminders(p_sheet_id uuid, p_reminders jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') not in ('gm', 'owner') then
    raise exception 'no puedes cambiar esta ficha' using errcode = '42501';
  end if;
  if p_reminders is null or jsonb_typeof(p_reminders) <> 'array'
     or jsonb_array_length(p_reminders) > 30 then
    raise exception 'recordatorios no válidos' using errcode = '22023';
  end if;
  for v_item in select * from jsonb_array_elements(p_reminders) loop
    if jsonb_typeof(v_item) <> 'string'
       or char_length(btrim(v_item #>> '{}')) not between 1 and 200 then
      raise exception 'recordatorios no válidos' using errcode = '22023';
    end if;
  end loop;
  insert into public.sheet_prefs (sheet_id, reminders) values (p_sheet_id, p_reminders)
  on conflict (sheet_id) do update
    set reminders = excluded.reminders, updated_by = auth.uid(), updated_at = now();
end;
$$;

-- Las pestañas propias: una lista de {id, name, blocks}; la forma de cada bloque la valida la app,
-- la base cuida el tamaño y que solo escriba el dueño o el GM. Vacía para cualquier otro.
-- DEFINER: ver arriba.
create function public.get_sheet_tabs(p_sheet_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') not in ('gm', 'owner') then
    return '[]'::jsonb;
  end if;
  return coalesce((select p.tabs from public.sheet_prefs p where p.sheet_id = p_sheet_id),
                  '[]'::jsonb);
end;
$$;

create function public.set_sheet_tabs(p_sheet_id uuid, p_tabs jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') not in ('gm', 'owner') then
    raise exception 'no puedes cambiar esta ficha' using errcode = '42501';
  end if;
  if p_tabs is null or jsonb_typeof(p_tabs) <> 'array' or jsonb_array_length(p_tabs) > 12
     or pg_column_size(p_tabs) > 200000 then
    raise exception 'pestañas no válidas' using errcode = '22023';
  end if;
  insert into public.sheet_prefs (sheet_id, tabs) values (p_sheet_id, p_tabs)
  on conflict (sheet_id) do update
    set tabs = excluded.tabs, updated_by = auth.uid(), updated_at = now();
end;
$$;

revoke all on function public.get_sheet_reminders(uuid), public.set_sheet_reminders(uuid, jsonb),
  public.get_sheet_tabs(uuid), public.set_sheet_tabs(uuid, jsonb) from public, anon;
grant execute on function public.get_sheet_reminders(uuid), public.set_sheet_reminders(uuid, jsonb),
  public.get_sheet_tabs(uuid), public.set_sheet_tabs(uuid, jsonb) to authenticated;

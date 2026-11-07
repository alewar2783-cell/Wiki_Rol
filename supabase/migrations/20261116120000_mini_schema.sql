-- Mini-fichas (FM parte 5), paso 1: la ficha deja de ser «solo de un personaje».
-- Una fila de character_sheets es ahora de tipo `character` (como hasta hoy), `mini` (una ficha compacta que existe
-- sola y se asigna a un personaje) o `model` (un modelo del catálogo del mundo, sin partida). Los personajes no cambian:
-- un trigger completa su partida y su dueño, así que ningún código que ya inserta fichas necesita tocarse.

alter table public.character_sheets
  add column kind text not null default 'character' check (kind in ('character', 'mini', 'model')),
  add column playthrough_id uuid,
  add column owner_participation_id uuid,
  add column name text check (name is null or char_length(name) between 1 and 80),
  add column portrait_asset_id uuid,
  add column duration_kind text check (duration_kind in ('rounds', 'rest')),
  add column rounds_left integer check (rounds_left between 0 and 9999),
  add column starred boolean not null default false,
  add column position text not null default 'a0',
  add column dismissed_at timestamptz,
  add column is_public boolean not null default false,
  add column source_model_id uuid;

-- Las fichas que ya existen son de personaje: su partida y su dueño salen de su participación
update public.character_sheets s
set playthrough_id = pa.playthrough_id, owner_participation_id = s.participation_id
from public.participations pa
where pa.id = s.participation_id;

alter table public.character_sheets alter column participation_id drop not null;

alter table public.character_sheets
  add constraint character_sheets_playthrough_fkey
    foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  -- Si se borra la participación del dueño, la mini-ficha queda suelta (no se borra)
  add constraint character_sheets_owner_fkey
    foreign key (owner_participation_id, world_id) references public.participations (id, world_id)
    on delete set null (owner_participation_id),
  add constraint character_sheets_portrait_fkey
    foreign key (portrait_asset_id) references public.assets (id) on delete set null,
  add constraint character_sheets_kind_shape check (
    (kind = 'character' and participation_id is not null and playthrough_id is not null
       and name is null and duration_kind is null and rounds_left is null and dismissed_at is null
       and not is_public)
    or (kind = 'mini' and participation_id is null and playthrough_id is not null and name is not null
       and not is_public and (duration_kind = 'rounds' or rounds_left is null))
    or (kind = 'model' and participation_id is null and playthrough_id is null
       and owner_participation_id is null and name is not null and duration_kind is null
       and rounds_left is null and dismissed_at is null)
  );

create index character_sheets_playthrough_mini_idx on public.character_sheets (playthrough_id)
  where kind = 'mini';
create index character_sheets_owner_mini_idx on public.character_sheets (owner_participation_id)
  where kind = 'mini';
create index character_sheets_world_model_idx on public.character_sheets (world_id) where kind = 'model';

-- Un personaje siempre toma su partida y su dueño de su participación
create function public.character_sheets_fill_character()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'character' and new.participation_id is not null then
    new.owner_participation_id := new.participation_id;
    select pa.playthrough_id into new.playthrough_id
    from public.participations pa
    where pa.id = new.participation_id and pa.world_id = new.world_id;
  end if;
  return new;
end;
$$;

create trigger character_sheets_fill_character before insert or update of participation_id, kind
  on public.character_sheets
  for each row execute function public.character_sheets_fill_character();

revoke all on function public.character_sheets_fill_character() from public, anon, authenticated;

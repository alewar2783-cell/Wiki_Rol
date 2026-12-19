-- Mudanza desde Notion (PR 2 de la spec 2026-12-19-importar-notion-design.md).
--
-- Un jugador trae las páginas de su exportación de Notion a una carpeta «Mudanza desde Notion» dentro de SU diario,
-- privada (él y el GM). No puede crear páginas del mundo: solo lo hace esta función, que valida todo.
-- Cada pedazo ("tanda") es una operación de todo o nada y se deshace sola, de la más nueva a la más vieja.
--
--   import_notion_batch(participación, mudanza, tanda, orden, contenido)  -> jsonb
--   undo_notion_import(tanda)                                              -> jsonb
--   notion_imports_list(participación)                                     -> jsonb
-- Imágenes: el jugador sube WebP a «<mundo>/mudanza/<su id>/…» (política acotada) y las referencia desde la tanda.

-- ---------------------------------------------------------------------------
-- Registro
-- ---------------------------------------------------------------------------
create table public.notion_moves (
  -- Lo elige el cliente; es también el id de la carpeta «Mudanza desde Notion» de esta mudanza
  id uuid primary key,
  world_id uuid not null references public.worlds (id) on delete cascade,
  participation_id uuid not null references public.participations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Todas las páginas que la mudanza va a crear (las menciones solo pueden apuntar a ellas)
  planned uuid[] not null,
  title text not null,
  created_at timestamptz not null default now()
);

create table public.notion_imports (
  -- Lo elige el cliente: repetir una tanda (doble toque) no vuelve a importar
  id uuid primary key,
  move_id uuid not null references public.notion_moves (id) on delete cascade,
  seq integer not null check (seq >= 0),
  user_id uuid not null references public.profiles (id) on delete cascade,
  pages uuid[] not null,
  assets uuid[] not null default '{}',
  -- Los bloques que escribió esta tanda (una tanda puede traer páginas, bloques o las dos cosas)
  block_ids uuid[] not null default '{}',
  blocks integer not null,
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  unique (move_id, seq)
);
create index notion_imports_move_idx on public.notion_imports (move_id, seq desc);

alter table public.notion_moves enable row level security;
alter table public.notion_imports enable row level security;
revoke all on public.notion_moves, public.notion_imports from anon, authenticated;

-- Topes de la mudanza (los mismos que la pantalla)
create function public.notion_limits()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('pages_per_batch', 30, 'blocks_per_batch', 400, 'pages_per_move', 2000,
                            'assets_per_user', 300, 'block_bytes', 60000);
$$;

-- ---------------------------------------------------------------------------
-- Imágenes: el jugador sube a su propia carpeta de mudanza (hoy subir es solo del GM)
-- ---------------------------------------------------------------------------
create policy assets_insert_notion on public.assets for insert to authenticated
  with check (
    world_id = any ((select public.my_world_ids())::uuid[])
    and kind = 'image' and mime = 'image/webp'
    and uploaded_by = (select auth.uid())
    and storage_path like world_id::text || '/mudanza/' || (select auth.uid())::text || '/%'
    and (thumb_path is null
         or thumb_path like world_id::text || '/mudanza/' || (select auth.uid())::text || '/%')
  );
-- Ve sus propias fotos aunque todavía ninguna página las muestre
create policy assets_select_notion on public.assets for select to authenticated
  using (
    uploaded_by = (select auth.uid()) and deleted_at is null
    and storage_path like world_id::text || '/mudanza/' || (select auth.uid())::text || '/%'
  );

create function public.is_my_notion_folder(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (storage.foldername(p_name))[2] = 'mudanza'
     and (storage.foldername(p_name))[3] = (select auth.uid())::text
     and (storage.foldername(p_name))[1] = any (select unnest(public.my_world_ids())::text);
$$;
revoke execute on function public.is_my_notion_folder(text) from public, anon;
grant execute on function public.is_my_notion_folder(text) to authenticated;

create policy world_assets_insert_notion on storage.objects for insert to authenticated
  with check (bucket_id = 'world-assets' and public.is_my_notion_folder(name));
create policy world_assets_select_notion on storage.objects for select to authenticated
  using (bucket_id = 'world-assets' and public.is_my_notion_folder(name));

-- Tope de fotos de mudanza por persona y mundo (el plan gratis tiene 1 GB en total)
create function public.assets_notion_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.storage_path like new.world_id::text || '/mudanza/%'
     and (select count(*) from public.assets a
          where a.world_id = new.world_id and a.uploaded_by = new.uploaded_by
            and a.storage_path like new.world_id::text || '/mudanza/%'
            and a.deleted_at is null) >= (public.notion_limits() ->> 'assets_per_user')::int then
    raise exception 'notion_assets_cap' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger assets_notion_cap before insert on public.assets
  for each row execute function public.assets_notion_cap();

-- ---------------------------------------------------------------------------
-- Importar una tanda
-- ---------------------------------------------------------------------------
-- Se importa en dos pasadas, para que las menciones apunten a páginas que ya existen: primero las páginas (sin
-- bloques) y después sus bloques. Una página que ya está en la mudanza solo recibe bloques en las tandas siguientes.
-- p_batch = { "title": "…" (solo la tanda 0), "planned": ["uuid", …] (solo la tanda 0),
--             "pages": [ { "id", "parent_id" (null = cuelga de la carpeta), "title", "kind", "position",
--                          "blocks": [ { "id", "parent_id", "type", "content", "position" } ] } ] }
create function public.import_notion_batch(
  p_participation_id uuid,
  p_move_id uuid,
  p_import_id uuid,
  p_seq integer,
  p_batch jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_part public.journal_owner;
  v_uid uuid := (select auth.uid());
  v_limits jsonb := public.notion_limits();
  v_old public.notion_imports;
  v_move public.notion_moves;
  v_folder uuid;
  v_journal uuid;
  v_page jsonb;
  v_block jsonb;
  v_pages uuid[] := '{}';
  v_assets uuid[] := '{}';
  v_block_count integer := 0;
  v_page_id uuid;
  v_parent uuid;
  v_kind text;
  v_title text;
  v_asset uuid;
  v_mentioned uuid[];
  v_ref uuid;
  v_block_ids uuid[] := '{}';
  v_page_kind text;
  v_type text;
  v_prev_seq integer;
begin
  v_part := public.journal_participation(p_participation_id, true);
  if v_uid is null or v_part.player_user_id is distinct from v_uid then
    raise exception 'Solo el jugador de ese personaje puede importar' using errcode = '42501';
  end if;

  -- Repetir una tanda ya hecha no importa de nuevo
  select * into v_old from public.notion_imports where id = p_import_id;
  if v_old.id is not null then
    if v_old.user_id <> v_uid or v_old.move_id <> p_move_id then
      raise exception 'Solo el jugador de ese personaje puede importar' using errcode = '42501';
    end if;
    return jsonb_build_object('repetida', true, 'paginas', cardinality(v_old.pages), 'bloques', v_old.blocks);
  end if;

  if jsonb_typeof(p_batch) is distinct from 'object' or jsonb_typeof(p_batch -> 'pages') is distinct from 'array'
     or jsonb_array_length(p_batch -> 'pages') not between 1 and (v_limits ->> 'pages_per_batch')::int then
    raise exception 'notion_batch_invalid' using errcode = '22023';
  end if;

  -- Carpeta de la mudanza: la crea la tanda 0; las siguientes tienen que seguir la última sin deshacer
  select * into v_move from public.notion_moves where id = p_move_id;
  if p_seq = 0 then
    -- Una mudanza nueva siempre trae un id nuevo (si ya existe, no es la tanda 0 de nadie)
    if v_move.id is not null then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
    if v_move.id is null then
      if jsonb_typeof(p_batch -> 'planned') is distinct from 'array'
         or jsonb_array_length(p_batch -> 'planned') not between 1 and (v_limits ->> 'pages_per_move')::int
         or char_length(btrim(coalesce(p_batch ->> 'title', ''))) not between 1 and 200 then
        raise exception 'notion_batch_invalid' using errcode = '22023';
      end if;
      insert into public.notion_moves (id, world_id, participation_id, user_id, planned, title)
      select p_move_id, v_part.world_id, v_part.id, v_uid,
             (select array_agg(distinct x::uuid) from jsonb_array_elements_text(p_batch -> 'planned') x),
             btrim(p_batch ->> 'title')
      returning * into v_move;
    end if;
  elsif v_move.id is null or v_move.user_id <> v_uid or v_move.participation_id <> v_part.id then
    raise exception 'notion_batch_invalid' using errcode = '22023';
  end if;

  -- La carpeta de la mudanza, dentro del diario (que se abre si todavía no existe)
  v_journal := public.open_journal(p_participation_id);
  select id into v_folder from public.pages where id = p_move_id;
  if v_folder is null then
    insert into public.pages (id, world_id, playthrough_id, parent_id, kind, title, position, visibility,
                              owner_user_id, journal_participation_id)
    values (p_move_id, v_part.world_id, v_part.playthrough_id, v_journal, 'folder', v_move.title,
            'a0', 'private', v_uid, v_part.id);
    v_pages := v_pages || p_move_id;
  end if;

  -- Un orden sin huecos: la tanda N solo entra si la N-1 existe y sigue en pie
  if p_seq > 0 then
    select max(seq) into v_prev_seq from public.notion_imports where move_id = p_move_id and undone_at is null;
    if v_prev_seq is distinct from p_seq - 1 then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
  end if;

  -- 1) Todas las páginas de la tanda (padres antes que hijos, así vienen)
  for v_page in select * from jsonb_array_elements(p_batch -> 'pages') loop
    v_page_id := (v_page ->> 'id')::uuid;
    -- Una página que ya trajo una tanda anterior solo recibe bloques
    if exists (select 1 from public.notion_imports i
               where i.move_id = p_move_id and i.undone_at is null and v_page_id = any (i.pages)) then
      continue;
    end if;
    v_kind := coalesce(v_page ->> 'kind', 'page');
    v_title := btrim(coalesce(v_page ->> 'title', ''));
    if v_kind not in ('page', 'folder') or char_length(v_title) not between 1 and 200
       or not (v_page_id = any (v_move.planned))
       or char_length(coalesce(v_page ->> 'position', '')) not between 1 and 64 then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
    v_parent := coalesce((v_page ->> 'parent_id')::uuid, p_move_id);
    -- El padre tiene que ser la carpeta o una página de esta mudanza (de esta tanda o de una anterior)
    if v_parent <> p_move_id and not (
         v_parent = any (v_pages)
         or exists (select 1 from public.notion_imports i
                    where i.move_id = p_move_id and i.undone_at is null and v_parent = any (i.pages))) then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
    insert into public.pages (id, world_id, playthrough_id, parent_id, kind, title, position, visibility,
                              owner_user_id, journal_participation_id)
    values (v_page_id, v_part.world_id, v_part.playthrough_id, v_parent, v_kind::public.page_kind, v_title,
            v_page ->> 'position', 'private', v_uid, v_part.id);
    v_pages := v_pages || v_page_id;
  end loop;

  -- 2) Sus bloques
  for v_page in select * from jsonb_array_elements(p_batch -> 'pages') loop
    v_page_id := (v_page ->> 'id')::uuid;
    if jsonb_typeof(coalesce(v_page -> 'blocks', '[]'::jsonb)) is distinct from 'array' then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
    -- Los bloques van en páginas (no carpetas) de esta mudanza
    select p.kind::text into v_page_kind from public.pages p
    where p.id = v_page_id and p.deleted_at is null and (p.id = any (v_pages) or exists (
      select 1 from public.notion_imports i where i.move_id = p_move_id and i.undone_at is null and p.id = any (i.pages)));
    if v_page_kind is distinct from 'page' and jsonb_array_length(coalesce(v_page -> 'blocks', '[]'::jsonb)) > 0 then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
    for v_block in select * from jsonb_array_elements(coalesce(v_page -> 'blocks', '[]'::jsonb)) loop
      v_block_count := v_block_count + 1;
      v_type := v_block ->> 'type';
      if v_block_count > (v_limits ->> 'blocks_per_batch')::int
         or v_type not in ('paragraph', 'heading_1', 'heading_2', 'heading_3', 'quote', 'bulleted_item',
                           'numbered_item', 'todo_item', 'callout', 'toggle', 'code', 'divider', 'image')
         or jsonb_typeof(v_block -> 'content') is distinct from 'object'
         or char_length((v_block -> 'content')::text) > (v_limits ->> 'block_bytes')::int
         or char_length(coalesce(v_block ->> 'position', '')) not between 1 and 64 then
        raise exception 'notion_batch_invalid' using errcode = '22023';
      end if;
      -- Una foto: tiene que ser una que este jugador subió a su carpeta de mudanza
      if v_type = 'image' and v_block -> 'content' ? 'asset_id' then
        v_asset := (v_block -> 'content' ->> 'asset_id')::uuid;
        if not exists (select 1 from public.assets a
                       where a.id = v_asset and a.world_id = v_part.world_id and a.uploaded_by = v_uid
                         and a.deleted_at is null and a.kind = 'image'
                         and a.storage_path like v_part.world_id::text || '/mudanza/' || v_uid::text || '/%') then
          raise exception 'notion_batch_invalid' using errcode = '22023';
        end if;
        v_assets := v_assets || v_asset;
      end if;
      -- Las menciones solo apuntan a páginas de esta mudanza
      v_mentioned := public.mentioned_page_ids(v_block -> 'content');
      foreach v_ref in array coalesce(v_mentioned, '{}') loop
        if not (v_ref = any (v_move.planned)) then
          raise exception 'notion_batch_invalid' using errcode = '22023';
        end if;
      end loop;
      insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position)
      values ((v_block ->> 'id')::uuid, v_part.world_id, v_page_id, (v_block ->> 'parent_id')::uuid, v_type,
              v_block -> 'content', v_block ->> 'position');
      v_block_ids := v_block_ids || (v_block ->> 'id')::uuid;
    end loop;
  end loop;

  insert into public.notion_imports (id, move_id, seq, user_id, pages, assets, block_ids, blocks)
  values (p_import_id, p_move_id, p_seq, v_uid, v_pages, v_assets, v_block_ids, v_block_count);

  return jsonb_build_object('repetida', false, 'paginas', cardinality(v_pages), 'bloques', v_block_count);
end;
$$;

-- ---------------------------------------------------------------------------
-- Deshacer una tanda (la más nueva primero)
-- ---------------------------------------------------------------------------
create function public.undo_notion_import(p_import_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_imp public.notion_imports;
  v_move public.notion_moves;
begin
  select * into v_imp from public.notion_imports where id = p_import_id;
  select * into v_move from public.notion_moves where id = v_imp.move_id;
  if v_imp.id is null or v_uid is null or v_imp.user_id <> v_uid then
    raise exception 'Solo el jugador que importó puede deshacer' using errcode = '42501';
  end if;
  if v_imp.undone_at is not null then
    return jsonb_build_object('repetida', true);
  end if;
  -- Orden: una tanda más nueva sin deshacer, o algo editado o agregado después, frena el deshacer
  if exists (select 1 from public.notion_imports i
             where i.move_id = v_imp.move_id and i.seq > v_imp.seq and i.undone_at is null)
     or exists (select 1 from public.pages p
                where p.id = any (v_imp.pages) and p.deleted_at is null and p.updated_at > p.created_at)
     or exists (select 1 from public.blocks b
                where b.id = any (v_imp.block_ids) and b.deleted_at is null and b.updated_at > b.created_at)
     or exists (select 1 from public.pages c
                where c.parent_id = any (v_imp.pages) and c.deleted_at is null and not (c.id = any (v_imp.pages))
                  and not exists (select 1 from public.notion_imports i
                                  where i.move_id = v_imp.move_id and i.seq > v_imp.seq and c.id = any (i.pages)))
  then
    raise exception 'notion_import_undo_rejected';
  end if;
  update public.blocks set deleted_at = now() where id = any (v_imp.block_ids) and deleted_at is null;
  update public.pages set deleted_at = now() where id = any (v_imp.pages) and deleted_at is null;
  -- Una foto que otra página sigue mostrando se queda
  update public.assets a set deleted_at = now()
  where a.id = any (v_imp.assets) and a.deleted_at is null
    and not exists (select 1 from public.blocks b join public.pages p on p.id = b.page_id
                    where b.type = 'image' and b.content ->> 'asset_id' = a.id::text
                      and b.deleted_at is null and p.deleted_at is null);
  update public.notion_imports set undone_at = now() where id = p_import_id;
  return jsonb_build_object('repetida', false, 'paginas', cardinality(v_imp.pages));
end;
$$;

-- ---------------------------------------------------------------------------
-- Historial de la participación (para la pantalla)
-- ---------------------------------------------------------------------------
create function public.notion_imports_list(p_participation_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_part public.journal_owner;
  v_uid uuid := (select auth.uid());
begin
  v_part := public.journal_participation(p_participation_id, true);
  if v_uid is null or v_part.player_user_id is distinct from v_uid then
    raise exception 'Solo el jugador de ese personaje puede ver sus importaciones' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', i.id, 'mudanza', i.move_id, 'titulo', m.title, 'orden', i.seq,
             'paginas', cardinality(i.pages), 'bloques', i.blocks, 'creada', i.created_at,
             'deshecha', i.undone_at is not null) order by m.created_at desc, i.seq desc)
    from public.notion_imports i
    join public.notion_moves m on m.id = i.move_id
    where m.participation_id = p_participation_id and m.user_id = v_uid), '[]'::jsonb);
end;
$$;

revoke execute on function public.import_notion_batch(uuid, uuid, uuid, integer, jsonb),
  public.undo_notion_import(uuid), public.notion_imports_list(uuid), public.notion_limits()
  from public, anon;
grant execute on function public.import_notion_batch(uuid, uuid, uuid, integer, jsonb),
  public.undo_notion_import(uuid), public.notion_imports_list(uuid), public.notion_limits()
  to authenticated;

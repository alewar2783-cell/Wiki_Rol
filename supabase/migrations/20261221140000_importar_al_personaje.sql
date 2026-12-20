-- Traer una carpeta de Obsidian al PERSONAJE (sin pasar por el diario) y con tablas reales.
--
--   · notion_moves.destination: 'diario' (Notion, como hasta ahora) o 'personaje' (Obsidian: la carpeta de la
--     mudanza cuelga de la ficha del personaje; la ven el GM y quien juegue ese personaje, no es del diario).
--   · import_notion_batch acepta también bloques «table» (tablas de texto plano).
alter table public.notion_moves
  add column destination text not null default 'diario' check (destination in ('diario', 'personaje'));

create or replace function public.import_notion_batch(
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
  v_sheet_page uuid;
  v_vis public.visibility_level;
  v_vis_to uuid[];
  v_owner uuid;
  v_jp uuid;
begin
  -- Su jugador; o el GM, mientras el personaje no tenga jugador
  v_part := public.journal_participation(p_participation_id, false);
  if v_uid is null or (v_part.player_user_id is not null and v_part.player_user_id <> v_uid) then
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
      insert into public.notion_moves (id, world_id, participation_id, user_id, planned, title, destination)
      select p_move_id, v_part.world_id, v_part.id, v_uid,
             (select array_agg(distinct x::uuid) from jsonb_array_elements_text(p_batch -> 'planned') x),
             btrim(p_batch ->> 'title'), coalesce(nullif(p_batch ->> 'destino', ''), 'diario')
      returning * into v_move;
    end if;
  elsif v_move.id is null or v_move.user_id <> v_uid or v_move.participation_id <> v_part.id then
    raise exception 'notion_batch_invalid' using errcode = '22023';
  end if;

  -- La carpeta de la mudanza, dentro del diario (que se abre si todavía no existe)
  if v_move.destination = 'personaje' then
    -- Páginas del personaje: cuelgan de su ficha, no del diario. Las ven el GM y el jugador de ese personaje.
    select s.page_id into v_sheet_page from public.character_sheets s where s.participation_id = v_part.id;
    if v_sheet_page is null then
      raise exception 'notion_batch_invalid' using errcode = '22023';
    end if;
    v_journal := v_sheet_page;
    v_vis := 'custom';
    v_vis_to := array[v_part.id];
    v_owner := v_part.player_user_id;
    v_jp := null;
  else
    v_journal := public.open_journal(p_participation_id);
    v_vis := 'private';
    v_vis_to := '{}';
    v_owner := v_uid;
    v_jp := v_part.id;
  end if;
  select id into v_folder from public.pages where id = p_move_id;
  if v_folder is null then
    insert into public.pages (id, world_id, playthrough_id, parent_id, kind, title, position, visibility,
                              visible_to, owner_user_id, journal_participation_id)
    values (p_move_id, v_part.world_id, v_part.playthrough_id, v_journal, 'folder', v_move.title,
            'a0', v_vis, v_vis_to, v_owner, v_jp);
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
                              visible_to, owner_user_id, journal_participation_id)
    values (v_page_id, v_part.world_id, v_part.playthrough_id, v_parent, v_kind::public.page_kind, v_title,
            v_page ->> 'position', v_vis, v_vis_to, v_owner, v_jp);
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
                           'numbered_item', 'todo_item', 'callout', 'toggle', 'code', 'divider', 'image', 'table')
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

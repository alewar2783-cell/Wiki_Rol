-- Alias en los enlaces: [[Mímicos|Mímico]] enlaza a la página «Mímicos» y se lee «Mímico», como en
-- Obsidian. Vale para los enlaces a páginas y a bloques.
--
-- El alias NO se guarda en el contenido del bloque: un jugador puede leer ese contenido tal cual
-- (la columna es legible si ve el bloque), y ahí el alias de un enlace a algo oculto («el traidor») lo
-- delataría. Va en una tabla sin permisos y get_page_blocks lo entrega solo si quien lee ve el destino;
-- si no, sigue siendo «???» sin más datos (S-02).

create table public.mention_aliases (
  -- (diferida: la escribe un disparador BEFORE, cuando el bloque nuevo todavía no está)
  block_id uuid not null references public.blocks (id) on delete cascade deferrable initially deferred,
  -- El destino como lo escribe mention_key: "página" o "página#bloque"
  target text not null,
  -- La n-ésima mención a ese destino dentro del bloque
  occurrence integer not null check (occurrence > 0),
  alias text not null check (char_length(alias) between 1 and 120),
  primary key (block_id, target, occurrence)
);

comment on table public.mention_aliases is
  'El texto con que se lee un enlace a otra página. Sin políticas: solo sale por get_page_blocks.';

alter table public.mention_aliases enable row level security;
revoke all on public.mention_aliases from anon, authenticated;

-- Los datos de las menciones en el mismo orden en que las cuenta mention_ids_in_order
create function public.mention_attrs_in_order(p_node jsonb)
returns jsonb[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_attrs jsonb[] := '{}';
  v_child jsonb;
begin
  case jsonb_typeof(p_node)
    when 'array' then
      for v_child in select e from jsonb_array_elements(p_node) with ordinality as t(e, i) order by i loop
        v_attrs := v_attrs || public.mention_attrs_in_order(v_child);
      end loop;
    when 'object' then
      if p_node ->> 'type' = 'mention' then
        return array[coalesce(p_node -> 'attrs', '{}'::jsonb)];
      end if;
      for v_child in select v from jsonb_each(p_node) as t(k, v) order by k collate "C" loop
        v_attrs := v_attrs || public.mention_attrs_in_order(v_child);
      end loop;
    else
      null;
  end case;
  return v_attrs;
end;
$$;

-- Guarda los alias que trae un contenido. Una mención sin la clave «alias» (un «???» que vuelve a su
-- destino, o un punto de guardado) conserva el que tenía; con «alias» vacío, lo pierde.
-- DEFINER: la tabla no tiene permisos directos; solo la llama el disparador de los bloques.
create function public.save_mention_aliases(p_block_id uuid, p_content jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
begin
  with found as (
    select a.attrs, a.i, public.mention_key(a.attrs) as target
    from unnest(public.mention_attrs_in_order(p_content)) with ordinality as a(attrs, i)
    where public.is_uuid(a.attrs ->> 'page_id')
  ), counted as (
    select f.target, f.attrs, row_number() over (partition by f.target order by f.i)::integer as occurrence
    from found f
  )
  select jsonb_agg(jsonb_build_object('target', c.target, 'occurrence', c.occurrence, 'alias',
           case when c.attrs ? 'alias'
                then nullif(btrim(left(btrim(regexp_replace(coalesce(c.attrs ->> 'alias', ''), '\s+', ' ', 'g')), 120)), '')
                else m.alias end))
  into v_rows
  from counted c
  left join public.mention_aliases m
    on m.block_id = p_block_id and m.target = c.target and m.occurrence = c.occurrence;

  delete from public.mention_aliases where block_id = p_block_id;
  insert into public.mention_aliases (block_id, target, occurrence, alias)
  select p_block_id, r.target, r.occurrence, r.alias
  from jsonb_to_recordset(coalesce(v_rows, '[]'::jsonb)) as r(target text, occurrence integer, alias text)
  where r.alias is not null;
end;
$$;

revoke execute on function public.mention_attrs_in_order(jsonb), public.save_mention_aliases(uuid, jsonb)
  from public, anon, authenticated;

-- Igual que antes (20261107120000), y además guarda los alias
create or replace function public.blocks_canonical_mentions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_restored jsonb;
begin
  if new.content @? '$.** ? (@.type == "mention")' then
    if (select auth.uid()) is not null and not (new.world_id = any (public.my_gm_world_ids())) then
      for v_key in
        select k from unnest(public.mention_ids_in_order(new.content)) as k
        where k is not null and public.is_uuid(split_part(k, '#', 1))
        except
        select k from unnest(case when tg_op = 'UPDATE' then public.mention_ids_in_order(old.content)
                                  else '{}'::text[] end) as k
      loop
        if public.visible_page_title(split_part(v_key, '#', 1)::uuid, new.world_id) is null
           or (strpos(v_key, '#') > 0 and not exists (
                 select 1 from public.blocks b
                 where public.is_uuid(split_part(v_key, '#', 2)) and b.id = split_part(v_key, '#', 2)::uuid
                   and b.page_id = split_part(v_key, '#', 1)::uuid and b.deleted_at is null
                   and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id))) then
          raise exception 'Solo puedes mencionar páginas que ves' using errcode = '42501';
        end if;
      end loop;
    end if;
    v_restored := public.restore_hidden_mentions(new.content, new.world_id);
    perform public.save_mention_aliases(new.id, v_restored);
    new.content := public.canonical_mentions(v_restored);
  elsif tg_op = 'UPDATE' then
    delete from public.mention_aliases where block_id = new.id;
  end if;
  return new;
end;
$$;

-- Igual que antes (20261107120000), y además entrega el alias a quien ve el destino
create or replace function public.resolve_block_mentions(
  p_node jsonb,
  p_world_id uuid,
  p_block_id uuid,
  inout p_seen jsonb,
  out p_result jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_child jsonb;
  v_key text;
  v_step record;
  v_id text;
  v_block text;
  v_target text;
  v_count integer;
  v_page record;
  v_label text;
  v_hidden boolean;
begin
  case jsonb_typeof(p_node)
    when 'array' then
      p_result := '[]';
      for v_child in select e from jsonb_array_elements(p_node) with ordinality as t(e, i) order by i loop
        select * into v_step from public.resolve_block_mentions(v_child, p_world_id, p_block_id, p_seen);
        p_seen := v_step.p_seen;
        p_result := p_result || jsonb_build_array(v_step.p_result);
      end loop;
    when 'object' then
      if p_node ->> 'type' = 'mention' then
        v_id := lower(p_node -> 'attrs' ->> 'page_id');
        v_block := case when public.is_uuid(p_node -> 'attrs' ->> 'block_id')
                        then lower(p_node -> 'attrs' ->> 'block_id') end;
        v_target := public.mention_key(p_node -> 'attrs');
        v_count := coalesce((p_seen ->> coalesce(v_target, ''))::integer, 0) + 1;
        p_seen := p_seen || jsonb_build_object(coalesce(v_target, ''), v_count);
        select p.id, p.title, p.icon, p.deleted_at is not null as trashed into v_page
        from public.pages p
        where public.is_uuid(v_id) and p.id = v_id::uuid
          and p.world_id = p_world_id
          and (public.acts_as_gm(p_world_id)
               or (p.deleted_at is null
                   and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)));
        -- NAV-09: si apunta a un bloque, también hay que verlo
        v_label := null;
        v_hidden := v_page.id is null;
        if not v_hidden and v_block is not null then
          select coalesce(nullif(left(public.block_plain_text(b.content, b.world_id), 60), ''), '…')
          into v_label
          from public.blocks b
          where b.id = v_block::uuid and b.page_id = v_page.id
            and (public.acts_as_gm(p_world_id)
                 or (b.deleted_at is null
                     and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)));
          v_hidden := v_label is null;
        end if;
        if v_hidden then
          p_result := jsonb_build_object('type', 'mention', 'attrs', jsonb_strip_nulls(jsonb_build_object(
            'hidden', true,
            'ref', case when public.is_uuid(v_id) then public.mention_ref(p_block_id, v_target, v_count) end)));
        else
          p_result := jsonb_build_object('type', 'mention', 'attrs', jsonb_strip_nulls(jsonb_build_object(
            'page_id', v_page.id, 'title', v_page.title, 'icon', v_page.icon,
            'block_id', v_block, 'block_label', v_label,
            -- el alias solo llega acá, donde quien lee ya ve el destino
            'alias', (select m.alias from public.mention_aliases m
                      where m.block_id = p_block_id and m.target = v_target and m.occurrence = v_count),
            'trashed', case when v_page.trashed then true end)));
        end if;
        return;
      end if;
      p_result := '{}';
      for v_key, v_child in select k, v from jsonb_each(p_node) as t(k, v) order by k collate "C" loop
        select * into v_step from public.resolve_block_mentions(v_child, p_world_id, p_block_id, p_seen);
        p_seen := v_step.p_seen;
        p_result := p_result || jsonb_build_object(v_key, v_step.p_result);
      end loop;
    else
      p_result := p_node;
  end case;
end;
$$;

-- F5.2: bloques de ficha (ED-07, SHEET-02..05, SHEET-07). Contadores, barras, casillas de
-- estado y fórmulas son bloques normales (`counter`, `progress`, `status_list`, `formula`) con su
-- valor en `content` (DATA_MODEL §3.7): su visibilidad, su historial y sus permisos son los de
-- cualquier bloque, así que no hace falta ninguna tabla nueva.
--
-- Las fórmulas se calculan con lo que quien mira ya recibió (bloques e Infobox filtrados). Lo
-- único que falta saber es qué variables existen pero están ocultas para él, para mostrar 🔒 en
-- vez de "No existe la variable" (S-03, F-06). Esta función lo dice, y solo de las variables que
-- usan las fórmulas que él ve: los nombres de las demás variables ocultas no viajan.

-- Las variables que usa una fórmula, con la misma clave que les da la app (variableKey):
-- "@{Verdadera Lealtad} + @Fuerza" → {fuerza, verdadera_lealtad}.
create function public.formula_refs(p_expression text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(distinct key order by key), '{}')
  from (
    select trim(both '_' from regexp_replace(public.normalize_text(coalesce(m[1], m[2])),
                                             '[^a-z0-9]+', '_', 'g')) as key
    from regexp_matches(coalesce(p_expression, ''), '@(?:\{([^}]*)\}|([[:alnum:]_]+))', 'g') as m
  ) refs
  where key <> '';
$$;

-- Las variables que define un bloque de ficha: un contador o una fórmula con clave dan @clave;
-- una barra, @clave y @clave_max; unas casillas de estado, una variable por casilla (1 o 0).
create function public.sheet_block_keys(p_type text, p_content jsonb)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(key) filter (where key is not null and key <> ''), '{}')
  from (
    select p_content ->> 'key' as key where p_type in ('counter', 'progress', 'formula')
    union all
    select (p_content ->> 'key') || '_max' where p_type = 'progress'
    union all
    select item ->> 'key'
    from jsonb_array_elements(case when p_type = 'status_list'
                                        and jsonb_typeof(p_content -> 'items') = 'array'
                                   then p_content -> 'items' else '[]' end) as item
  ) keys;
$$;

-- Qué variables de la página usan las fórmulas que ve el usuario y, sin embargo, están ocultas
-- para él (un bloque oculto, una propiedad o un valor de la Infobox ocultos). El GM lo ve todo.
create function public.get_page_locked_variables(p_page_id uuid, p_as_participation uuid default null)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page record;
  v_refs text[];
  v_locked text[];
begin
  select p.world_id, p.collection_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id,
         p.deleted_at
  into v_page from public.pages p where p.id = p_page_id;
  if v_page.world_id is null then
    return '{}';
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  if public.acts_as_gm(v_page.world_id)
     or v_page.deleted_at is not null
     or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                           v_page.owner_user_id) then
    return '{}';
  end if;

  -- Lo que usan las fórmulas visibles (las de los bloques de fórmula y el máximo de las barras)
  select coalesce(array_agg(distinct ref), '{}') into v_refs
  from public.blocks b,
       unnest(public.formula_refs(case b.type when 'formula' then b.content ->> 'expression'
                                              else b.content ->> 'max_formula' end)) as ref
  where b.page_id = p_page_id
    and b.deleted_at is null
    and b.type in ('formula', 'progress')
    and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id);
  if cardinality(v_refs) = 0 then
    return '{}';
  end if;

  select coalesce(array_agg(distinct key order by key), '{}') into v_locked
  from (
    -- bloques de ficha ocultos (o dentro de algo oculto, o de una expansión no activa)
    select unnest(public.sheet_block_keys(b.type, b.content)) as key
    from public.blocks b
    where b.page_id = p_page_id
      and b.deleted_at is null
      and b.type in ('counter', 'progress', 'status_list', 'formula')
      and not public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
    union all
    -- propiedades numéricas o casillas de la Infobox (o columnas de su colección) ocultas, o
    -- visibles pero con el valor de esta página oculto
    select d.key
    from public.property_definitions d
    left join public.page_property_values v on v.property_id = d.id and v.page_id = p_page_id
    where (d.page_id = p_page_id
           or (v_page.collection_id is not null and d.collection_id = v_page.collection_id))
      and d.type in ('number', 'checkbox')
      and (not public.can_see(d.world_id, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
           or (v.id is not null
               and not public.can_see(v.world_id, v.eff_visibility, v.eff_visible_to,
                                      v.eff_owner_user_id)))
  ) hidden
  where key = any (v_refs);
  return v_locked;
end;
$$;

revoke all on function public.get_page_locked_variables(uuid, uuid) from public, anon;
grant execute on function public.get_page_locked_variables(uuid, uuid) to authenticated;

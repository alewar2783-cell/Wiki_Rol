-- F11b: vista «Línea de tiempo» en las colecciones (DB-09).

alter table public.collection_views drop constraint collection_views_kind_check;
alter table public.collection_views add constraint collection_views_kind_check
  check (kind in ('table', 'gallery', 'timeline'));

-- view_config_for (F4.3) con la columna «Fecha» de la línea de tiempo: al jugador solo le llega si la ve.
create or replace function public.view_config_for(p_config jsonb, p_columns text[])
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'sort', case when p_config -> 'sort' ->> 'by' = 'title'
                   or p_config -> 'sort' ->> 'by' = any (p_columns)
                 then p_config -> 'sort' end,
    'filter', case when p_config -> 'filter' ->> 'columnId' = any (p_columns)
                   then p_config -> 'filter' end,
    'groupBy', case when p_config ->> 'groupBy' = any (p_columns) then p_config -> 'groupBy' end,
    'hidden', (select jsonb_agg(e) from jsonb_array_elements_text(
                 case when jsonb_typeof(p_config -> 'hidden') = 'array'
                      then p_config -> 'hidden' else '[]' end) as e
               where e = any (p_columns)),
    'cardColumns', (select jsonb_agg(e) from jsonb_array_elements_text(
                 case when jsonb_typeof(p_config -> 'cardColumns') = 'array'
                      then p_config -> 'cardColumns' else '[]' end) as e
               where e = any (p_columns)),
    'widths', (select jsonb_object_agg(w.k, w.v) from jsonb_each(
                 case when jsonb_typeof(p_config -> 'widths') = 'object'
                      then p_config -> 'widths' else '{}' end) as w(k, v)
               where w.k = 'title' or w.k = any (p_columns)),
    'cardSize', case when p_config ->> 'cardSize' in ('s', 'm', 'l') then p_config -> 'cardSize' end,
    'dateColumn', case when p_config ->> 'dateColumn' = any (p_columns) then p_config -> 'dateColumn' end
  ));
$$;

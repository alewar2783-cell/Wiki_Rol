-- Direcciones legibles de las páginas: /w/eldoria/p/la-cueva-de-lyra-f5270756
--
-- El título es solo para leer; la página se busca por los 8 últimos caracteres de su id dentro
-- del mundo. La función respeta RLS (security invoker): si no puedes ver la página, no la
-- encuentra, igual que con el id completo.

create index pages_short_id_idx on public.pages (world_id, right(id::text, 8));

create function public.resolve_page_short_id(p_world_slug text, p_short_id text)
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id
  from public.pages p
  join public.worlds w on w.id = p.world_id
  where w.slug = p_world_slug and right(p.id::text, 8) = lower(p_short_id)
  limit 1;
$$;

revoke execute on function public.resolve_page_short_id(text, text) from public, anon;
grant execute on function public.resolve_page_short_id(text, text) to authenticated;

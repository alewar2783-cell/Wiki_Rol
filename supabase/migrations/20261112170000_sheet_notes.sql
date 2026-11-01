-- Notas de la ficha: la dueña escribe bloques en la página vinculada a su ficha, como en su diario.

create function public.is_my_sheet_page(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.character_sheets s
    join public.pages p on p.id = s.page_id
    join public.participations pa on pa.id = s.participation_id
    join public.characters c on c.id = pa.character_id
    where s.page_id = p_page_id and p.kind = 'page' and p.deleted_at is null
      and c.player_user_id = (select auth.uid()));
$$;

revoke all on function public.is_my_sheet_page(uuid) from public, anon;
grant execute on function public.is_my_sheet_page(uuid) to authenticated;

-- Sus bloques son siempre "como la página". Lo que el GM dejó oculto no se puede tocar a ciegas.
create policy blocks_write_sheet_notes on public.blocks for all to authenticated
  using (public.is_my_sheet_page(page_id) and visibility = 'all')
  with check (public.is_my_sheet_page(page_id) and visibility = 'all' and visible_to = '{}');

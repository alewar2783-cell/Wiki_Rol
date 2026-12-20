-- Con quién puede compartir el diario: solo personajes que ya tienen jugador.
-- Un personaje que el GM preparó y todavía no tiene jugador no aparece (ni su nombre).
create or replace function public.journal_companions(p_participation_id uuid)
returns table (participation_id uuid, character_name text, player_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_part public.journal_owner;
begin
  v_part := public.journal_participation(p_participation_id, true);
  return query
    select pa.id, c.name, coalesce(pr.display_name, '')
    from public.participations pa
    join public.characters c on c.id = pa.character_id
    left join public.profiles pr on pr.id = c.player_user_id
    where pa.playthrough_id = v_part.playthrough_id and pa.id <> v_part.id
      and c.player_user_id is not null
    order by c.name;
end;
$$;

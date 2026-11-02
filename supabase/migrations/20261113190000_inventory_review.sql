-- Lo que encontró la revisión final del Inventario, en lo que ya estaba publicado.

-- Las Notas de la ficha: el USING de un `for all` también da lectura, así que tiene que respetar lo
-- que el bloque hereda. Un hijo "como la página" de un bloque oculto sigue oculto para el jugador.
drop policy blocks_write_sheet_notes on public.blocks;
create policy blocks_write_sheet_notes on public.blocks for all to authenticated
  using (public.is_my_sheet_page(page_id) and visibility = 'all'
         and public.can_see(world_id, eff_visibility, eff_visible_to, eff_owner_user_id))
  with check (public.is_my_sheet_page(page_id) and visibility = 'all' and visible_to = '{}');

-- La página de un objeto no se abre sola: un aviso de "Nueva información" llevaría a "no encontrada".
create or replace function public.notify_reveal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_page uuid;
  v_new uuid[];
begin
  if v_actor is null or not (new.world_id = any (public.my_gm_world_ids()))
     or not (select w.notify_reveals from public.worlds w where w.id = new.world_id) then
    return null;
  end if;
  v_page := case when tg_table_name = 'pages' then new.id
                 else (to_jsonb(new) ->> 'page_id')::uuid end;
  if v_page is null then
    return null; -- una columna de colección: no es de una página
  end if;
  if exists (select 1 from public.pages p where p.id = v_page and p.kind = 'item') then
    return null;
  end if;
  v_new := array(select unnest(public.parts_seeing(new.world_id, new.eff_visibility, new.eff_visible_to))
                 except
                 select unnest(public.parts_seeing(old.world_id, old.eff_visibility, old.eff_visible_to)));
  if cardinality(v_new) = 0 then
    return null;
  end if;
  insert into public.notifications (world_id, user_id, kind, page_id)
  select distinct new.world_id, c.player_user_id, 'revealed', v_page
  from public.participations pa
  join public.characters c on c.id = pa.character_id
  where pa.id = any (v_new) and c.player_user_id is not null and c.player_user_id <> v_actor
  on conflict (user_id, page_id) where kind = 'revealed' and read_at is null
    do update set created_at = now();
  return null;
end;
$$;

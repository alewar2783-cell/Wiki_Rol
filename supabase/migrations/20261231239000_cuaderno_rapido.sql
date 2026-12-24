-- El cuaderno de un diario, más rápido (pedido de Tamara, 2026-12-24: abrir una ficha tardaba varios segundos).
-- La fecha de lo último escrito miraba el permiso de TODOS los bloques de cada sección. Ahora los recorre del más nuevo al
-- más viejo y se queda con el primero que se ve: el resultado y los permisos son los mismos.
create or replace function public.journal_notebook(p_folder_id uuid)
returns table (id uuid, title text, created_at timestamptz, session_title text, last_written_at timestamptz, shared_with uuid[])
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.title, p.created_at, s.title,
         -- lo último escrito: el bloque más nuevo (no updated_at, que también cambia al
         -- compartir la sección, cuando se recalcula la visibilidad de sus bloques)
         greatest(p.created_at, (
           select b.created_at
           -- «offset 0»: primero se ordena y recién después se mira el permiso, bloque por bloque
           from (
             select x.created_at, x.world_id, x.eff_visibility, x.eff_visible_to, x.eff_owner_user_id
             from public.blocks x
             where x.page_id = p.id and x.deleted_at is null
             order by x.created_at desc
             offset 0
           ) b
           where public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
           limit 1)),
         case when p.owner_user_id = (select auth.uid())
                   or p.world_id = any (public.my_gm_world_ids())
              then array(select unnest(p.visible_to) except select p.journal_participation_id)
         end
  from public.pages p
  left join public.game_sessions s on s.id = p.session_id
  where p.parent_id = p_folder_id and p.kind = 'page' and p.deleted_at is null
    and p.journal_participation_id is not null
    and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  order by p.position;
$$;

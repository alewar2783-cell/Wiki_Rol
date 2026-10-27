-- F3.3: tarjeta de vista previa de una mención (NAV-02): título, ruta y un resumen (el primer
-- bloque de texto que quien pregunta ve). La imagen y las propiedades salen de get_page_infobox,
-- que ya las filtra. Si no ve la página, no hay tarjeta (misma respuesta que si no existiera).
create function public.get_page_preview(p_page_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page public.pages;
  v_summary text;
begin
  select * into v_page from public.pages p where p.id = p_page_id;
  if v_page.id is null then
    return null;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  if not public.acts_as_gm(v_page.world_id) and (
       v_page.deleted_at is not null
       or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                             v_page.owner_user_id)) then
    return null;
  end if;

  -- El primer bloque de texto con algo escrito (primero los de arriba del todo)
  select t.text into v_summary
  from public.blocks b,
       lateral (select public.block_plain_text(b.content, b.world_id) as text) as t
  where b.page_id = p_page_id
    and b.deleted_at is null
    and b.type in ('paragraph', 'heading_1', 'heading_2', 'heading_3', 'quote', 'bulleted_item',
                   'numbered_item', 'todo_item', 'callout')
    and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
    and btrim(t.text) <> ''
  order by b.parent_block_id is not null, b.position, b.id
  limit 1;

  return jsonb_build_object(
    'id', v_page.id,
    'title', v_page.title,
    'icon', v_page.icon,
    'kind', v_page.kind,
    'crumbs', public.page_crumbs(v_page.id),
    'summary', left(v_summary, 280),
    'known_by_active', public.known_by_active(v_page.world_id, v_page.campaign_id, v_page.playthrough_id,
                                              v_page.eff_visibility, v_page.eff_visible_to,
                                              v_page.owner_user_id));
end;
$$;

revoke execute on function public.get_page_preview(uuid, uuid) from public, anon;
grant execute on function public.get_page_preview(uuid, uuid) to authenticated;

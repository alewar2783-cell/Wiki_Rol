-- Mini-fichas (FM parte 5), paso 8b: el GM crea moldes de mini-ficha propios. Un molde de mini-ficha parte siempre de otro
-- de mini-ficha (los cuatro de fábrica o uno suyo), y uno de personaje, de otro de personaje. Un molde de mini-ficha no lleva
-- el módulo «Mini-fichas» (una mini-ficha no tiene mini-fichas).

drop function public.create_sheet_template(uuid, text, uuid);

create function public.create_sheet_template(
  p_world_id uuid,
  p_name text,
  p_from_template uuid default null,
  p_kind text default 'character'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_definition jsonb := public.sheet_preset_definition('blank');
  v_base public.sheet_templates;
  v_id uuid;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM crea moldes' using errcode = '42501';
  end if;
  if p_kind not in ('character', 'mini') then
    raise exception 'Ese tipo de molde no existe' using errcode = '22023';
  end if;
  if p_kind = 'mini' and p_from_template is null then
    raise exception 'Un molde de mini-ficha parte de otro' using errcode = '22023';
  end if;
  if p_from_template is not null then
    select * into v_base from public.sheet_templates where id = p_from_template and world_id = p_world_id;
    if v_base.id is null or v_base.kind <> p_kind then
      raise exception 'Ese molde no sirve de base' using errcode = '22023';
    end if;
    v_definition := v_base.definition;
  end if;
  insert into public.sheet_templates (world_id, name, kind, definition)
  values (p_world_id, btrim(p_name), p_kind, v_definition)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.create_sheet_template(uuid, text, uuid, text) from public, anon;
grant execute on function public.create_sheet_template(uuid, text, uuid, text) to authenticated;

-- Guardar un molde de mini-ficha no admite el módulo de mini-fichas
create or replace function public.save_sheet_template(p_template_id uuid, p_name text, p_definition jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_template public.sheet_templates;
begin
  perform public.assert_sheet_template_gm(p_template_id);
  if not public.sheet_definition_is_valid(p_definition) then
    raise exception 'El molde no es válido' using errcode = '22023';
  end if;
  select * into v_template from public.sheet_templates where id = p_template_id;
  if v_template.kind = 'mini' and exists (
    select 1 from jsonb_array_elements(p_definition -> 'modules') as m where m.value ->> 'key' = 'minifichas'
  ) then
    raise exception 'Una mini-ficha no lleva mini-fichas' using errcode = '22023';
  end if;
  -- Para cambiar el tipo de un campo se agrega otro: los valores guardados son de ese tipo
  if exists (
    select 1
    from jsonb_array_elements(p_definition -> 'modules') as m,
         jsonb_array_elements(m.value -> 'fields') as f
    join public.sheet_fields sf on sf.key = f.value ->> 'key' and sf.origin = 'template'
    join public.character_sheets s on s.id = sf.sheet_id and s.template_id = p_template_id
    where sf.kind::text <> f.value ->> 'kind'
  ) then
    raise exception 'kind_conflict' using errcode = 'P0001',
      hint = 'Un campo que ya está en las fichas no puede cambiar de tipo.';
  end if;
  update public.sheet_templates t
  set name = btrim(p_name), definition = p_definition, version = t.version + 1, updated_at = now()
  where t.id = p_template_id and (t.name is distinct from btrim(p_name) or t.definition is distinct from p_definition);
  select * into v_template from public.sheet_templates where id = p_template_id;
  return v_template.version;
end;
$$;

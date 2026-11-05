-- Fichas modulares, parte 3 (Efectos): la receta.
--
-- Cada mundo calcula distinto, así que el orden y las operaciones de los efectos no están fijos: son una
-- lista de pasos (la receta) que edita el GM por mundo y, si hace falta, el jugador en su propia ficha.
-- La fórmula de cada paso se lee en la app (el motor es de TypeScript); aquí solo se comprueba la forma.

-- La receta de fábrica. Es la única fuente en la base: tiene que ser igual a defaultEffectRecipe()
-- (src/lib/sheets/effects-recipe.ts).
create function public.default_effect_recipe()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select $json${"steps": [
    {"key": "fijar", "label": "Fijar", "join": "max", "formula": "@x"},
    {"key": "multiplicar", "label": "Multiplicar", "join": "product", "formula": "@v * @x"},
    {"key": "sumar", "label": "Sumar", "join": "sum", "formula": "@v + @x"},
    {"key": "piso", "label": "Piso", "join": "max", "formula": "max(@v, @x)"},
    {"key": "techo", "label": "Techo", "join": "min", "formula": "min(@v, @x)"}
  ]}$json$::jsonb;
$$;

-- La forma de una receta: de 1 a 12 pasos, con clave única, nombre, cómo se juntan los renglones y fórmula.
create function public.effect_recipe_is_valid(p_recipe jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_step jsonb;
  v_keys text[] := '{}';
begin
  if p_recipe is null or jsonb_typeof(p_recipe) <> 'object'
     or jsonb_typeof(p_recipe -> 'steps') is distinct from 'array'
     or (select count(*) from jsonb_object_keys(p_recipe)) <> 1
     or jsonb_array_length(p_recipe -> 'steps') not between 1 and 12 then
    return false;
  end if;
  for v_step in select * from jsonb_array_elements(p_recipe -> 'steps') loop
    if jsonb_typeof(v_step) is distinct from 'object'
       or coalesce(v_step ->> 'key', '') !~ '^[a-z0-9_]{1,30}$'
       or v_step ->> 'key' = any (v_keys)
       or char_length(btrim(coalesce(v_step ->> 'label', ''))) not between 1 and 40
       or coalesce(v_step ->> 'join', '') not in ('sum', 'product', 'max', 'min')
       or jsonb_typeof(v_step -> 'formula') is distinct from 'string'
       or char_length(v_step ->> 'formula') > 200 then
      return false;
    end if;
    v_keys := v_keys || (v_step ->> 'key');
  end loop;
  return true;
end;
$$;

-- La del mundo (todos los mundos, también los que ya existían, empiezan con la de fábrica) y, opcional,
-- la de cada ficha: nula, la ficha sigue la del mundo.
alter table public.worlds
  add column effect_recipe jsonb not null default public.default_effect_recipe()
  constraint worlds_effect_recipe_valid check (public.effect_recipe_is_valid(effect_recipe));
alter table public.character_sheets
  add column effect_recipe jsonb
  constraint character_sheets_effect_recipe_valid
    check (effect_recipe is null or public.effect_recipe_is_valid(effect_recipe));

-- Es una regla del sistema: cualquier miembro la lee (la verá en el desglose de sus números)
create function public.get_world_effect_recipe(p_world_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select w.effect_recipe from public.worlds w
  where w.id = p_world_id and p_world_id = any (public.my_world_ids());
$$;

-- Solo el GM cambia la receta del mundo (y nunca mientras mira como otro personaje)
create function public.set_world_effect_recipe(p_world_id uuid, p_recipe jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_world_id is null or not (p_world_id = any (public.my_gm_world_ids()))
     or public.view_as_participation(p_world_id) is not null then
    raise exception 'Solo el GM cambia la receta de efectos' using errcode = '42501';
  end if;
  if not public.effect_recipe_is_valid(p_recipe) then
    raise exception 'La receta no es válida' using errcode = '22023';
  end if;
  update public.worlds set effect_recipe = p_recipe where id = p_world_id;
end;
$$;

-- El dueño de la ficha o el GM cambian la de una ficha; null vuelve a la del mundo
create function public.set_sheet_effect_recipe(p_sheet_id uuid, p_recipe jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  if p_recipe is not null and not public.effect_recipe_is_valid(p_recipe) then
    raise exception 'La receta no es válida' using errcode = '22023';
  end if;
  update public.character_sheets set effect_recipe = p_recipe, updated_at = now() where id = p_sheet_id;
  perform public.sheet_notify(p_sheet_id);
end;
$$;

revoke all on function public.get_world_effect_recipe(uuid), public.set_world_effect_recipe(uuid, jsonb),
  public.set_sheet_effect_recipe(uuid, jsonb) from public, anon;
grant execute on function public.get_world_effect_recipe(uuid), public.set_world_effect_recipe(uuid, jsonb),
  public.set_sheet_effect_recipe(uuid, jsonb) to authenticated;

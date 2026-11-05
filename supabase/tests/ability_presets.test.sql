-- Tests pgTAP de las habilidades en los moldes de fábrica: el módulo, las categorías y los moldes que ya existían.
begin;
select plan(13);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}');
insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-molde-habilidades', '11111111-1111-1111-1111-111111111111');

create function pg_temp.definition(p_preset text) returns jsonb language sql security definer as $$
  select definition from public.sheet_templates
  where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
create function pg_temp.module(p_definition jsonb, p_key text) returns jsonb language sql as $$
  select m from jsonb_array_elements(p_definition -> 'modules') as m where m ->> 'key' = p_key;
$$;
-- Un molde mínimo, válido, con lo que se le pase como módulos extra
create function pg_temp.minimal(p_extra jsonb default '[]') returns jsonb language sql as $$
  select jsonb_build_object('modules',
    '[{"key":"identidad","label":"I","group":"hud","fields":[]}]'::jsonb || p_extra);
$$;

select is(pg_temp.module(pg_temp.definition('dnd_simplificado'), 'habilidades') ->> 'group', 'habilidades',
  'D&D Simplificado trae el módulo de habilidades');
select is(pg_temp.definition('dnd_simplificado') -> 'abilityOptions' -> 'categories',
  '["Hechizos", "Técnicas", "Pasivas", "Competencias"]'::jsonb, 'con las cuatro categorías');
select is(pg_temp.module(pg_temp.definition('rolleandou'), 'habilidades') ->> 'label', 'Habilidades',
  'Rolleandou también');
select is(pg_temp.definition('rolleandou') -> 'abilityOptions' -> 'categories' ->> 3, 'Competencias',
  'con las mismas categorías');
select is(pg_temp.module(pg_temp.definition('blank'), 'habilidades'), null, 'En blanco no trae el módulo');
select is(pg_temp.definition('blank') -> 'abilityOptions', null, 'ni categorías');
select ok(pg_temp.module(pg_temp.definition('dnd_simplificado'), 'habilidades_competencia') is not null,
  '«Habilidades y competencias» sigue donde estaba');
select ok(pg_temp.module(pg_temp.definition('dnd_simplificado'), 'objetos') is not null, 'y el inventario también');
select ok(public.sheet_definition_is_valid(pg_temp.definition('dnd_simplificado')), 'D&D sigue siendo un molde válido');
select ok(public.sheet_definition_is_valid(pg_temp.definition('rolleandou')), 'Rolleandou también');

-- Moldes que ya existían
select ok(pg_temp.module(public.sheet_merge_abilities(pg_temp.minimal(), 'dnd_simplificado'), 'habilidades') is not null,
  'a un molde existente se le suma el módulo');
select is(
  pg_temp.module(public.sheet_merge_abilities(pg_temp.minimal(
    '[{"key":"habilidades","label":"Mis poderes","group":"habilidades","fields":[]}]'), 'dnd_simplificado'), 'habilidades') ->> 'label',
  'Mis poderes', 'un módulo con la misma clave no se pisa');
select is(
  public.sheet_merge_abilities(pg_temp.minimal() || '{"abilityOptions":{"categories":["Mía"]}}', 'dnd_simplificado')
    -> 'abilityOptions' -> 'categories' ->> 0, 'Mía', 'las categorías que ya tenía se conservan');

select * from finish();
rollback;

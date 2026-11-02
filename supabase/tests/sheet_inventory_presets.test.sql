-- Tests pgTAP del inventario en los moldes: monedas, espacios, listas y moldes que ya existían.
begin;
select plan(19);

create function pg_temp.field(p_preset text, p_key text) returns jsonb language sql as $$
  select f from jsonb_array_elements(public.sheet_preset_definition(p_preset) -> 'modules') as m,
                jsonb_array_elements(m -> 'fields') as f
  where f ->> 'key' = p_key;
$$;
create function pg_temp.has_module(p_definition jsonb, p_key text) returns boolean language sql as $$
  select exists (select 1 from jsonb_array_elements(p_definition -> 'modules') as m where m ->> 'key' = p_key);
$$;
-- Un molde mínimo, válido, con lo que se le pase como módulos extra
create function pg_temp.minimal(p_extra jsonb default '[]') returns jsonb language sql as $$
  select jsonb_build_object('modules',
    '[{"key":"identidad","label":"I","group":"hud","fields":[]}]'::jsonb || p_extra);
$$;

select is(pg_temp.field('rolleandou', 'plata') -> 'config' ->> 'coin_value', '100', 'la plata vale 100 en Rolleandou');
select is(pg_temp.field('rolleandou', 'oro') -> 'config' ->> 'coin_value', '10000', 'el oro vale 10.000');
select is(pg_temp.field('rolleandou', 'platino') -> 'config' ->> 'coin_value', '1000000', 'el platino vale 1.000.000');
select is(pg_temp.field('rolleandou', 'esp_anillos') -> 'default' ->> 'capacity', '20', 'Anillos 20');
select is(pg_temp.field('rolleandou', 'esp_hombreras') -> 'default' ->> 'capacity', '2', 'Hombreras 2');
select is(pg_temp.field('dnd_simplificado', 'plata') -> 'config' ->> 'coin_value', '10', 'la plata vale 10 en D&D');
select is(pg_temp.field('dnd_simplificado', 'esp_sintonizados') -> 'default' ->> 'capacity', '3', 'Sintonizados 3');
select ok(pg_temp.has_module(public.sheet_preset_definition('rolleandou'), 'objetos'), 'Rolleandou trae tabla de objetos');
select ok(not pg_temp.has_module(public.sheet_preset_definition('blank'), 'objetos'), 'En blanco no trae inventario');
select is(public.sheet_preset_definition('rolleandou') -> 'itemOptions' -> 'rarities' ->> 4, 'Mítico', 'las rarezas de Rolleandou');
select ok(public.sheet_definition_is_valid(public.sheet_preset_definition('rolleandou')), 'Rolleandou es válido');
select ok(public.sheet_definition_is_valid(public.sheet_preset_definition('dnd_simplificado')), 'D&D es válido');

select ok(not public.sheet_definition_is_valid(pg_temp.minimal(
  '[{"key":"m","label":"M","group":"stats","fields":[{"key":"esp_a","label":"A","kind":"slot"}]}]')),
  'un espacio fuera de inventario no vale');
select ok(not public.sheet_definition_is_valid(pg_temp.minimal(
  '[{"key":"m","label":"M","group":"inventario","fields":[{"key":"oro","label":"O","kind":"number","config":{"coin_value":1.5}}]}]')),
  'una moneda con valor no entero no vale');
select ok(not public.sheet_definition_is_valid(pg_temp.minimal(
  '[{"key":"objetos","label":"O","group":"inventario","fields":[{"key":"a","label":"A","kind":"text"}]}]')),
  'la tabla de objetos no admite campos');

-- Moldes que ya existían
select ok(pg_temp.has_module(public.sheet_merge_inventory(pg_temp.minimal(), 'rolleandou'), 'economia'),
  'a un molde existente se le suman los módulos');
select is(
  public.sheet_merge_inventory(pg_temp.minimal(
    '[{"key":"economia","label":"Mi economía","group":"stats","fields":[]}]'), 'rolleandou')
    -> 'modules' -> 1 ->> 'label', 'Mi economía',
  'un módulo con la misma clave no se pisa');
select ok(public.sheet_definition_is_valid(public.sheet_merge_inventory(pg_temp.minimal(
    '[{"key":"m","label":"M","group":"stats","fields":[{"key":"oro","label":"Mi oro","kind":"text"}]}]'), 'rolleandou')),
  'un campo propio con la misma clave no rompe el molde');
select is(
  public.sheet_merge_inventory(pg_temp.minimal() || '{"itemOptions":{"types":["Mío"],"rarities":[]}}', 'rolleandou')
    -> 'itemOptions' -> 'types' ->> 0, 'Mío',
  'las listas que ya tenía se conservan');

select * from finish();
rollback;

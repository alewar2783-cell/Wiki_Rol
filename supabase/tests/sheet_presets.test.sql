-- Tests pgTAP de los moldes de fábrica: cada mundo trae los suyos y D&D es el predeterminado.
begin;
select plan(11);

insert into auth.users (id, email, raw_user_meta_data)
  values ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}');
insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Mundo', 'mundo-presets', '11111111-1111-1111-1111-111111111111');

select is((select count(*)::int from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000'), 7,
  'un mundo nuevo trae tres moldes de personaje y cuatro de mini-ficha');
select is((select t.preset from public.worlds w join public.sheet_templates t on t.id = w.default_sheet_template_id
           where w.id = 'a0000000-0000-0000-0000-000000000000'), 'dnd_simplificado', 'D&D queda predeterminado');
select ok(public.sheet_definition_is_valid(public.sheet_preset_definition('dnd_simplificado')), 'D&D es válido');
select ok(public.sheet_definition_is_valid(public.sheet_preset_definition('rolleandou')), 'Rolleandou es válido');
select ok(public.sheet_definition_is_valid(public.sheet_preset_definition('blank')), 'En blanco es válido');
select ok(not public.sheet_definition_is_valid('{"modules":[]}'), 'sin identidad no es válido');
select ok(not public.sheet_definition_is_valid(
  '{"modules":[{"key":"identidad","label":"I","group":"hud","enabled":false,"fields":[]}]}'),
  'con identidad apagada no es válido');
select ok(not public.sheet_definition_is_valid(
  '{"modules":[{"key":"identidad","label":"I","group":"hud","fields":[
     {"key":"a","label":"A","kind":"text"},{"key":"a","label":"B","kind":"text"}]}]}'),
  'con claves repetidas no es válido');
select throws_ok($$ insert into public.sheet_templates (world_id, name, definition)
    values ('a0000000-0000-0000-0000-000000000000', 'Roto', '{"modules":[]}') $$,
  '23514', null, 'la base no guarda un molde inválido');

select public.install_sheet_presets('a0000000-0000-0000-0000-000000000000');
select is((select count(*)::int from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000'), 7,
  'instalarlos dos veces no los duplica');
select is((select count(*)::int from public.sheet_templates
           -- (el molde «Criatura» aparece recién al poner una criatura del bestiario)
           where world_id = 'e1d00000-0000-4000-8000-000000000001' and preset <> 'mini_criatura'), 7,
  'los mundos existentes también los tienen');

select * from finish();
rollback;

-- Tests pgTAP de los moldes de mini-ficha de fábrica y del módulo `minifichas` en los moldes de personaje (FM parte 5).
begin;
select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}');
insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-mini-presets', '11111111-1111-1111-1111-111111111111');

create function pg_temp.template(p_preset text) returns public.sheet_templates language sql as $$
  select t from public.sheet_templates t
  where t.world_id = 'a0000000-0000-0000-0000-000000000000' and t.preset = p_preset;
$$;
create function pg_temp.module(p_definition jsonb, p_key text) returns jsonb language sql as $$
  select m from jsonb_array_elements(p_definition -> 'modules') as m where m ->> 'key' = p_key;
$$;
create function pg_temp.minimal(p_extra jsonb default '[]') returns jsonb language sql as $$
  select jsonb_build_object('modules',
    '[{"key":"identidad","label":"I","group":"hud","fields":[]}]'::jsonb || p_extra);
$$;

-- ── Los cuatro moldes de mini-ficha ─────────────────────────────────────────
select is((select count(*) from public.sheet_templates
           where world_id = 'a0000000-0000-0000-0000-000000000000' and kind = 'mini'), 4::bigint,
  'un mundo nuevo trae cuatro moldes de mini-ficha');
select is((select string_agg(preset, ',' order by preset) from public.sheet_templates
           where world_id = 'a0000000-0000-0000-0000-000000000000' and kind = 'mini'),
  'mini_aliado,mini_companero,mini_invocacion,mini_objeto', 'son Invocación, Compañero, Objeto vivo y Aliado');
select ok(public.sheet_definition_is_valid((pg_temp.template('mini_invocacion')).definition), 'la Invocación es un molde válido');
select ok(public.sheet_definition_is_valid((pg_temp.template('mini_companero')).definition), 'el Compañero también');
select ok(pg_temp.module((pg_temp.template('mini_aliado')).definition, 'objetos') is not null,
  'el Aliado trae su tabla de objetos');
select ok(pg_temp.module((pg_temp.template('mini_invocacion')).definition, 'minifichas') is null,
  'y ningún molde de mini-ficha lleva el módulo minifichas');

-- ── Los moldes de personaje ─────────────────────────────────────────────────
select is((pg_temp.template('dnd_simplificado')).kind, 'character', 'D&D Simplificado sigue siendo de personaje');
select is(pg_temp.module((pg_temp.template('dnd_simplificado')).definition, 'minifichas') ->> 'group', 'minifichas',
  'D&D Simplificado trae el módulo minifichas');
select ok(pg_temp.module((pg_temp.template('rolleandou')).definition, 'minifichas') is not null, 'Rolleandou también');
select ok(pg_temp.module((pg_temp.template('blank')).definition, 'minifichas') is null, 'En blanco no');
select is((select t.kind from public.worlds w join public.sheet_templates t on t.id = w.default_sheet_template_id
           where w.id = 'a0000000-0000-0000-0000-000000000000'), 'character', 'el molde predeterminado es de personaje');
select throws_ok(
  $$update public.worlds set default_sheet_template_id = (select id from public.sheet_templates
      where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = 'mini_objeto')
    where id = 'a0000000-0000-0000-0000-000000000000'$$,
  '22023', null, 'un molde de mini-ficha no puede ser el predeterminado');

-- ── Mezclar el módulo en un molde que ya existe ─────────────────────────────
select is(
  pg_temp.module(public.sheet_merge_minis(pg_temp.minimal(), 'dnd_simplificado'), 'minifichas') ->> 'label',
  'Mini-fichas', 'a un molde existente se le suma el módulo');
select is(
  public.sheet_merge_minis(
    pg_temp.minimal('[{"key":"minifichas","label":"Mis bichos","group":"stats","fields":[{"key":"x","label":"X","kind":"number"}]}]'),
    'dnd_simplificado'),
  pg_temp.minimal('[{"key":"minifichas","label":"Mis bichos","group":"stats","fields":[{"key":"x","label":"X","kind":"number"}]}]'),
  'un molde con su propio módulo inválido se deja como estaba');

select * from finish();
rollback;

-- Tu tema (sistema de diseño v2, tanda 5): quien apaga «Usar el tema de cada mundo» puede elegir uno de los estilos
-- listos para verlo todo así. Se guarda solo el id del estilo (los estilos viven en la app, src/lib/theme/presets.ts);
-- nulo es el aspecto estándar. Es una preferencia de la persona: la escribe solo ella, con set_personal_theme.

alter table public.profiles
  add column personal_theme text
  constraint profiles_personal_theme_check check (personal_theme ~ '^[a-z0-9-]{1,40}$');

create function public.set_personal_theme(p_preset text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  update public.profiles set personal_theme = nullif(p_preset, '') where id = (select auth.uid());
end;
$$;

revoke all on function public.set_personal_theme(text) from public, anon;
grant execute on function public.set_personal_theme(text) to authenticated;

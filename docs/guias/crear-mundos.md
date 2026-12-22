# Quién puede crear mundos

Desde el 2026-12-22, crear mundos es solo para quien el administrador habilite (A-14, ROLE-02b). Los jugadores no lo necesitan: entran con el enlace de su partida.

## Habilitar a alguien
1. Entrá con tu cuenta y andá a tu panel, «¿Adónde ir?».
2. Abajo, abrí **Quién puede crear mundos**.
3. Escribí el email de Google de la persona y tocá **Habilitar**. No hace falta que ya tenga cuenta.

A esa persona le aparece «Nuevo mundo» en su panel. Vos no ves los mundos que cree.

**Quitar** le impide crear otros. Los que ya tiene los conserva.

## Quién es administrador
La migración `20261229130000` dejó como administradores a los dueños de los mundos que ya existían. Desde la app no se nombran ni se quitan administradores.

En una instalación nueva no hay ninguno, así que nadie puede crear el primer mundo. Después de entrar una vez, se agrega con SQL:

```sql
insert into public.world_creators (user_id, is_admin)
select id, true from auth.users where email = 'tu-email@ejemplo.com';
```

## Por dentro
- La regla está en la base: la política `worlds_insert_own` pide `can_create_worlds()`. Esconder el botón es solo comodidad.
- `can_create_worlds()` compara el email confirmado de la cuenta con la lista `world_creators`. La lista la lee solo el administrador.
- Falta, de los DM invitados: tope de mundos por persona, uso de espacio visible y qué pasa al borrar una cuenta.

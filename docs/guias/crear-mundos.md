# Quién puede crear mundos

Desde el 2026-12-22, crear mundos es solo para quien el administrador habilite (A-14, ROLE-02b). Los jugadores no lo necesitan: entran con el enlace de su partida.

## Habilitar a alguien
1. Entrá con tu cuenta y andá a tu panel, «¿Adónde ir?».
2. Abajo, abrí **Quién puede crear mundos**.
3. Escribí el email de Google de la persona y tocá **Habilitar**. No hace falta que ya tenga cuenta.

A esa persona le aparece «Nuevo mundo» en su panel. Vos no ves los mundos que cree.

**Quitar** le impide crear otros. Los que ya tiene los conserva.

## Cuánto puede usar cada uno
Cada invitado empieza con **2 mundos y 200 MB de archivos**. Para cambiarlo, tocá **Cambiar el tope** debajo de su email. Vos no tenés tope.

- Cuentan también los mundos en la papelera, los que están a medio restaurar y los archivos que quedaron de mundos ya borrados.
- Al llegar al tope no se sube nada más, pero lo demás sigue andando. Bajar un tope no borra nada.
- En la misma lista ves cuánto usa cada persona, cuándo entró por última vez y el total de la wiki. No ves los nombres de sus mundos.
- Si alguien pasa 3 meses sin entrar, te llega un aviso a la campana. Nada se borra solo.
- Si aparece **Archivos sobrantes**, son de mundos borrados del todo. **Limpiar** los borra, después de decir cuántos son y cuánto ocupan. Los de un mundo que existe nunca salen ahí, tampoco si está en la papelera.

## Qué decirle a un DM al invitarlo
Un texto para copiar:

> Te habilité para crear mundos en la wiki. Entrá con tu cuenta de Google y tocá «Nuevo mundo».
>
> Tenés lugar para 2 mundos y 200 MB de imágenes y audios. En tu panel ves cuánto usás. Si necesitás más, avisame.
>
> Desde la app no veo tus mundos, aunque administro la base donde se guardan. Todas las noches se guarda un respaldo de toda la wiki, y ahí van también los textos y los datos de tus mundos. Va cifrado, se guarda en un lugar público y solo yo puedo abrirlo. **Tus imágenes y audios no están en ese respaldo:** bajá cada tanto el ZIP de tu mundo, en Ajustes → Respaldo.
>
> Si algún día te querés ir, bajá tus ZIP, borrá tus mundos y pedime que borre tu cuenta.

Para borrar una cuenta: [guía](borrar-cuenta.md).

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
- Los topes y el uso están en la migración `20261231250000`; las reglas, en [PERMISSIONS §3.17](../PERMISSIONS.md).

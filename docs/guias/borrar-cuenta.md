# Borrar una cuenta

Para Alejo, cuando alguien lo pide (A8b). Desde la app no hay un botón: se hace a mano, en este orden. **Primero los mundos, después la cuenta.** No se puede deshacer.

## 1. Los mundos, solo si es un DM
En tu panel, abrí **Quién puede crear mundos** y mirá cuántos tiene. Mientras quede alguno, también en la papelera, la base no deja borrar la cuenta.

Los borra la persona, desde su cuenta:
1. En cada mundo: **Ajustes → Respaldo**, y baja el ZIP. Es la única copia con imágenes y audios. Si el mundo sigue con otro DM, esa persona lo restaura desde ese ZIP.
2. **Ajustes → Papelera → Mandar el mundo a la papelera**.
3. En su panel: **Borrar para siempre → Borrar definitivamente**. Se van también sus archivos.

**Si no puede entrar:** en Supabase, **SQL Editor**, mandá sus mundos a la papelera. El robot nocturno los borra a los 30 días, y mientras tanto se pueden recuperar.

```sql
update public.worlds set deleted_at = now()
where deleted_at is null
  and owner_id = (select id from auth.users where email = 'persona@ejemplo.com');
```

## 2. Su email
En la misma lista, tocá **Quitar** al lado de su email. Si no está, seguí.

## 3. Su foto
1. En Supabase, **Authentication → Users**, buscá su email y copiá su **UID**.
2. En **Storage → avatars**, borrá la carpeta con ese UID. Si no está, nunca subió una.

## 4. La cuenta
En **Authentication → Users**, abrí su menú y elegí **Delete user**. Si da error, casi siempre es porque todavía tiene un mundo: volvé al paso 1.

## 5. Lo que haya quedado
Volvé a tu panel. Si aparece **Archivos sobrantes**, tocá **Limpiar**. Antes de borrar dice cuántos son y cuánto ocupan. Son solo de mundos que ya no existen.

## Qué decirle a la persona
- **Se borra:** su cuenta, su foto, su email, sus notas personales, sus solicitudes y sus avisos.
- **Queda en el mundo donde jugaba:** su personaje, con la ficha y el diario, sin jugador; y sus tiradas, sin su nombre.
- **Los respaldos nocturnos** guardan lo borrado hasta 30 días más. Están cifrados.

## Por dentro
- Lo que se borra y lo que queda lo prueba `supabase/tests/dm_cleanup.test.sql`, también con una persona que subió archivos: la base lo permite, aunque la [documentación de Supabase](https://supabase.com/docs/guides/auth/managing-user-data) diga que no.
- **Falta probarlo una vez en la web**, con una cuenta de prueba. Si Supabase se queja de los archivos, sacale el dueño y repetí el paso 4. Los archivos quedan donde están:

```sql
update storage.objects set owner = null, owner_id = null where owner_id = 'EL-UID';
```

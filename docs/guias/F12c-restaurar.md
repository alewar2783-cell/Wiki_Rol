# F12c · Restaurar un respaldo (guía del caso grave)

Esta guía es para el día en que pierdas la base de datos de la nube (proyecto borrado, pausado para siempre, datos rotos).
**Esto se probó de verdad el 2026-12-17** con un volcado real de la nube (ver «Qué se probó»), pero **con una llave de
prueba, no con tu llave privada real**: ese paso queda para vos (más abajo).

## Qué tenés y qué no

| Cosa                                              | Dónde está                                               | Cómo se recupera                          |
| ------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------- |
| Páginas, bloques, mundos, miembros, fichas, etc.  | Respaldo diario (`wiki-rol-AAAA-MM-DD.tar.gz.age`)       | Esta guía                                 |
| **Archivos subidos** (imágenes, audio, mapas)     | **NO están en el respaldo diario** (son del Storage)     | Copia manual (BAK-02) o ZIP de **Ajustes → Respaldo** (F12a) |
| Cuentas de usuario (`auth.users`)                 | Dentro del respaldo, pero se restauran con cuidado (abajo) | Se vuelve a entrar con Google             |

Los respaldos se guardan **30 días** como «artifact» de GitHub Actions. Si pasaron más de 30 días sin que nadie baje uno,
el más viejo se pierde. Bajá una copia de vez en cuando (Ajustes → Respaldo baja el ZIP del mundo).

## 1. Conseguir el respaldo

1. GitHub → repositorio → **Actions → Respaldo diario**. Elegí la última corrida con ✅.
2. Abajo, en **Artifacts**, bajá `wiki-rol-AAAA-MM-DD.tar.gz.age` (viene dentro de un `.zip`: descomprimilo).

### Si el respaldo diario falló o no hay ninguno reciente

- Mirá la corrida roja: el mensaje dice qué faltó. Lo más común: falta un secreto (`SUPABASE_DB_URL` o `AGE_RECIPIENT`,
  ver la guía FP, paso 6) o cambió la contraseña de la base.
- Para respaldar **ahora**: Actions → Respaldo diario → **Run workflow** (`workflow_dispatch`). Tarda un par de minutos.
- Si la nube ya no responde, usá la última corrida con ✅ aunque sea vieja, y después el ZIP de F12a para lo reciente.

## 2. Abrir el candado

Necesitás **`age`** y tu **llave privada** (`wiki-rol-llave-privada.txt`). En Windows: `winget install FiloSottile.age`
(después cerrá y abrí la terminal).

> **Ojo en Windows:** hacelo desde **Git Bash** (o WSL), no desde PowerShell. PowerShell rompe los archivos binarios cuando
> los pasa por `|` y `tar` dice «Unrecognized archive format».

```bash
age -d -i /ruta/a/wiki-rol-llave-privada.txt wiki-rol-AAAA-MM-DD.tar.gz.age | tar -xzf -
```

Queda una carpeta `respaldo/` con tres archivos: `roles.sql`, `esquema.sql` y `datos.sql`.

## 3. Cargarlo en una base nueva

La base nueva puede ser **un proyecto nuevo de Supabase** (el caso real) o una base de práctica local. Orden obligatorio:
**roles → esquema → datos**, con `psql` y la conexión de la base nueva:

```bash
psql "$URL_NUEVA" -f respaldo/roles.sql
psql "$URL_NUEVA" -f respaldo/esquema.sql
psql "$URL_NUEVA" -f respaldo/datos.sql
```

### Cosas que pasan y son normales

- `roles.sql` puede quejarse de un rol que no existe en la base (`supabase_realtime_admin`): en la prueba fue **1 error
  inofensivo**.
- `esquema.sql` solo trae el esquema `public` (tus tablas, políticas y funciones). El esquema de `auth` y `storage` lo
  pone Supabase por su cuenta en un proyecto nuevo.
- `datos.sql` **sí** intenta cargar `auth.*` y `storage.*`. Sobre una base común, esas tablas no existen o tienen otra
  forma y salen errores (`relation "storage.objects" does not exist`, `column "email_confirmed_at" ... does not exist`).
  Sobre un **proyecto Supabase nuevo** las tablas existen. Si alguna columna no calza, hacé el paso 4 igual: lo tuyo está
  en `public`.

## 4. Comprobar que quedó todo

Contá filas de las tablas importantes y comparalas con lo que esperás (mundos, páginas, bloques, archivos, miembros):

```sql
select (select count(*) from public.worlds)        as mundos,
       (select count(*) from public.pages)         as paginas,
       (select count(*) from public.blocks)        as bloques,
       (select count(*) from public.assets)        as archivos,
       (select count(*) from public.world_members) as miembros;
```

### Si es un proyecto nuevo de Supabase

1. Apuntá la web al proyecto nuevo (variables de Vercel: URL y llave pública; guía FP, paso 5).
2. Volvé a configurar el login con Google (guía FP, pasos 3 y 4).
3. **Los archivos**: la tabla `assets` apunta a archivos del Storage que **no vienen en el respaldo**. Volvelos a subir
   desde tu copia (BAK-02 o el ZIP de F12a, carpeta `archivos/`) con los mismos nombres de ruta.
   Si en tu panel aparece «Archivos sobrantes», no toques **Limpiar** hasta comprobar que volvieron todos los mundos:
   los archivos de uno que falte cuentan como sobrantes.

## Qué se probó (2026-12-17)

- Volcado real de la nube (roles, esquema, datos con `--use-copy`), igual que el robot.
- Cierre con `age` y apertura de vuelta: el contenido salió **idéntico** (bit a bit).
- Carga en un Postgres descartable con la misma imagen de Supabase que usa el entorno local, en otro puerto y con otro
  nombre (no se tocó la base local).
- Resultado: roles 1 error inofensivo, esquema 0 errores, datos: errores **solo** de `auth.*` y `storage.*` (esperado en
  una base sin los servicios de Supabase). **Las 70 tablas de `public` quedaron con la misma cantidad de filas que el
  volcado** (por ejemplo: 1 mundo, 13 páginas, 16 bloques, 5 archivos, 3 miembros), con 101 políticas y 456 funciones.
- Después se borró el contenedor, los volcados y la llave de prueba.

**No se probó:** abrir la web contra la base restaurada (hacía falta `auth.users` y los servicios de login) ni restaurar
los archivos del Storage.

## Pendiente tuyo: probalo una vez con tu llave real

La prueba usó una llave de prueba. Falta confirmar que **tu llave privada de verdad** abre un respaldo real:

1. Bajá el último `wiki-rol-AAAA-MM-DD.tar.gz.age` de Actions.
2. Hacé solo el **paso 2** con tu llave privada. Si aparece la carpeta `respaldo/` con los 3 archivos, está bien.
3. Borrá lo descomprimido (tiene datos reales).

Si la llave no abre el archivo, cambiá el secreto `AGE_RECIPIENT` por una llave nueva **ya**, antes de necesitarla.

## Restaurar un solo mundo desde su ZIP (T9)

Es otra cosa que el respaldo completo de arriba: sirve si se arruinó o se borró un mundo y tenés el ZIP de «Ajustes → Respaldo». No hace falta la terminal.

1. En el panel, tocá **«Restaurar desde un respaldo»** (lo ve solo quien puede crear mundos) y elegí el ZIP.
2. Mirá el resumen: fecha, qué trae, qué falta y cuánto lugar libre queda. Todavía no se creó nada.
3. Tocá **«Restaurar»** y dejá la pestaña abierta. Al terminar dice qué no se pudo traer y qué personajes esperan jugador.
4. Abrí el mundo nuevo, «… (restaurado)», y comparalo a ojo con el viejo. El viejo no se toca: borralo cuando estés seguro.
5. Invitá a los jugadores y asignale a cada uno su personaje.

Si se corta o lo cancelás, en el panel queda **«Restauración sin terminar»**: se sigue con **el mismo ZIP** o se descarta. Hasta que termina no lo ve nadie.

**Qué no vuelve:** la papelera, el historial de cambios, las invitaciones, los avisos y quién era cada jugador. Las notas de los jugadores en las páginas y las tiradas quedan a nombre del GM, aun después de asignar el personaje.

**Un ZIP viejo sirve**, aunque no traiga tres cosas que se exportan recién desde la T9: los alias de las menciones, las preferencias de cada ficha y las páginas que se muestran en una pestaña de la ficha. Conviene bajar uno nuevo.

Qué protege de un ZIP alterado: [PERMISSIONS §5.5](../PERMISSIONS.md). Cómo está hecho: [STRUCTURE §3.7](../STRUCTURE.md).

**Probado con datos reales (2026-12-24):** un ZIP de 17,5 MB de la web, restaurado en la web en unos dos minutos. Volvieron todas las páginas, los bloques, las fichas, los mapas y los archivos, con la misma visibilidad. Los «vínculos» que avisa como no traídos salían de párrafos y páginas ya borrados.

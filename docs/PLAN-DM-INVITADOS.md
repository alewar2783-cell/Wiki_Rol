# DM invitados: tope, uso y borrado (A8, A-14, ROLE-02b): plan

**Estado:** aprobado por Tamara (2026-12-23) y Alejo (2026-12-24). **A8a programada el 2026-12-24**, migración `20261231250000`; falta aplicarla y publicar. **A8b programada el mismo día**, migración `20261231251000`. Falta probar la [guía para borrar una cuenta](guias/borrar-cuenta.md) una vez en Supabase.

**Qué se logra:** Alejo puede sumar otros DM sin que uno llene el espacio gratis de todos, cada DM ve cuánto usa, y borrar un mundo o una cuenta no deja restos ni se lleva nada por sorpresa.

## Qué hace hoy la app

| Tema | Hoy |
|---|---|
| Quién crea mundos | Solo quien está en la lista del administrador ([guía](guias/crear-mundos.md)). Lo decide la base |
| Cuántos mundos | Sin tope |
| Uso | No se ve en ningún lado. La T9 suma lo que ocupan los archivos de todos, solo para avisar antes de restaurar |
| Borrar un mundo | Va a la papelera 30 días. Después lo borra el robot nocturno, o antes su dueño |
| Sus archivos | **Quedan ocupando lugar para siempre.** Se borran las filas, no las imágenes ni los audios. Comprobado en local |
| Borrar una cuenta | La app no lo ofrece. A mano, la base **lo impide si la persona tiene mundos**, también en la papelera. Comprobado en local |
| Borrar la cuenta de un jugador | Su personaje queda sin jugador. Se pierden sus tiradas, sus notas personales y sus avisos |
| Respaldo nocturno | Copia la base de todos los mundos, cifrada. **No copia los archivos** |

**El espacio es uno solo para todos:** 1 GB de archivos, 500 MB de base y 5 GB de descarga por mes ([precios de Supabase](https://supabase.com/pricing)). Si se pasa, Supabase puede restringir el proyecto entero, no solo al DM que lo llenó ([detalle](https://supabase.com/docs/guides/platform/database-size)).

## Qué se recomienda

### 1. Tope de mundos y de espacio

- **2 mundos y 200 MB de archivos por DM invitado.** El administrador no tiene tope y puede cambiar el de cada persona en la lista. Con tres DM quedan 400 MB para Eldoria.
- Cuentan también los mundos en la papelera y los que están a medio restaurar. Si no, el tope se saltea borrando y volviendo a crear.
- Lo hace cumplir la base, al crear y al restaurar. La pantalla solo lo explica: «Ya tenés 2 de 2 mundos».
- Al llegar al tope de espacio **no se sube nada más, pero todo lo demás sigue andando.** Nunca se borra nada solo.
- Bajar un tope o sacar a alguien de la lista no toca los mundos que ya tiene.

### 2. Uso a la vista

- **El DM**, en su panel: mundos usados, espacio usado y cuánto ocupa cada mundo suyo. Aviso al 80 %.
- **El administrador**, en «Quién puede crear mundos»: el total de archivos y de la base, y cuánto usa cada persona. **Sin nombres de mundos ni contenido:** hoy no los ve, y así sigue.
- **DM ausente:** si un DM invitado pasa 3 meses sin entrar, el administrador recibe una notificación. No se borra ni se bloquea nada.
- **Los jugadores no ven nada de esto.** Un número que sube diría que hay material nuevo oculto.
- La descarga mensual no se puede medir desde la app: se mira en el panel de Supabase.

### 3. Los archivos al borrar un mundo

- Se borran cuando el mundo se borra **del todo**, nunca al mandarlo a la papelera.
- Los archivos no se pueden borrar con SQL: quedarían ocupando lugar sin que nadie los vea ([Supabase](https://supabase.com/docs/guides/storage/management/delete-objects)). Por eso la base anota cuáles sobran y la app los borra con la sesión del dueño o del administrador: en el momento, o la próxima vez que alguno abra el panel.
- Así **no hace falta ninguna clave nueva**, y sigue en pie la regla de no usar la clave maestra ([STRUCTURE](STRUCTURE.md)).
- La primera vez también se limpian los que ya quedaron sueltos. Antes de borrar se muestra cuántos son y cuánto ocupan.
- Antes de «Borrar definitivamente», la pantalla ofrece bajar el ZIP y avisa que los archivos no están en el respaldo nocturno.

### 4. Los mundos al borrar una cuenta

- **Primero los mundos, después la cuenta.** Mientras la persona tenga alguno, también en la papelera, no se puede borrar. Es lo que ya hace la base; falta explicarlo.
- **Pasarle un mundo a otro DM:** se baja el ZIP y la otra persona lo restaura (T9). No hace falta programar un traspaso.
- **Un jugador** se va sin afectar al mundo: el personaje, su ficha y su diario quedan, sin jugador. Sus tiradas también quedan, sin nombre (hoy se borran y dejan huecos en el registro de la partida).
- Al borrar la cuenta se borra también su foto y su email de la lista de habilitados.
- **Por ahora lo hace Alejo a pedido**, con una guía paso a paso. Un botón «Borrar mi cuenta» queda para cuando haya más gente.
- Los respaldos nocturnos conservan lo borrado hasta 30 días más, cifrado. Hay que decírselo a quien lo pida.

## Entregas

1. **A8a, tope y uso.** Migración con los topes y las funciones de uso, pgTAP y las dos pantallas.
2. **A8b, borrado.** Lista de archivos sobrantes, limpieza, las tiradas que quedan sin nombre y la guía para borrar una cuenta. Antes de la guía hay que probar en Supabase una cuenta que haya subido archivos: su documentación dice que [no deja borrarla](https://supabase.com/docs/guides/auth/managing-user-data) hasta reasignarlos.

Las dos se adelantaron para tenerlas el 28 de diciembre: desde el 30 se publican solo arreglos. Conviene publicarlas juntas: con la A8a sola, los archivos de un mundo borrado siguen contando y no hay cómo limpiarlos.

**Cómo quedó la A8b:**

- Los archivos se borran en el momento, al borrar el mundo a mano. Los que quedan (los borra el robot nocturno, se cortó la conexión, o son de antes) salen en el panel como «Archivos sobrantes», con un botón. No se borran solos al abrir el panel, para que siempre se vea antes cuántos son.
- El ZIP de un mundo en la papelera se baja recuperándolo: ahí no lo puede leer nadie, tampoco su dueño, y abrir esa puerta era más riesgoso. La pantalla avisa que mientras tanto los jugadores lo ven.
- El administrador puede borrar los sobrantes de otro DM, pero no abrirlos.

## Terminado cuando

- pgTAP muestra que nadie pasa su tope creando, restaurando, borrando y recreando, ni con dos pedidos a la vez.
- pgTAP muestra que un DM ve solo su uso, que el administrador no ve nombres de mundos y que un jugador no ve ningún número.
- Borrar del todo un mundo de prueba libera sus archivos, y no toca los de otro mundo.
- Nadie puede usar la limpieza para borrar archivos de un mundo que existe.

## Qué tienen que confirmar

**Alejo**
1. **¿Cuántos DM se van a sumar?** *Contestado el 2026-12-24:* 2 o 3, aparte de él. Si alguna vez son más, les comparte el repositorio y cada uno lo aloja por su cuenta. Los 2 mundos y 200 MB por DM alcanzan: ese día la base ocupaba 79 MB de 500 y los archivos 18 MB de 1 GB.
2. **¿Qué se hace con un DM que no aparece más?** *Contestado el 2026-12-24:* a los **3 meses** sin aparecer le llega una notificación a Alejo, y él decide en el momento. Nada se borra solo.
3. **Los datos de otros DM en el respaldo.** Va cifrado, pero se guarda en un repositorio público y solo Alejo puede abrirlo. *Contestado el 2026-12-24:* el respaldo sigue igual y se le cuenta a cada DM al invitarlo.

**Tamara, confirmado el 2026-12-23**
1. Al llegar al tope de espacio no se deja subir más. No se borra nada y todo lo demás sigue andando.
2. Las tiradas de un jugador que se va quedan en el registro, sin nombre.

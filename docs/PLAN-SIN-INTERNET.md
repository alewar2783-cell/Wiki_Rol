# Leer sin internet (T4, NFR-04c): diseño

**Estado:** aprobado por el dueño el 2026-12-23, con las cuatro recomendaciones del final, y programado ese mismo día, antes de lo previsto, a pedido de Tamara. Falta la prueba final del dueño en un celular.

**Qué se logra:** un jugador abre en modo avión una página de la wiki que ya visitó y la lee. No puede editar, buscar ni ver mapas. Escribir el diario sin conexión es la T6.

## Cómo funciona

1. En el menú de la cuenta (su foto, arriba a la derecha), cada jugador puede activar **«Guardar páginas para leer sin internet»** en ese dispositivo. Viene apagado. No está en «Ajustes» del mundo porque esa pantalla es solo del GM.
2. Con eso activado, al visitar una página se guarda una **copia de lectura**: el título, los datos de la ficha lateral y el texto, sin botones ni imágenes. La arma el servidor con los permisos de esa persona, así que nunca trae nada que no pudiera ver.
3. Sin internet, la pantalla «Sin conexión» de hoy muestra la lista de páginas guardadas y las abre. Cada una dice de cuándo es la copia.

Se guarda una copia de lectura y no la pantalla entera porque la pantalla depende de los archivos de cada versión de la web, y dejaría de abrir después de una publicación. Además, al navegar por enlaces el navegador no pide la pantalla entera, y esas páginas no quedarían guardadas.

## Las preguntas del ROADMAP

| Pregunta | Propuesta |
|---|---|
| ¿Qué páginas se guardan? | Las de la wiki que esa persona visitó con la opción activada. Las fichas, el diario, los mapas y las mazmorras quedan afuera de la primera versión |
| ¿Cuánto ocupan? | Tope de 200 páginas y 20 MB por dispositivo; al llegar se borran las que hace más que no se abren. Medido con el mundo de ejemplo: 1 KB la página de un personaje del ejemplo, 0,3 KB una de un párrafo. Falta medirlo con páginas largas de una campaña real |
| ¿Qué pasa al cerrar sesión? | Se borra todo, igual que hoy el audio y los mapas guardados, y la opción vuelve a quedar apagada |
| ¿Y si el celular es compartido? | Está apagado por defecto y solo vale para ese dispositivo. Si entra otra cuenta, se borra lo de la anterior antes de guardar nada |
| ¿Y si la sesión vence sola, o echan a la persona del mundo? | Al volver la conexión, el servidor responde que ya no tiene acceso y se borran las copias |
| ¿Y si el GM vuelve a ocultar algo ya guardado? | Al volver la conexión se pregunta por todas las copias: las que ya no puede ver se borran y las que cambiaron se bajan de nuevo. Si una que cambió no se puede bajar, queda la anterior, que vence a los 7 días de su última comprobación |
| ¿Y si nunca vuelve a conectarse? | Las copias dejan de mostrarse 7 días después de la última comprobación, y se borran la próxima vez que se abre la app |

## Lo que no se puede prometer

- **Ocultar algo no lo borra al instante** de un celular sin conexión. Puede seguir legible hasta 7 días. Es lo mismo que si el jugador hubiera sacado una captura.
- **Las copias no van cifradas.** Quien tenga el celular desbloqueado puede leerlas, como hoy puede abrir la web con la sesión iniciada. Cifrarlas sin pedir una clave cada vez no agregaría protección, porque la clave estaría en el mismo celular.
- **El navegador puede borrar las copias** si le falta espacio o si la app no se usa por un tiempo. En iPhone pasa más.

## Quién queda afuera

- **El GM**, en la primera versión (desde el 2026-12-24 sí puede): sus páginas llevan los secretos, y un celular perdido los expondría.
- **«Ver como…»** nunca guarda nada.

## Partes del trabajo

1. Una ruta que devuelve la copia de lectura de una página, y otra que recibe una lista de copias y dice cuáles siguen valiendo. Las dos con los permisos de quien pregunta: una página oculta y una que no existe responden igual. No hace falta migración.
2. El guardado en el dispositivo, con los topes, el vencimiento y el borrado al cerrar sesión o cambiar de cuenta.
3. La lista y el lector en la pantalla «Sin conexión», y el interruptor en el menú de la cuenta.
4. Corregir en `public/sw-offline.js` y en SPECS (NFR-04b) la regla «no se guarda nada del mundo», que deja de ser cierta con la opción activada.

**Terminado cuando** un e2e muestra que: en modo avión se abre una página ya visitada; al cerrar sesión no queda nada guardado; una página que el GM volvió a ocultar desaparece al reconectar; y con la opción apagada no se guarda nada.

## Dónde está en el código

| Parte | Archivo |
|---|---|
| Copia de una página | `GET /w/<mundo>/copia/<id>` y `src/lib/offline/reading-copy.ts` (qué viaja) |
| Comprobación | `POST /sin-internet/comprobar` |
| Permisos de las dos | `src/server/queries/offline.ts` |
| Topes, vencimiento, guardado y borrado | `src/lib/offline/policy.ts`, `store.ts` y `sync.ts` |
| Interruptores | La T6a los pasó a su pantalla, `/sin-internet` ([STRUCTURE §3.6](STRUCTURE.md)) |
| Lector | Desde la T6a, `src/sin-conexion/` |

**Detalles que se definieron al programar:** las carpetas y las colecciones no se guardan (sí sus páginas); las notas, las capas y «En tu partida…» tampoco; una imagen, un mapa o una tabla de colección se reemplaza por un aviso; y si alguien es GM en un mundo y jugador en otro, solo guarda las páginas del segundo.

## Qué decidió el dueño

| Nº | Decisión | Recomendación |
|---|---|---|
| 1 | ¿Apagado por defecto, y lo activa cada jugador? | Sí. Es lo más prudente para celulares compartidos |
| 2 | ¿7 días sin conexión como máximo? | Sí. Alcanza para una partida o un viaje entre sesiones |
| 3 | ¿El GM queda afuera de la primera versión? | Sí |
| 4 | ¿Entra antes del 1 de enero? | La recomendación aprobada era que no. El 2026-12-23 Tamara pidió adelantarla; cuándo se publica lo decide el dueño al mergear |

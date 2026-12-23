# Leer sin internet (T4, NFR-04c): diseño

**Estado:** aprobado por el dueño el 2026-12-23, con las cuatro recomendaciones del final. No hay código escrito.

**Qué se logra:** un jugador abre en modo avión una página de la wiki que ya visitó y la lee. No puede editar, buscar ni ver mapas. Escribir el diario sin conexión es la T6.

## Cómo funciona

1. En «Ajustes», cada jugador puede activar **«Guardar páginas para leer sin internet»** en ese dispositivo. Viene apagado.
2. Con eso activado, al visitar una página se guarda una **copia de lectura**: el título y el texto, sin botones ni imágenes. La arma el servidor con los permisos de esa persona, así que nunca trae nada que no pudiera ver.
3. Sin internet, la pantalla «Sin conexión» de hoy muestra la lista de páginas guardadas y las abre. Cada una dice de cuándo es la copia.

Se guarda una copia de lectura y no la pantalla entera porque la pantalla depende de los archivos de cada versión de la web, y dejaría de abrir después de una publicación. Además, al navegar por enlaces el navegador no pide la pantalla entera, y esas páginas no quedarían guardadas.

## Las preguntas del ROADMAP

| Pregunta | Propuesta |
|---|---|
| ¿Qué páginas se guardan? | Las de la wiki que esa persona visitó con la opción activada. Las fichas, el diario, los mapas y las mazmorras quedan afuera de la primera versión |
| ¿Cuánto ocupan? | Tope de 200 páginas y 20 MB por dispositivo; al llegar se borran las que hace más que no se abren. Falta medir cuánto pesa una página real |
| ¿Qué pasa al cerrar sesión? | Se borra todo, igual que hoy el audio y los mapas guardados |
| ¿Y si el celular es compartido? | Está apagado por defecto y solo vale para ese dispositivo. Si entra otra cuenta, se borra lo de la anterior antes de guardar nada |
| ¿Y si la sesión vence sola, o echan a la persona del mundo? | Al volver la conexión, el servidor responde que ya no tiene acceso y se borran las copias |
| ¿Y si el GM vuelve a ocultar algo ya guardado? | Al volver la conexión se pregunta por todas las copias: las que ya no puede ver se borran y las que cambiaron se bajan de nuevo |
| ¿Y si nunca vuelve a conectarse? | Las copias dejan de mostrarse 7 días después de la última comprobación, y se borran la próxima vez que se abre la app |

## Lo que no se puede prometer

- **Ocultar algo no lo borra al instante** de un celular sin conexión. Puede seguir legible hasta 7 días. Es lo mismo que si el jugador hubiera sacado una captura.
- **Las copias no van cifradas.** Quien tenga el celular desbloqueado puede leerlas, como hoy puede abrir la web con la sesión iniciada. Cifrarlas sin pedir una clave cada vez no agregaría protección, porque la clave estaría en el mismo celular.
- **El navegador puede borrar las copias** si le falta espacio o si la app no se usa por un tiempo. En iPhone pasa más.

## Quién queda afuera

- **El GM**, en la primera versión: sus páginas llevan los secretos, y un celular perdido los expondría.
- **«Ver como…»** nunca guarda nada.

## Partes del trabajo

1. Una ruta que devuelve la copia de lectura de una página, y otra que recibe una lista de copias y dice cuáles siguen valiendo. Las dos con los permisos de quien pregunta: una página oculta y una que no existe responden igual. No hace falta migración.
2. El guardado en el dispositivo, con los topes, el vencimiento y el borrado al cerrar sesión o cambiar de cuenta.
3. La lista y el lector en la pantalla «Sin conexión», y el interruptor en «Ajustes».
4. Corregir en `public/sw-offline.js` y en SPECS (NFR-04b) la regla «no se guarda nada del mundo», que deja de ser cierta con la opción activada.

**Terminado cuando** un e2e muestra que: en modo avión se abre una página ya visitada; al cerrar sesión no queda nada guardado; una página que el GM volvió a ocultar desaparece al reconectar; y con la opción apagada no se guarda nada.

## Qué tiene que decidir el dueño

| Nº | Decisión | Recomendación |
|---|---|---|
| 1 | ¿Apagado por defecto, y lo activa cada jugador? | Sí. Es lo más prudente para celulares compartidos |
| 2 | ¿7 días sin conexión como máximo? | Sí. Alcanza para una partida o un viaje entre sesiones |
| 3 | ¿El GM queda afuera de la primera versión? | Sí |
| 4 | ¿Entra antes del 1 de enero? | No. El ROADMAP pide publicar solo arreglos desde el 30 y dice que T4 es lo primero que se deja |

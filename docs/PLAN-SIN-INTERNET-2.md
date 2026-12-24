# Usar la app sin internet (T6, NFR-04c): plan

**Estado:** decidido por Tamara el 2026-12-23. Tamara dio el OK para programarla el mismo día, con los cuatro puntos de [Qué cambia de lo decidido antes](#qué-cambia-de-lo-decidido-antes). Reemplaza la decisión A-18, que dejaba afuera todo menos leer y escribir el diario. Si Alejo no está de acuerdo con alguno, lo dice antes de publicar esa entrega.

**Qué se logra:** un jugador sin conexión lee y escribe su diario, usa su ficha con inventario y habilidades, tira dados y lee las partes de la wiki que eligió bajar. Al volver la conexión, todo se envía.

La primera parte, leer páginas visitadas, ya está publicada: [PLAN-SIN-INTERNET](PLAN-SIN-INTERNET.md) (T4). Este plan la amplía. El GM sigue afuera, y «Ver como…» no guarda nada.

## Qué decidió Tamara

| Tema | Decisión |
|---|---|
| Qué se baja | Tres interruptores: **Mi ficha**, **Mi diario** y **Wiki**. En Wiki se tildan secciones enteras (Lugares sí, Bestiario no), con lo que ocupa cada una. Se puede no bajar nada de la wiki |
| Diario | Leerlo entero, escribir notas nuevas y **seguir capítulos que ya existen** |
| Dónde queda una nota nueva | En el capítulo de cuando se escribió, **privada** aunque ese capítulo esté compartido |
| El mismo texto cambió también en la web | **Se conservan los dos:** queda el de la web y debajo el escrito sin conexión, con una marca |
| Ficha | Leerla entera y cambiar valores, **inventario y habilidades**. Al reconectar se ve la lista de cambios y se confirma |
| Dados | Se tiran en el celular y **entran al registro con la etiqueta «Sin conexión»** y su hora real |
| Imágenes | Las de la ficha y el diario, achicadas. Las de la wiki, no |
| Cerrar sesión con cosas sin enviar | **Quedan guardadas para esa cuenta** hasta que vuelva a entrar |

## Cómo funciona

**Bajar.** En el menú de la cuenta, «Guardar para usar sin internet» abre una pantalla con los tres interruptores. Todo viene apagado. Quien ya tenía activada la opción de la T4 conserva sus páginas visitadas y ve la pantalla nueva la próxima vez que entre ahí.

**Usar.** Sin conexión, en vez de la lista de hoy se abre una versión chica de la app con cuatro partes: Ficha, Diario, Wiki y Dados. Arriba dice «Sin conexión» y cuántas cosas faltan enviar.

**Volver.** Cuando hay internet:

1. El diario se envía solo.
2. Las tiradas se envían solas.
3. Los cambios de ficha muestran la lista («Vida: −5», «Agregaste Cuerda») y se aplican al confirmar. Se puede sacar alguno de la lista.
4. Recién después se baja lo nuevo.

## Entregas

Cada una es un PR y se publica sola, en este orden.

### T6a. Elegir qué bajar, y leer ficha y diario

- **La app sin conexión.** Hoy es un HTML suelto con un script a mano (`public/sin-conexion.*`), y no alcanza para una ficha. Pasa a ser un programa chico aparte, compilado junto con la web, que usa las mismas fórmulas y dados (`src/engines`), y que el service worker guarda entero. Al publicar una versión nueva se reemplaza completa, nunca por mitades. **Es lo primero que se prueba:** si no abre después de una publicación, se replantea.
- **Tres rutas nuevas**, con la sesión de quien pregunta: copia de mi ficha, copia de mi diario y lista de páginas de una sección con su tamaño. Las páginas se bajan de a tandas.
- **Topes:** 1 000 páginas y 20 MB de texto; 30 MB de imágenes, achicadas a 1 000 píxeles. La pantalla muestra lo usado.
- **Vencimiento:** las copias para leer siguen venciendo a los 7 días sin comprobarse. Lo escrito y no enviado **no vence**.
- Una sección se baja con lo que la persona ve. Las que no ve no aparecen en la lista ni suman en el tamaño.
- Sin migración.

*Terminado cuando:* en modo avión se abren la ficha, un capítulo del diario y una página de una sección tildada; una sección sin tildar no está; y apagar un interruptor borra lo suyo.

### T6b. Escribir el diario

- Lo escrito va a una lista de envíos en el celular, con un identificador propio. **Repetir un envío no duplica nada.**
- Cada cambio de un párrafo lleva la versión que se vio. Si en la web es otra, se agrega un párrafo debajo con «Escrito sin conexión, 23/12 21:40».
- Un capítulo borrado mientras tanto: el texto va a uno nuevo y privado.
- Sin conexión se escribe texto, títulos y listas. Imágenes, tablas y menciones se ven pero no se editan.
- **Migración:** la función que recibe los envíos y la tabla que recuerda cuáles ya llegaron. Solo sobre el diario propio, con las reglas de hoy (`blocks_write_journal`).

*Terminado cuando:* se escribe sin conexión, se cierra y se abre el navegador, vuelve la conexión y el texto está una sola vez; con un choque, están los dos; y una nota en un capítulo compartido no la ve el compañero.

### T6c. Cambiar la ficha, el inventario y las habilidades

- **Los números se envían como diferencia, no como resultado.** Si el jugador perdió 5 de vida sin conexión y el GM le curó 3 en la web, queda −2, no lo último que se escribió. Los topes de la ficha se aplican al llegar.
- Los textos y las opciones comparan con lo que se vio. Si cambiaron en la web, la lista muestra los dos y el jugador elige.
- **Entra:** vida, maná, monedas, estados, entrenamientos, campos propios, agregar, editar, equipar, gastar y borrar objetos; usar habilidades, editarlas, agregarlas y borrarlas. **Descansar quedó afuera:** el plan lo pedía «si ya se podía hacer a mano», y en la web ese botón solo lo tiene el GM, en el combate en vivo.
- **Pide conexión:** enviar objetos a otro jugador, el catálogo del mundo, las mini-fichas, cambiar qué ven los demás y el combate en vivo. Dependen de otras personas o de cosas que el celular no conoce.
- Si algo ya no se puede aplicar porque el GM lo ocultó, lo archivó o lo borró, el mensaje es siempre el mismo: «No se pudo aplicar». No dice por qué.
- **Migración:** una función que recibe la lista y aplica cada cambio con las mismas reglas de las acciones de hoy, sin una segunda versión de esas reglas. En la auditoría queda «sin conexión».

*Terminado cuando:* un cambio de vida, un objeto nuevo y el uso de una habilidad hechos sin conexión llegan una sola vez, sumados a lo que el GM cambió mientras tanto; y un campo oculto en el medio no se delata.

### T6d. Dados

- Se tiran con el mismo motor de la app y el azar seguro del celular. Usan los valores de la ficha guardada, con los cambios hechos sin conexión.
- Al reconectar entran al registro con su hora real. La base comprueba que la fórmula sea válida, que cada dado esté dentro de sus caras y que la fecha no sea futura ni de hace más de 30 días.
- La etiqueta «Sin conexión» la pone la base, no el celular.
- **Lo que no se puede prometer:** alguien con conocimientos puede inventar un resultado. Por eso la etiqueta es obligatoria y la ven todos.
- **Migración:** la marca en `roll_log` y su función. Corrige DICE-05, que pedía que todas las tiradas salieran del servidor.
- **Cómo quedó:** se tira desde la parte «Dados» y desde la ficha (atributos, dados y las tiradas escritas en sus textos). No desde la wiki ni el diario: sus valores dependen de la página. Una tirada no se puede sacar de la lista antes de enviarla, para que nadie elija cuál contar. Se perdonan 5 minutos de reloj adelantado. Entra en la sesión de juego que había a esa hora, y no abre ninguna.

*Terminado cuando:* una tirada hecha en modo avión aparece una vez, con etiqueta y hora, y una con un resultado imposible se rechaza.

### T6e. Que no quede vacía ni triste

Pedido de Alejo el 2026-12-24, después de probarla en su celular. Todo lo anterior funciona; lo que falta es que haya algo para llevarse y que se vea bien. Tres partes, en este orden, cada una en su PR:

1. **Poder guardar la wiki.** *Programada (2026-12-24), en su PR, sin migración:* `src/lib/offline/wiki-sections.ts`; «Toda la wiki» incluye lo que se agregue después. Antes, «Usar sin internet» ofrecía solo las **carpetas** de arriba del árbol (`wikiSections` en `src/lib/wiki/sections.ts`, usado por `src/server/queries/offline.ts`). Una wiki armada con páginas que tienen subpáginas adentro no ofrecía nada, y así está armada la real.
   - Cada página de arriba con subpáginas también es una sección, y se cuenta y se baja ella misma: hoy se cuenta solo lo de adentro.
   - Las páginas sueltas de arriba van juntas en un renglón, y hay un «Toda la wiki» con su tamaño.
   - No cambiar `wikiSections` para el resto de la app sin mirar quién más la usa.
   - Sale del árbol que la persona ya ve. Una página visible dentro de algo oculto no puede nombrar ni insinuar lo que tiene arriba.
2. **Elegir si se baja con imágenes.** *Programada (2026-12-24), en su PR, sin migración:* la ficha arranca con imágenes, como hasta ahora, y la wiki sin; las del diario van siempre con él; si no entran todas, primero las de la ficha, después el diario y la wiki. Una llave «Con imágenes» para la ficha y otra para la wiki, con el tamaño a la vista antes de bajar. Antes la ficha las traía siempre y la wiki nunca. El tope sigue en 30 MB, sumando las dos.
3. **Que se vea como la app.** *Programada (2026-12-24), en su PR, sin migración; falta que Alejo mire las capturas de [docs/capturas/sin-conexion](capturas/sin-conexion/):* la copia de la ficha lleva la portada, las imágenes de objetos y habilidades y el tema (colores, letras y escena); la wiki y el diario usan el tema de una ficha guardada del mismo mundo y, si no hay ninguna, el de fábrica. Las letras van aunque no se guarden imágenes. Las fichas y los diarios ya guardados se vuelven a bajar una vez. Antes era un texto debajo de otro, con botones.
   - La ficha: portada, retrato, datos, barras de recursos, módulos en tarjetas, habilidades e inventario con su imagen, y los colores y las letras del tema del mundo.
   - El inicio: tarjetas con imagen para las fichas, el diario y las secciones guardadas, en lugar de una lista. Si no hay nada guardado, explica cómo guardar.
   - Seguir [DESIGN.md](DESIGN.md) y mostrarle a Alejo una captura en celular antes de terminar.
   - La app sin conexión sigue siendo liviana y aparte: se reusan estilos, no las pantallas de la web enteras.

*Terminado cuando:* en un mundo armado con páginas y sin carpetas, un jugador guarda la wiki con imágenes, pasa a modo avión y abre una página y su ficha, que se reconoce como la de la web en 375 px; y un e2e muestra que una página oculta no aparece ni suma en los tamaños.

## Privacidad

- **Lo no enviado queda en el celular después de cerrar sesión.** Es lo que se decidió. Al salir se avisa: «Quedan 2 cosas sin enviar guardadas en este celular», con la opción de borrarlas. Las copias para leer se borran igual que hoy.
- Si entra otra cuenta, no ve esas notas ni un aviso de que existen. Pero **no van cifradas**: quien sepa buscar en el navegador podría leerlas.
- Si la persona deja de tener acceso al mundo, lo no enviado se le muestra para copiarlo y nunca se borra solo.
- Si el navegador se queda sin espacio puede borrar todo. Se le pide que guarde estos datos como permanentes, pero la decisión es del navegador.

## Qué cambia de lo decidido antes

| Nº | Qué cambia | Recomendación |
|---|---|---|
| 1 | A-18 pasa de «leer y escribir el diario» a «usar la app del jugador sin conexión» | Sí, es lo que pide Tamara |
| 2 | La ficha y el diario enteros se pueden guardar en el celular, apagado por defecto | Sí |
| 3 | Lo no enviado queda en el celular después de cerrar sesión, sin cifrar | Sí, con el aviso al salir |
| 4 | Hay tiradas que no hizo el servidor, marcadas | Sí, con la etiqueta siempre visible |

La T6a usa los puntos 1 y 2; el 3 entra con la T6b y el 4, con la T6d. **Alejo tiene que confirmar el punto 4** antes de publicar la T6d: es la primera vez que entran al registro tiradas que no hizo el servidor.

## Riesgos

- **Es la tarea más grande de las cuatro.** T6c repite en el celular reglas que hoy viven en la base: ahí van a aparecer los errores. Los cálculos se comparten, y la base siempre tiene la última palabra.
- En iPhone el navegador borra datos más seguido. No es un objetivo (H-05: todos usan Android).

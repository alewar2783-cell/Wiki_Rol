# Guía Mazmorras 1 — Editor del GM (salas, pasillos, puertas, pines, pisos, generador y bloque)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo: que el GM dibuje **mazmorras vistas desde arriba** sobre una grilla de casillas, con salas y pasillos
> rectangulares, puertas, pines que dicen qué hay en cada sala, varios pisos unidos por escaleras y un generador que arma un
> piso al azar. Esta función se pidió el 2026-11-17 y no estaba en el ROADMAP original: se hace en **tres etapas** (editor
> del GM, estado por partida y vista para jugadores) y esta guía es la **etapa 1**. La spec y el plan están en
> `docs/superpowers/specs/2026-11-17-mazmorras-1-editor-design.md` y
> `docs/superpowers/plans/2026-11-17-mazmorras-1-editor.md`.
>
> En esta etapa **solo el GM** ve y edita mazmorras. A los jugadores no les llega ningún dato.
>
> **Mazmorras 1b** (2026-11-17, pedida tras probar la etapa 1): el generador también rellena las salas con
> descripciones, medidas, peligro, luz y pines al azar. Ver la sección «1b — Contenido y descripciones al azar».

## Qué hay

| Qué                                                                                                                            | Dónde                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Piezas puras** — tipos y listas cerradas, límites, geometría (superposición, bordes de puerta, paredes, resumen de pines)    | `src/lib/dungeons/types.ts`, `limits.ts`, `geometry.ts`                                                                                                                                  |
| **Esquemas** zod (mazmorra, piso, sala, puerta, pin, generador)                                                                | `src/lib/dungeons/schema.ts`, `generate-input.ts`                                                                                                                                        |
| **Generador con semilla** (función pura, sin azar global)                                                                      | `src/lib/dungeons/generator.ts`                                                                                                                                                          |
| **Lógica del editor** — gestos (dibujar, mover, estirar), qué hacer al soltar, borrador del formulario de pin                  | `src/lib/dungeons/editor.ts`, `pin-draft.ts`                                                                                                                                             |
| **Tablas y reglas de la base** — cinco tablas, superposición (`btree_gist`), disparadores, `replace_floor_content`, RLS del GM | `supabase/migrations/20261123120000_dungeons.sql`                                                                                                                                        |
| **Bloque `dungeon_embed` solo del GM**                                                                                         | `supabase/migrations/20261123120100_dungeon_embed_gm_only.sql`                                                                                                                           |
| **Consultas y acciones** del servidor (17 acciones del GM + `loadDungeonEmbed`)                                                | `src/server/queries/dungeons.ts`, `src/server/actions/dungeons.ts`                                                                                                                       |
| **Pantallas** — lista y mazmorra                                                                                               | `src/app/w/[worldSlug]/mazmorras/page.tsx`, `src/app/w/[worldSlug]/mazmorras/[dungeonId]/page.tsx`, `dungeon-card.tsx`, `new-dungeon-form.tsx`, `floor-tabs.tsx`, `empty-dungeon.tsx` |
| **Plano SVG** (vista pura `DungeonGridView`) y **ficha de sala**                                                               | `src/components/dungeons/dungeon-grid.tsx`, `room-sheet.tsx`, `pin-icons.tsx`                                                                                                           |
| **Modo edición** — pantalla, barra de herramientas, gestos, formularios                                                        | `dungeon-screen.tsx`, `tool-bar.tsx`, `use-room-drag.ts`, `use-door-pin-tools.ts`, `room-form.tsx`, `door-menu.tsx`, `pin-form.tsx`, `use-dungeon-run.ts`                               |
| **Ajustes** de pisos y de la mazmorra                                                                                          | `floor-settings.tsx`, `dungeon-settings.tsx`                                                                                                                                             |
| **Contenido al azar (1b)** — generador de contenido de una sala, tablas de frases y números con semilla                        | `src/lib/dungeons/room-content.ts`, `content-tables.ts`, `prng.ts`                                                                                                                       |
| **Base de 1b** — contenido en `replace_floor_content` y `replace_room_content`                                                 | `supabase/migrations/20261124120000_dungeon_generated_content.sql`                                                                                                                       |
| **Generar piso** (diálogo)                                                                                                     | `src/components/dungeons/generate-dialog.tsx`                                                                                                                                            |
| **Bloque «Mazmorra»** en páginas                                                                                               | `src/components/dungeons/dungeon-embed.tsx`, `src/components/editor/block-view.tsx`, `block-editor.tsx`, `src/lib/blocks/schema.ts`, `catalog.ts`                                        |
| **Entrada del menú** (solo GM)                                                                                                 | `src/components/shell/sidebar.tsx`, `app-shell.tsx`, `src/app/w/[worldSlug]/layout.tsx`                                                                                                  |
| **Textos**                                                                                                                     | `src/i18n/es.ts` (sección `dungeons`, `nav.dungeons` y `blocks.types.dungeon_embed`)                                                                                                     |
| **Datos de prueba y canario**                                                                                                  | `supabase/seed.sql` (final del archivo)                                                                                                                                                  |

Cómo se ve por dentro, en pocas palabras:

- Una **mazmorra** tiene de 1 a 20 **pisos**. Cada piso es una grilla de `cols × rows` casillas (de 1 a 60 por lado).
- Una **sala** es un rectángulo de casillas. Un **pasillo** es una sala de tipo «Pasillo». Dos salas del mismo piso nunca
  comparten una casilla.
- Una **puerta** vive en el **borde** entre dos casillas de dos salas distintas: normal, con llave o secreta.
- Un **pin** (enemigo, loot, trampa, acertijo, NPC, objeto, nota o escalera) cuelga de una sala, en una casilla exacta
  o «sin lugar fijo».
- Al tocar una sala se abre su **ficha**: tipo, peligro, luz, medidas, texto para leer en voz alta, descripción, notas
  del GM y la lista de pines con sus totales.

## Decisiones

Cada decisión dice **qué cuesta si estaba mal**. Las que cambian el significado de una columna también están en
[QUESTIONS](../QUESTIONS.md) (sección Z).

- **Solo el GM, y sin columnas de visibilidad.** Las cinco tablas se leen y escriben únicamente si el mundo está en
  `my_gm_world_ids()`. La visibilidad en cadena (como la de los mapas) llegará en la etapa 3, cuando haga falta.
  _Si estaba mal:_ la etapa 3 necesita una migración sobre tablas que ya tienen datos (es un costo aceptado a cambio de
  no cargar esta etapa con columnas que nadie usa todavía).
- **El plano es un `<svg>` propio, sin librerías nuevas.** Un contenedor con desplazamiento y botones «Acercar» y
  «Alejar» que cambian el tamaño de la casilla (de 16 a 48 px, de a 4). Tope de 60×60 casillas por piso.
  _Si estaba mal:_ si algún día hacen falta gestos de zoom con los dedos o grillas enormes, se reescribe el dibujo; el
  modelo de datos no cambia.
- **Puerta = borde de una casilla.** Se guarda como `(x, y, side)`: `n` es el borde de arriba de la casilla y `w` el
  borde izquierdo. Así cada borde tiene una sola forma de escribirse y no hay puertas duplicadas.
  _Si estaba mal:_ cambiar esa representación obliga a migrar las puertas existentes.
- **La posición de un pin es relativa a su sala** (`dx`, `dy` desde la esquina de arriba a la izquierda). Mover la sala
  no obliga a tocar sus pines. _Si estaba mal:_ si las salas dejan de ser rectángulos (otra etapa) hay que repensar qué
  quiere decir «dentro de la sala».
- **La base hace cumplir la geometría**, aunque el navegador mande otra cosa: sala dentro de la grilla, salas sin
  superponerse (una **restricción de exclusión** con la extensión `btree_gist`), puerta solo entre dos salas distintas,
  pin dentro de su sala y límites por conteo. _Si estaba mal:_ cuesta una extensión más y mensajes de error de la base
  que la app tiene que traducir; si algún día Supabase no ofreciera `btree_gist`, habría que cambiarla por un
  disparador que compare rectángulos.
- **Las columnas que atan una fila a su padre no se pueden cambiar** (`world_id` en las cinco tablas, y además
  `dungeon_id` de un piso, `floor_id` de una sala o puerta y `room_id` de un pin). Sin eso, mover una sala a otro piso
  esquivaba los límites y una escalera podía apuntar a otra mazmorra. _Si estaba mal:_ para pasar algo de un piso a otro
  hay que borrarlo y volver a crearlo.
- **Una escalera lleva a una página o a un piso, no a los dos.** El formulario hace que elegir uno quite el otro.
  _Si estaba mal:_ pedir las dos cosas obliga a separar las columnas de destino y cambiar el formulario.
- **El nombre de una sala puede ir vacío:** se muestra «Sala». Así dibujar una sala no pide escribir nada.
  _Si estaba mal:_ habrá listas con muchas «Sala» iguales; es un cambio trivial exigir el nombre.
- **El último piso no se puede borrar** («No podés borrar el único piso: agregá otro primero, o borrá la mazmorra»).
  Una mazmorra sin pisos quedaba en un callejón sin salida. _Si estaba mal:_ para vaciar una mazmorra hay que borrarla
  entera; la pantalla igual sabe mostrar una mazmorra sin pisos (por si se borra por otro camino).
- **Un gesto inválido no se manda al servidor.** Si al soltar la sala pisa a otra o se sale de la grilla, vuelve a su
  lugar con un aviso y no se hace ninguna llamada. _Si estaba mal:_ la regla vive dos veces (en el navegador y en la
  base); la base sigue siendo la que manda, así que lo peor que pasa es un aviso de más o de menos.
- **El generador es una función pura con semilla** y reemplaza el piso en **una sola operación atómica** en la base
  (`replace_floor_content`). La misma semilla da el mismo piso. _Si estaba mal:_ regenerar borra los textos y los pines
  del piso (el diálogo lo avisa); y «se colocaron N salas» cuenta solo las cámaras, porque los pasillos que las unen
  son salas de más.
- **Borrado definitivo con confirmación** (mazmorra: escribir el nombre; piso y sala con pines: confirmar). No hay
  papelera de mazmorras. _Si estaba mal:_ un borrado por error no se recupera con un botón.
- **Los pasillos pegados se ven unidos:** entre dos salas de tipo «Pasillo» que se tocan no se dibuja pared. _Si estaba
  mal:_ no hay forma de dibujar una pared entre dos pasillos; se resolvería con otra marca, no con otro modelo.
- **Las medidas de la sala son texto libre** («6 m»), sin escala. _Si estaba mal:_ no se puede calcular el área ni
  dibujar a escala; agregar escala es una etapa aparte.
- **Editar es solo de escritorio** (desde `md`, 768 px). Debajo de eso se ve el plano y se abren las fichas. Debajo de
  `lg` (1024 px) la ficha va debajo del plano en vez de al lado. _Si estaba mal:_ el GM no puede retocar una mazmorra
  desde el teléfono (igual que en mapas y niebla).
- **Con «Ver como…» el GM recibe 404** en la lista y en la mazmorra (más estricto que en las fichas), porque no hay nada
  de mazmorras que un jugador pueda ver. _Si estaba mal:_ para mirar una mazmorra hay que salir de «Ver como…».
- **El bloque «Mazmorra» guarda solo el `dungeon_id`**, y ese id **viaja a los jugadores con la página** (igual que el
  `map_id` del bloque de mapa); el nombre, los pisos, las salas, las puertas y los pines **no**. A un jugador el bloque
  le dice «Mazmorra no disponible». _Si estaba mal:_ un jugador podría ver el id (un uuid al azar, sin nombre); ocultarlo
  obligaría a quitar el bloque de la respuesta en el servidor.
- **El selector del bloque usa la lista que ya trae la página** (propiedad `dungeons`, como el de mapas) en vez de una
  acción nueva. Solo se carga cuando quien edita es el GM. _Si estaba mal:_ si hay cientos de mazmorras, esa lista
  pesaría en cada página que el GM abre.
- **El mensaje del disparador de bloques no cambió:** sigue diciendo «solo el GM puede poner audios, mapas e imágenes»
  aunque ahora también cubre mazmorras, porque tres archivos de pruebas más viejos lo comparan palabra por palabra.
  _Si estaba mal:_ un mensaje incompleto que solo ve alguien que escribe directo en la base (la app no lo muestra);
  cambiarlo obliga a tocar esas tres pruebas.

## 1b — Contenido y descripciones al azar

> Pedido el 2026-11-17 tras probar la etapa 1: «faltaría poder generar aleatoriamente contenido y descripciones de
> salas». La spec está en `docs/superpowers/specs/2026-11-17-mazmorras-1b-contenido-design.md`. Sigue siendo **solo del
> GM** y no empieza las etapas 2 y 3.

**Qué hace.** Dos cosas nuevas:

1. **Generar piso** puede rellenar cada sala (los pasillos también). Hay una casilla «Incluir contenido y descripciones
   de las salas» y viene marcada.
2. En la ficha de una sala, en modo edición, el botón **Generar contenido** rellena solo esa sala.

**Qué se genera en cada sala.** Lo hace `generateRoomContent` (`src/lib/dungeons/room-content.ts`). Es una función
pura: con la misma entrada da siempre el mismo resultado.

| Campo                       | Cómo sale                                                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Peligro y luz               | Según el tipo de sala, con pesos. La entrada y el descanso son seguros, el jefe es mortal; el resto varía.                     |
| Medidas                     | **1 casilla = 1,5 m.** Largo = lado mayor, ancho = lado menor («4,5 m»). Alto de 2,5 a 4 m (el jefe, de 5 a 8 m).              |
| Descripción (para el GM)    | 3 frases: qué es el lugar (y su tamaño), cómo es la luz y un detalle (olor, sonido, mobiliario).                               |
| Para leer en voz alta       | 1 o 2 frases con lo que los personajes perciben. Nunca nombra trampas ni secretos.                                             |
| Pines (etiqueta y notas)    | Según el tipo de sala, con tablas de enemigos, botín, trampas, acertijos, PNJ, objetos y notas. Ver abajo.                     |

Qué pines trae cada tipo de sala:

- **Entrada:** a veces una nota. Nunca enemigos.
- **Pasillo:** a veces una trampa (nunca en un pasillo seguro).
- **Cámara:** de 0 a 3 grupos de enemigos según el peligro (más peligro, más grupos y más fuertes). A veces botín,
  acertijo, objeto o PNJ.
- **Tesoro:** de 1 a 3 botines y a veces una trampa. Si el peligro es alto, también guardianes.
- **Jefe:** 1 jefe (cantidad 1), esbirros (de 2 a 4) y botín.
- **Descanso:** 1 o 2 objetos y a veces un PNJ.
- **Otra:** enemigos según el peligro, algún objeto y a veces botín o una nota.

Cada pin cae en una casilla distinta de la sala. Si no alcanzan las casillas, los que sobran quedan «sin lugar fijo».
Nunca se generan escaleras (enlazan pisos: las pone la persona). Una sala segura no trae enemigos ni trampas.

**Dónde están los textos.** En `src/lib/dungeons/content-tables.ts`: solo listas de frases y de pines, **sin lógica**.
Para sumar variedad, agregá una línea a la lista que quieras. Una prueba vigila que las frases no se repitan, que
terminen en punto, que quepan en los límites y que no hablen del alto del techo (el alto se sortea aparte).
La lógica está en `room-content.ts`. El generador de números al azar con semilla (`mulberry32`) se movió a
`src/lib/dungeons/prng.ts` y lo usan `generator.ts` y `room-content.ts`: **los pisos generados no cambiaron**
(una prueba con semillas conocidas lo vigila).

**Cómo se usa la semilla.** En un piso, cada sala usa una semilla propia que sale de la del piso y del número de la sala
(`roomSeed`). Así la misma semilla da el mismo piso **con el mismo contenido**. En una sala suelta, la acción sortea una
semilla al azar (sirve `Math.random` ahí).

**En la base** (migración `20261124120000_dungeon_generated_content.sql`):

- `replace_floor_content` mantiene su firma y acepta claves opcionales en cada sala: `danger`, `light`, `length_text`,
  `width_text`, `height_text`, `read_aloud`, `description` y `pins`. Con los datos de siempre se comporta igual que antes.
- `replace_room_content(p_room_id, p_content)` cambia el contenido de **una** sala y reemplaza sus pines, en una sola
  transacción. Un campo que no viene se queda como estaba; con `pins` ausente los pines no se tocan, y con `pins: []` se
  borran todos. Nunca toca el nombre, el tipo, las notas del GM ni el rectángulo.
- Las dos son `security invoker` y solo del GM. Un valor fuera de rango (peligro `x`, 41 pines, cantidad 0) lo rechazan
  las restricciones de las tablas (`23514`) y no se guarda nada.

**Decisiones de 1b** (qué cuesta si estaba mal):

- **Frases propias, sin IA de pago.** Es gratis y funciona sin internet. _Si estaba mal:_ las descripciones pueden sonar
  repetitivas; se amplían las listas (no hay que tocar la lógica).
- **1 casilla = 1,5 m, fija** (decisión mía, a revisar). _Si estaba mal:_ se cambia una constante (`METERS_PER_CELL`);
  no hay escala configurable por mazmorra (ver QUESTIONS, Z-06).
- **«Generar contenido» reemplaza sin deshacer.** Si la sala ya tiene pines, textos o medidas, pide confirmación. _Si
  estaba mal:_ no hay papelera de pines; lo reemplazado no vuelve.
- **«Generar piso» incluye el contenido por defecto**, pero se puede desmarcar la casilla para tener solo el esqueleto.
- **Los errores de «Generar contenido»** salen en el aviso de la barra de herramientas (el de siempre), no en la ficha.

## Qué probar a mano

Entrá como GM (`gm@wiki.local` en local; tu cuenta de Google en la web publicada). Para probar «como un jugador» hace
falta un jugador de verdad (`ana@wiki.local` o `bruno@wiki.local` en local, contraseña `wiki-local-1234`): «Ver como…»
no sirve, porque con él el GM también recibe 404. En una base recién reseteada ya existen la mazmorra «Cripta de
prueba» (dos pisos) y la del canario; en la web publicada empezás con la lista vacía.

### En escritorio (pantalla ancha, ratón)

1. **Crear una mazmorra.** En el menú lateral entrá a **Mazmorras** → «Nueva mazmorra» → poné un nombre (el tamaño del
   primer piso viene en 20 × 15 casillas) → «Crear mazmorra».
   _Debería:_ abrirse la pantalla de la mazmorra con una pestaña «Piso 1», un plano vacío con su cuadrícula, el texto
   «Este piso todavía no tiene salas.» y el botón «Editar». En la lista aparece la tarjeta con «1 piso · 0 salas».
2. **Dibujar salas.** «Editar» → herramienta **Sala** → arrastrá sobre el plano de una casilla a otra.
   _Debería:_ verse un rectángulo fantasma mientras arrastrás (de color de acento si entra, rojo si no) y, al soltar,
   quedar la sala con el nombre «Sala», tipo «Cámara» y peligro «Segura». La barra muestra «Guardando…» un instante.
   Recargá la página: la sala sigue ahí.
3. **Dibujar un pasillo.** Herramienta **Pasillo** → arrastrá un rectángulo largo y angosto, tocando una sala.
   _Debería:_ crearse una sala de tipo «Pasillo». Entre dos pasillos que se tocan no se dibuja pared; entre un pasillo y
   una cámara sí.
4. **Mover y estirar.** Herramienta **Seleccionar** → arrastrá una sala: se mueve (sin salirse de la grilla). Tocá una
   sala: aparece una manija en su esquina de abajo a la derecha; arrastrala para cambiarle el tamaño.
   _Debería:_ la sala quedarse en su casilla nueva y guardarse al soltar. Si tenía puertas que ya no separan dos salas
   (porque la moviste), esas puertas desaparecen. Si la achicás y un pin quedaba afuera, el pin pasa a «sin posición» y
   no se borra.
5. **Rechazo por superposición.** Arrastrá una sala encima de otra (o dibujá una nueva sobre una existente).
   _Debería:_ al soltar, la sala vuelve a su lugar y sale el aviso «Esa sala se superpone con otra.» en la barra de
   herramientas (se cierra con la cruz). No se crea ni se mueve nada, y el servidor ni se entera. Pegadas sí pueden estar.
6. **Ficha de la sala.** En modo edición, tocá una sala con **Seleccionar**.
   _Debería:_ abrirse el formulario «Editar sala» en el panel: nombre, tipo, peligro, luz, largo, ancho, alto, «Para leer
   en voz alta», descripción y notas del GM. Cada campo se guarda al salir de él (sin botón). Cambiar el peligro cambia
   el color de la sala en el plano: «Segura» es el color del panel y «Mortal» el más rojo. Si borrás el nombre queda «Sala».
7. **Puertas.** Herramienta **Puerta** → pasá el cursor por el borde entre dos salas pegadas.
   _Debería:_ resaltarse el borde solo si es válido (entre dos salas distintas); en un borde exterior o dentro de una
   misma sala no se resalta ni pasa nada al tocar. Al tocar un borde válido nace una puerta normal. Tocá la puerta de
   nuevo: se abre el menú «Puerta» con **Normal**, **Con llave** y **Secreta** y «Borrar puerta». La normal se dibuja
   como una marca, la de llave en rojo y la secreta punteada y apagada. No se duplica una puerta en el mismo borde.
8. **Pines.** Herramienta **Pin** → tocá una casilla dentro de una sala.
   _Debería:_ abrirse «Pin nuevo» con tipo (enemigo, loot, trampa, acertijo, NPC, objeto, nota, escalera), etiqueta,
   cantidad (1 a 999), notas y buscador de página destino. «Guardar pin» lo deja dibujado en esa casilla, con su ícono.
   Cantidad vacía o con decimales muestra «La cantidad tiene que ser un número entero de 1 a 999.»
9. **Escalera.** Creá un segundo piso (paso 12). Poné un pin de tipo **Escalera**.
   _Debería:_ aparecer el campo «Piso destino» (con los otros pisos y «Sin piso destino»); elegir un piso quita la página
   destino y al revés (lo avisa un texto). Si cambiás el tipo a otro, el piso destino se limpia solo. En modo edición,
   tocar la escalera abre su formulario (no navega); **fuera** del modo edición es un enlace «Escalera a Piso 2» que
   cambia de piso.
10. **Pin sin lugar fijo.** Con una sala tocada, en el panel de edición usá «Agregar sin lugar fijo».
    _Debería:_ la lista de la sala muestra el pin con «sin posición» y el plano **no** lo dibuja; igual cuenta en los totales.
11. **Totales de la ficha.** Salí del modo edición («Listo») y tocá una sala con varios pines.
    _Debería:_ la ficha mostrar «Contenido» agrupado por tipo, con el total de cada grupo (un pin de enemigo ×2 y otro ×1 dan
    «Total: 3») y un enlace a la página de cada pin que tenga una (con vista previa al pasar el ratón). Debajo del nombre de la sala en
    el plano hay una fila de íconos con los resúmenes. En modo edición, los nombres de los pines son texto (no enlaces)
    y hay un lápiz para editarlos.
12. **Pisos.** Con «Editar» activo, abrí el panel «Pisos»:
    - **Agregar piso:** nace con nombre «Piso 2» y te lleva a él (el modo edición sigue activo).
    - **Renombrar** y **cambiar tamaño** (ancho y alto): se guardan al salir del campo. Si achicás la grilla dejando una
      sala afuera, falla con el aviso «Ese cambio no es válido…» y no cambia nada.
    - **Subir piso** y **Bajar piso:** cambia el orden de las pestañas (en el borde no hace nada).
    - **Borrar piso:** pide confirmar («¿Borrar el piso … con sus N salas, puertas y pines? No se puede deshacer.») y te deja
      en otro piso.
    - **No podés borrar el único piso:** con un solo piso el botón «Borrar piso» está apagado y dice «Es el único piso:
      para sacarlo, agregá otro o borrá la mazmorra.»
13. **Generar un piso con semilla.** En modo edición, en el panel de al lado, botón **Generar piso** → «Cantidad de salas» 6 y «Semilla» 42 → «Generar».
    _Debería:_ si el piso ya tenía algo, avisar antes «Esto reemplaza todo el contenido de este piso: salas, puertas y
    pines.» Después aparecen salas («Sala 1», «Sala 2»…), pasillos que las unen y puertas donde un pasillo toca una sala;
    la primera sala es de tipo «Entrada» y la última «Jefe». El diálogo dice «Se colocaron 6 salas (más los pasillos que las unen). Semilla usada: 42».
    **Repetí con la misma semilla:** queda exactamente el mismo plano (mismas posiciones; los ids de las filas sí cambian).
    Con otra semilla, otro plano. «Al azar» llena una semilla cualquiera. En una grilla chica con muchas salas dice «Se colocaron
    1 de 30 salas…»; si no entra ninguna, «No entró ninguna sala: la grilla de este piso es muy chica.»
    Debajo de la semilla está la casilla «Incluir contenido y descripciones de las salas» (marcada por defecto): ver el paso 18.
14. **El bloque «Mazmorra».** En una página nueva escribí `/mazmorra`, elegí «Mazmorra» y después la mazmorra en el
    selector («Elige qué mazmorra mostrar»).
    _Debería:_ verse el nombre, el plano del **primer piso** en una caja de 360 px de alto con desplazamiento, y el botón
    «Abrir mazmorra» que lleva a la pantalla completa. Las escaleras del bloque no son enlaces. Sobrevive a recargar.
15. **Ajustes de la mazmorra.** En la pantalla de la mazmorra (modo edición), «Ajustes de la mazmorra»: cambiá el nombre y la descripción,
    asociá una página (se ve el enlace «Página: …» arriba) y quitala. «Borrar mazmorra» pide escribir el nombre; con un
    nombre distinto dice «El nombre no coincide.»; con el correcto borra todo y vuelve a la lista.
16. **Los jugadores no la ven.** Entrá como Ana.
    _Debería:_ no haber «Mazmorras» en el menú; `/w/eldoria/mazmorras` y la dirección de cualquier mazmorra mostrar
    «Página no encontrada» (404 de contenido; el estado HTTP puede ser 200 porque la pantalla se arma en streaming, igual
    que en mapas). En una página del GM con el bloque «Mazmorra» (revelada a su partida), Ana lee «Mazmorra no
    disponible», sin plano, sin nombre y sin botón. La opción «Mazmorra» del menú «/» no existe para jugadores.
17. **Canario.** En la base reseteada, la mazmorra «CANARIO-mazmorra» (con una sala, notas del GM y un pin que llevan ese
    texto) la abre el GM, pero a Ana y a Bruno ni su nombre, ni sus textos, ni su lista les llegan nunca.

18. **Piso generado con contenido (1b).** Generá un piso con la casilla «Incluir contenido y descripciones de las salas»
    marcada (por ejemplo 6 salas y semilla 42), salí de «Editar» y tocá cada sala.
    _Debería:_ cada ficha (también las de los pasillos) traer **descripción** de 3 frases, **texto para leer en voz alta**
    de 1 o 2 frases y medidas como «4,5 m». La sala de tipo «Jefe» trae un enemigo y botín; la «Entrada», a
    lo sumo una nota (nunca enemigos). En el plano se ven los íconos de los pines en cada sala. Con la misma semilla queda el mismo
    contenido. Leé varias descripciones: no deberían hablar de cosas que no encajan (por ejemplo, techos bajos).
19. **Piso generado sin contenido.** Repetí con la casilla desmarcada.
    _Debería:_ quedar solo el plano con salas, pasillos y puertas; las fichas sin descripción, sin texto para leer
    y sin pines (las medidas aparecen como «—»).
20. **Generar contenido en una sala.** En «Editar», elegí una sala. El botón **Generar contenido** está arriba del
    formulario «Editar sala».
    _Debería:_ con una sala vacía, rellenar peligro, luz, medidas, descripción, texto para leer y pines **sin
    preguntar**; el nombre, el tipo, las notas del GM y el tamaño no cambian. Con una sala que ya tiene algo (escribí
    una descripción o agregá un pin), preguntar «Esto reemplaza la descripción, el texto para leer, las medidas, el
    peligro, la luz y los pines de esta sala. ¿Seguir?». Si cancelás, nada cambia; si aceptás, se reemplaza todo, la
    sala sigue elegida y el botón queda desactivado mientras trabaja. Cada vez sale un contenido distinto.

### En el móvil (pantalla angosta, tacto)

1. **Menú.** Como GM, abrí el menú lateral (botón de menú): la entrada **Mazmorras** está y lleva a la lista. Como
   jugador no está.
2. **Solo lectura.** Abrí una mazmorra (por ejemplo «Cripta de prueba»).
   _Debería:_ verse el nombre, las pestañas de pisos y el plano, y **no** aparecer el botón «Editar» (solo existe desde 768 px).
   Si estabas editando y achicás la ventana por debajo de eso, el modo edición se apaga solo.
3. **Mirar el plano.** El plano se desplaza con el dedo dentro de su caja (alto máximo del 70 % de la pantalla).
   _Debería:_ poder recorrerlo sin mover la página entera.
4. **Zoom.** Botones **Alejar** (−) y **Acercar** (+).
   _Debería:_ cambiar el tamaño de la casilla de a 4 px, entre 16 y 48, y el texto «Zoom: N px por casilla» seguir el
   valor; cada botón se apaga al llegar a su tope. (No hay zoom con dos dedos: es la página la que se agranda, no el plano.)
5. **Ficha de la sala.** Tocá una sala.
   _Debería:_ abrirse la ficha **debajo del plano** (no al lado), con sus textos, medidas y la lista de pines con totales.
   Tocar un pin selecciona su sala. Tocar una escalera cambia de piso.
6. **Pisos.** Las pestañas de pisos cambian de piso (`?piso=…` en la dirección) y marcan el actual.
7. **Bloque en una página.** Abrí una página con el bloque «Mazmorra».
   _Debería:_ verse el plano en una caja de 360 px con desplazamiento y el botón «Abrir mazmorra»; el resto de la
   página no se desordena.
8. **Jugador.** Entrá como Ana desde el teléfono: sin entrada en el menú, 404 en la dirección y «Mazmorra no disponible»
   en el bloque.
9. **Tableta.** Entre 768 y 1023 px sí aparece «Editar», pero la ficha va debajo del plano (el panel lateral solo es
   «al costado» desde 1024 px). Dibujar con el dedo no está pensado ni probado: es una herramienta de escritorio.

## Pruebas

- **Vitest** (`pnpm test`, o un archivo: `pnpm exec vitest run src/lib/dungeons`): geometría (superposición, sala dentro
  de la grilla, borde canónico de una puerta, validez de una puerta, qué paredes se dibujan, resumen de pines), esquemas
  zod, generador (misma semilla = mismo piso; ningún plano con superposición ni puertas inválidas con 200 semillas;
  todo alcanzable por puertas; grillas chicas y topes), lógica del editor (arrastrar, mover, estirar, qué hacer al soltar,
  borde de puerta, borrador del pin), acciones del servidor (con mocks: jugador, sin mundo, «Ver como…», GM, 0 filas, errores
  de la base, no borrar el último piso; y, en 1b, `generateFloorContent` con y sin contenido y `generateRoomContent` con semilla pedida o sorteada) y las vistas puras `*View` con `renderToStaticMarkup` (plano, ficha, barra, menú
  de puerta, formulario de pin, diálogo del generador, botón «Generar contenido», bloque). En 1b se suman `prng.test.ts` (y la huella
  que prueba que los pisos no cambiaron), `content-tables.test.ts` (calidad de las tablas) y `room-content.test.ts`
  (300 semillas × todos los tipos de sala × tamaños 1×1, 2×2, 6×5 y 1×12: valores cerrados, hasta 40 pines, cantidades de 1 a
  999, pines dentro de la sala y sin repetir casilla, textos de hasta 4000, medidas «N m» o «N,5 m», el jefe siempre con enemigo
  y la entrada nunca). Los archivos están al lado del código (`*.test.ts` y `*.test.tsx`).
- **pgTAP** (`pnpm db:test`, o `pnpm exec supabase test db supabase/tests/dungeons.test.sql`):
  - `dungeons.test.sql` (98 pruebas): el GM lee y escribe; un jugador y alguien de afuera no leen ni escriben nada
    (`42501` al insertar, 0 filas al leer, actualizar o borrar); `anon` no entra; cada regla de la base (superposición
    `23P01`, fuera de la grilla, puerta inválida, limpieza de puertas al mover o borrar una sala, pin fuera de la sala,
    escalera a otra mazmorra, los cuatro límites, achicar la grilla, columnas inmutables) y `replace_floor_content`
    (reemplaza todo o nada; un jugador no puede).
  - `dungeon_generated_content.test.sql` (59 pruebas, 1b): `replace_floor_content` con las claves nuevas (peligro, luz,
    medidas, textos y pines) y sin ellas (se comporta como antes), valores inválidos que no cambian nada (peligro `x`,
    41 pines, cantidad 0 o 1000, pin fuera de la sala, `dx` sin `dy`), `replace_room_content` (reemplaza los pines, no
    toca nombre, tipo, notas ni rectángulo; claves ausentes; 40 pines pasan y 41 no) y permisos (Ana, Bruno, un anónimo,
    una sala ajena o inexistente: `42501`).
  - `dungeon_embed_blocks.test.sql` (11 pruebas): un jugador no inserta, convierte ni cambia el `dungeon_id` de un bloque
    `dungeon_embed`; sí puede insertar un párrafo y editar sin tocar el id; el deshacer de un bloque idéntico funciona; el GM
    y el servidor sí insertan.
- **e2e** (`pnpm e2e e2e/dungeons.spec.ts`, 8 pruebas contra la app real): (a) el GM dibuja dos salas pegadas, pone una puerta y un
  pin de enemigo ×3 enlazado a una página, y ve el total en la ficha; (b) agrega un piso, una escalera y al tocarla cambia
  de piso; (c) genera con semilla 42 y 6 salas, y repetir deja el mismo número de salas; (d) arrastrar una sala sobre otra la
  devuelve con el aviso; (e) Ana no tiene la entrada y recibe «Página no encontrada» en la lista, en «Cripta de prueba»
  y en la del canario; (f) el bloque muestra el plano al GM y «Mazmorra no disponible» a Ana; (g) generar un piso con contenido
  deja descripción, texto para leer y medidas en cada ficha, enemigos en la sala del jefe, y sin la casilla las fichas quedan
  vacías; (h) «Generar contenido» en una sala de jefe la rellena sin preguntar, pide confirmación si ya tenía algo (cancelar
  no cambia nada y aceptar reemplaza texto y pines propios). Cada prueba crea su propia mazmorra y la borra al final.
- **Canario** (`pnpm e2e e2e/canary.spec.ts`): la mazmorra `CANARIO-mazmorra` (ids `e1d00000-0000-4000-8000-000000000d90…d95`; su
  nombre, el nombre de una sala, las notas del GM y la etiqueta de un pin llevan ese texto) nunca llega a Ana ni a
  Bruno, ni por la red ni en el HTML, y las dos direcciones dan «Página no encontrada»; el GM sí la abre (control: el
  detector funciona). La «Cripta de prueba» usa los ids `…d80…d8f`.
- **Cómo correrlo todo:** `pnpm check` (lint, tipos y Vitest), `pnpm db:test` (pgTAP) y `pnpm e2e` (hace falta la base
  local con el seed). En local el canario completo puede fallar por datos sucios de otras pruebas (por ejemplo el conteo
  del bestiario); la referencia es el CI sobre una base limpia.

## Lo que queda para más adelante

**Las otras dos etapas**

- **Etapa 2, estado por partida:** salas visitadas, pines resueltos (un enemigo derrotado, un cofre abierto, una puerta
  forzada) **por partida**, para que el mismo mapa sirva en dos grupos. Pide una tabla nueva de estado por partida y
  decidir qué pasa con el estado al regenerar un piso.
- **Etapa 3, vista para jugadores:** que los jugadores vean la mazmorra con **revelado** (salas, puertas y pines que el
  GM descubre) y **visibilidad** en cadena como en mapas (mazmorra ← piso ← sala ← pin), con el enmascarado de los
  enlaces a páginas ocultas. Hoy hay que agregar las columnas de visibilidad con una migración y abrir la lectura a
  jugadores sin romper el canario; el bloque «Mazmorra» y la entrada del menú dejarían de ser solo del GM.

**Ideas fuera de esta etapa** (ya acordadas como fuera de alcance)

- **De 1b, fuera de esta mejora:** IA de pago, que el contenido dependa de un «nivel» o de monstruos reales de un bestiario
  de la wiki, escala configurable de metros por casilla, volver a generar solo los pines, deshacer la generación y generar
  nombres de sala.
- Salas con forma libre (en L, en T), escala automática de las medidas, imagen de fondo bajo la grilla, exportar la
  mazmorra como imagen, copiar o duplicar mazmorras y pisos, y **editar desde el móvil**.

**Detalles menores que quedaron anotados** (mejoras chicas, ninguna rompe nada)

- **Teclado:** en modo edición cada pin y cada puerta es una parada de tabulación (hasta 40 pines × 200 salas, ruidoso), no
  hay forma de crear una puerta o un pin sobre una casilla con el teclado, no se puede elegir una sala con el teclado en
  modo edición, y los pines (fuera del modo edición) marcan un `<g>` clicable sin rol ni tabulación.
- **Borrar:** la zona de la herramienta «Borrar» sobre las puertas es de unos 12 px y puede borrar una puerta cuando se
  apuntaba a la sala; borrar un pin o una puerta no pide confirmación.
- **Formularios:** el formulario de pin pierde lo escrito si se toca otra casilla con la herramienta Pin sin guardar; el
  error de guardado sale en la barra y no dentro del formulario; el aviso al estirar una sala más allá del borde dice
  «se superpone» aunque el motivo sea el borde; la barra comparte un solo estado «guardando» con el diálogo del generador.
- **Generador:** el diálogo no maneja el foco ni `Esc`; el resultado queda en pantalla aunque después se edite a mano; con
  una sola cámara dice «(más los pasillos…)» aunque no haya; no hay prueba de que dos pasillos nunca tengan puerta, ni de
  que el reintento de topes (reducir un 20 %) se ejecute.
- **Base:** quedan carreras raras que necesitan dos GM editando a la vez (mover una sala mientras se achica el piso, o
  poner una puerta mientras se mueve una sala); el mensaje del disparador de bloques sigue hablando solo de «audios, mapas
  e imágenes»; el bloque tiene un `key` repetido en un efecto de `dungeon-embed.tsx`.
- **Pantallas:** un pantallazo de «no encontrada» sale con estado HTTP 200 (pasa igual en mapas y fichas); al borrar una
  mazmorra la lista puede mostrarla hasta recargar; `Map.groupBy` pide un navegador reciente; el rendimiento de un piso
  con 200 salas y 40 pines por sala no se midió.
- **Pruebas:** el e2e cubre dibujar, mover y la puerta, pero no estirar con la manija, el cambio de tipo de puerta ni la
  herramienta «Borrar» (esos gestos solo tienen las pruebas puras y los pasos manuales de esta guía); tampoco hay una
  prueba de que una pared compartida entre dos cámaras se dibuje una sola vez.

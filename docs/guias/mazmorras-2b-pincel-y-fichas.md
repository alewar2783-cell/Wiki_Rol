# Guía Mazmorras 2b — Pincel de niebla y fichas de jugadores (GM)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo: que el GM **muestre o tape zonas** del plano pintando con un pincel y que **acomode a los jugadores** en el
> plano con una ficha cada uno, todo desde la pantalla «Dirigir». Pedido el 2026-11-22: «debe ser sencillo para el
> master ocultar salas, pintar niebla o mostrar partes, y acomodar a los jugadores en el mapa». Esta es la **etapa 2b**
> (segundo PR de tres, después de la [etapa 2a](mazmorras-2a-estado-y-dirigir.md)). La spec está en
> `docs/superpowers/specs/2026-11-21-mazmorras-2-3-partida-y-jugadores-design.md` y el plan en
> `docs/superpowers/plans/2026-11-22-mazmorras-2b-pincel-y-fichas.md`; el plan **corrige** dos cosas de la spec (la niebla
> es de tres estados y no un bit, y aparecen las fichas de jugadores).
>
> En esta etapa **los jugadores todavía no ven nada**. Las tablas nuevas son solo del GM. Lo que Ana y Bruno reciben no
> cambió: siguen con 404 en las pantallas de mazmorras. La vista para jugadores es la **etapa 3**.
>
> **Los mapas no se tocaron.** Nada de esta etapa modifica `maps`, `map_fog` ni `map_fog_events`. Solo se agregaron
> tablas y una función propias de mazmorras.

## Qué hay

| Qué                                                                                                                                                  | Dónde                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Tablas nuevas** `dungeon_fog` (niebla pintada por partida y piso) y `dungeon_tokens` (fichas); **función** `dungeon_move_token`; avisos del tiempo real | `supabase/migrations/20261127120000_dungeon_fog_tokens.sql`                                                                                            |
| **Niebla, pura** — pintar (pincel o rectángulo), `visibleGrid` (la **única** definición de «visible»), historial de deshacer, edición con cola de guardado | `src/lib/dungeons/fog.ts`, `fog-history.ts`, `fog-edit.ts`, `fog-gesture.ts`, `fog-view.ts`                                                              |
| **Fichas, puras** — tipo, color por orden, primera casilla libre, qué hace cada toque, filas del panel                                                | `src/lib/dungeons/tokens.ts`, `token-plan.ts`, `token-view.ts`                                                                                          |
| **Tipos y esquemas** — `PlayState` gana `fog` y `tokens`; zod de las acciones nuevas                                                                  | `src/lib/dungeons/play-types.ts`, `play-schema.ts`, `play-view.ts`, `play-optimistic.ts`                                                                |
| **Consultas** — `getPlayState` trae también `fog` y `tokens`; `getPlaythroughRoster` (jugadores activos de la partida, con el nombre del personaje)   | `src/server/queries/dungeon-play.ts`                                                                                                                   |
| **Acciones del GM** — `saveDungeonFog`, `clearDungeonFog`, `addToken`, `moveToken`, `removeToken`                                                     | `src/server/actions/dungeon-tokens.ts` (las ayudas comunes con la 2a están en `dungeon-play-core.ts`)                                                  |
| **Pantalla «Dirigir»** — herramientas **Pincel** y **Jugadores**, fila del pincel, panel de jugadores, capa de niebla y fichas sobre el plano           | `src/components/dungeons/`: `fog-toolbar.tsx`, `fog-layer-marks.tsx`, `token-marks.tsx`, `token-panel.tsx`, `direct-tools.tsx`, `use-fog-paint.ts`, `use-token-drag.ts`, `use-token-run.ts`, `use-direct-mode.ts` |
| **Textos**                                                                                                                                            | `src/i18n/es.ts` (`dungeons.play.paint`, `dungeons.play.players`, `dungeons.play.tools`, `dungeons.play.toolHints`)                                      |
| **Datos de prueba**                                                                                                                                   | `supabase/seed.sql` (final del archivo: «Mazmorras, etapa 2b»)                                                                                          |
| **Pruebas**                                                                                                                                           | Vitest junto al código; pgTAP `supabase/tests/dungeon_fog_tokens.test.sql`; e2e `e2e/dungeons-fog.spec.ts`                                              |

## Cómo se usa (paso a paso para el GM)

Hace falta una **partida en curso** (barra de arriba) y estar en una pantalla grande: en el móvil «Dirigir» solo muestra.
Menú → **Mazmorras** → una mazmorra → botón **Dirigir**. La barra de herramientas pasa a ser: **Revelar salas · Pincel ·
Puertas · Pines · Jugadores · Grupo**; debajo, una frase explica la herramienta elegida.

### Cómo ve el GM lo que ven los jugadores

El GM sigue viendo **todo** el plano. Encima se marca qué ve el grupo:

- Las casillas que los jugadores **no ven** llevan un **rayado tenue**.
- Las casillas **mostradas con el pincel** llevan un borde continuo y un tinte de acento.
- Las casillas **tapadas con el pincel** llevan un borde punteado y un tinte de peligro (se distinguen también sin color).
- Con el Pincel elegido, una leyenda de una línea lo explica.

Esto reemplaza el rayado «sala no revelada» de la 2a: ahora sale de la misma cuenta que usará la etapa 3 (`visibleGrid`).

### 1. Mostrar una zona (pincel)

1. Elegí **Pincel**. Aparece una fila con **Mostrar / Tapar**, el tamaño **1 · 2 · 3**, la forma **Pincel / Rectángulo**,
   **Deshacer** y **Borrar pincel**.
2. Dejá **Mostrar** y **arrastrá sobre el plano**: lo que pintás se ve al instante y se guarda **al soltar** (un trazo =
   un guardado). Tamaño 1 pinta una casilla; 2 pinta un cuadrado de 2 × 2 (la casilla apuntada queda arriba a la
   izquierda); 3 pinta 3 × 3 centrado en la casilla.
3. Con **Rectángulo** arrastrás de una esquina a la opuesta, en cualquier dirección, y se rellena todo el rectángulo (el
   tamaño no cuenta; mientras arrastrás se ve un contorno de vista previa).
4. Con la herramienta Pincel el plano **no se desplaza** al arrastrar: el gesto pinta.

### 2. Tapar una zona, también en una sala revelada

1. Con el Pincel elegido, tocá **Tapar** y arrastrá. Las casillas tapadas **dejan de verse** para los jugadores **aunque la
   sala esté revelada**. Sirve para esconder un rincón de una sala grande sin ocultar la sala entera.
2. «Mostrar» hace lo contrario: deja ver una zona de una sala **que sigue oculta** (por ejemplo, un pedazo de pasillo sin
   revelar la sala vecina).
3. Lo pintado **no cambia** si después revelás u ocultás la sala: el pincel manda sobre la sala, en las casillas que pintaste.

### 3. Deshacer y borrar

- **Deshacer** vuelve al trazo anterior (hasta 20 pasos; **no sobrevive a recargar la página**). Está siempre en la fila del pincel; queda apagado si no hay nada que deshacer.
- **Borrar pincel** (con confirmación) borra **todo** lo pintado de este piso en la partida en curso. Las salas reveladas u
  ocultas no cambian.
- **Ocultar piso** (panel «Piso») oculta todas las salas, devuelve las puertas a su estado de fábrica **y también borra
  el pincel** de ese piso. **No se puede deshacer.** «Revelar piso» solo toca las salas y no cambia lo pintado.

### 4. Poner y mover jugadores (fichas)

1. Elegí **Jugadores**. En el panel lateral aparece la lista de los jugadores activos de la partida (el nombre es el del
   personaje), cada uno con su color y un texto: «sin ficha», «en el plano» o «en el piso X».
2. **Poner**: crea la ficha del jugador en la primera casilla libre de la sala del grupo (o de la primera sala). También
   podés **elegir un jugador** en la lista y **tocar una casilla** del plano: su ficha aparece ahí (o se mueve ahí si ya
   tenía una). **Traer** hace lo mismo con una ficha que está en otro piso de la mazmorra.
3. **Arrastrá** una ficha a otra casilla para moverla. Soltarla fuera del plano o en la misma casilla no hace nada.
4. **«Revelar al entrar»** (el mismo interruptor que usa la ficha del grupo): si está marcado, **mover una ficha ya puesta**
   a una casilla de una sala **revela esa sala y la marca como visitada**, en una sola operación. Una ficha **nueva**
   (con Poner o tocando una casilla) no revela nada. Con el interruptor apagado la ficha llega y la sala sigue como estaba.
5. **Poner a todos** pone juntos, cerca de la sala del grupo, a los jugadores que todavía no tienen ficha.
6. **Quitar** saca la ficha del plano (el jugador queda «sin ficha»; no se borra nada más).
7. Dos fichas en la misma casilla se **reparten alrededor** de la casilla para que se vean las dos.

La ficha del grupo (herramienta **Grupo**) sigue igual que en la 2a: es otra cosa, una sola por mazmorra.

## Cómo se ve por dentro

- **`dungeon_fog`**: una fila por (partida, piso). `cols` y `rows` (iguales a las del piso) y `cells`, un texto de
  `cols × rows` símbolos, **fila mayor primero** (la casilla `(col, row)` es el índice `row * cols + col`):
  - `0` = sin pincelar (**sigue a su sala**: se ve si la sala está revelada),
  - `1` = **mostrada** a la fuerza,
  - `2` = **tapada** a la fuerza.
  Sin fila = todo `0`. Un guardado con todo `0` **borra la fila**.
- **Regla de «visible»** (una sola definición, `visibleGrid` en `fog.ts`; la etapa 3 la reproduce en SQL y se prueban con los
  mismos casos): una casilla se ve si `cells[i] = '1'` **o** (`cells[i] = '0'` **y** está dentro de una sala con
  `revealed = true`). Una casilla `2` nunca se ve; una casilla de pasillo sin sala solo se ve si está en `1`.
- **`dungeon_tokens`**: una ficha por fila, con `participation_id` (nulo = ficha suelta, por ejemplo un monstruo; el
  seed la usa en la mazmorra del canario), `label` (1 a 40 caracteres), `floor_id`, `col`, `row`. Tope de **40 por
  (partida, mazmorra)**. Un disparador exige que la casilla caiga **dentro del piso**.
- **`dungeon_move_token(ficha, piso, col, row, revelar)`** (`security invoker`) mueve la ficha (y la pasa de piso, dentro
  de la misma mazmorra) y, si se pide, revela y marca visitada la sala de la casilla de llegada, **todo en una
  operación**; si la casilla está fuera del piso falla y no se revela nada.
- Los **avisos** `dungeon_events` de la 2a también salen de estas dos tablas (mismo disparador, sin datos).
- Cada trazo del pincel es **un** `saveDungeonFog`. Los guardados van en **cola**: nunca viajan dos a la vez por piso; si uno
  falla se vuelve a lo último que el servidor aceptó, sale el aviso (`data-dungeon-error`) y la pantalla se relee.

## Decisiones

Cada decisión dice **qué cuesta si estaba mal**. Las que cambian el significado de una columna también están en
[QUESTIONS](../QUESTIONS.md) (sección Z, de Z-41 en adelante).

- **La niebla pintada tiene tres estados por casilla (0 · 1 · 2), no un bit.** La spec decía «unión de bits»; con eso no se
  podía **tapar una casilla de una sala revelada**, que es justo lo que pidió el GM. Con tres estados `0` sigue a su
  sala, y no hay que tocar ni reescribir lo de la 2a. _Si estaba mal:_ pasar a otro formato es migrar el texto de cada
  piso (un `translate` sencillo); la etapa 3 depende de la definición de «visible», que está en un solo lugar.
- **Una ficha por participación y por partida, en TODA la partida (no por mazmorra).** `unique (playthrough_id,
  participation_id)`. Es simple y evita jugadores en dos lugares a la vez. _Si estaba mal:_ **cuesta** que un jugador no
  puede tener ficha en dos mazmorras de la misma partida a la vez. Si Lyra ya tiene su ficha en la «Cripta» y el GM abre
  otra mazmorra con la misma partida, su fila dice «sin ficha» (la lista solo ve esta mazmorra) y **Poner** falla con el
  aviso «Ese jugador ya tiene una ficha en el plano.», sin decir dónde está. El GM tiene que **volver a la mazmorra donde
  está y quitarla** antes de ponerla en la nueva. Arreglarlo bien es una mejora aparte (borrar y recrear al poner desde
  otra mazmorra, o decir en qué mazmorra está); está en «Menores diferidos».
- **Redimensionar un piso (ancho o alto) borra su niebla pintada en TODAS las partidas** y las fichas que quedan fuera de
  la grilla nueva. Un disparador lo hace en la base: la niebla ya no cuadra con la grilla. **Hoy el editor no lo avisa** (ver
  «Menores diferidos»): quien cambia el ancho o alto de un piso en modo Editar pierde, sin aviso, el pincel de todas las
  partidas sobre ese piso. Las fichas que siguen dentro de la grilla se quedan donde estaban. _Si estaba mal:_ el GM
  pierde lo pintado de partidas en curso; copiar la niebla a la grilla nueva tendría que decidir qué hacer con cada casilla.
  Es la misma regla de siempre para los mapas (M-23: cambiar el tamaño borra la niebla).
- **«Ocultar piso» borra también el pincel del piso y no se deshace.** Así «ocultar todo» oculta de verdad (si quedara un
  pincel «mostrado», el piso no estaría oculto). Se borra **solo si las salas se ocultaron bien**. Lo dice la nota del
  panel. _Si estaba mal:_ el GM puede perder un pincel trabajoso de un golpe; un «Deshacer» de ese botón costaría guardar
  la niebla anterior.
- **El rayado del plano del GM es más cargado que en la 2a.** Antes se rayaban solo las salas ocultas; ahora se rayan
  **todas las casillas que los jugadores no ven** (incluidos los pasillos y el exterior de las salas), y eso es casi todo el
  plano en un piso poco revelado. Cuesta ruido visual; se compensa con la leyenda y con el borde de lo pintado. _Si estaba
  mal:_ se baja la opacidad del patrón en un solo lugar (`HatchPattern`).
- **Una sola herramienta Pincel con modo Mostrar / Tapar, y no dos.** Menos botones y el modo se ve siempre. El tamaño
  (1·2·3) y la forma (pincel o rectángulo) están a la vista, sin menús. _Si estaba mal:_ falta el **relleno** (cubo de
  pintura), que la spec de la 2b listaba entre las herramientas posibles.
- **Cambios optimistas con cola y vuelta atrás** (igual que la 2a): lo pintado o movido se ve al instante; si el servidor
  lo rechaza, vuelve atrás con aviso. Mientras una ficha tiene algo en vuelo, los toques nuevos sobre **esa** ficha se
  ignoran; una ficha recién puesta no se puede mover ni quitar hasta que llegue su id real. _Si estaba mal:_ con conexión
  lenta un toque puede parecer que «no hizo nada».
- **«Revelar al entrar» revela al mover una ficha ya puesta, no al ponerla.** Poner una ficha nueva no es «entrar». _Si
  estaba mal:_ el GM que pone un jugador dentro de una sala oculta tiene que revelarla con su herramienta.
- **Las fichas de los jugadores se ven siempre en «Dirigir»; arrastrarlas hace falta la herramienta Jugadores.** Con otra
  herramienta no se arrastran por accidente. _Si estaba mal:_ es un cambio de pantalla.
- **En el móvil, Dirigir solo muestra** (la niebla y las fichas se dibujan, sin herramientas). _Si estaba mal:_ habría que
  diseñar gestos táctiles; ver 2a.
- **Los colores de las fichas salen de 8 tokens del tema, estables por orden** en la lista de jugadores (dan la vuelta
  tras el octavo). _Si estaba mal:_ dos jugadores pueden compartir color si son más de ocho; el nombre y las iniciales
  siguen distinguiéndolos.
- **Las acciones usan siempre el tamaño real del piso, leído de la base** (nunca el del navegador): `saveDungeonFog`
  rechaza un texto de otro largo, con símbolos raros o de un piso de otro mundo, y una ficha fuera del piso. _Si estaba
  mal:_ nada visible; es una defensa.

## Qué probar a mano

Entrá como GM (`gm@wiki.local`, contraseña `wiki-local-1234`, en local). Hace falta una **partida en curso**: en la barra
de arriba, «Partida en curso» → «La guerra del norte · Los Lobos». En una base cargada con el seed existe la «Cripta de
prueba» con niebla y fichas de ejemplo.

1. **Ver el ejemplo del seed.** Mazmorras → «Cripta de prueba» → **Dirigir**.
   _Debería:_ en la planta baja se ven dos fichas con iniciales, «L» (Lyra) en la Entrada y «T» (Tork) en el Pasillo; un
   cuadrado con borde punteado dentro de la Entrada (tapado, aunque la sala esté revelada) y un rectángulo con borde
   continuo dentro de la Sala de los sarcófagos (mostrado, aunque la sala siga oculta, rayada alrededor). El **Subsuelo**
   no tiene niebla ni fichas.
2. **Pintar y deshacer.** Elegí **Pincel**, **Mostrar**, tamaño 1 y arrastrá por una zona vacía.
   _Debería:_ pintarse un borde con tinte a medida que arrastrás y quedar al soltar. **Deshacer** lo saca. Recargá la
   página: lo que quedó pintado sigue ahí; el historial de deshacer no.
3. **Tamaños y rectángulo.** Probá tamaño 2 y 3 (toque en el medio del plano) y **Rectángulo** (arrastrá de esquina a
   esquina, también hacia arriba y a la izquierda).
   _Debería:_ el 2 pinta 2 × 2; el 3, 3 × 3 centrado; el rectángulo rellena todo lo abarcado y, con él, el tamaño queda deshabilitado.
4. **Tapar sobre una sala revelada.** Con la sala revelada, elegí **Tapar** y pasá por encima de una parte.
   _Debería:_ esas casillas quedar con rayado y borde punteado aunque la sala siga con su borde de «revelada».
5. **Borrar pincel.** Tocá **Borrar pincel** y cancelá el diálogo: no pasa nada. Tocalo y aceptá: desaparece todo el pincel
   del piso y las salas siguen como estaban.
6. **Ocultar piso.** Con algo pintado, «Ocultar piso».
   _Debería:_ ocultar las salas y **borrar también** lo pintado; **Deshacer** queda deshabilitado. Recargar no lo trae de vuelta.
7. **Poner una ficha.** Elegí **Jugadores**, en la lista tocá **Poner** en un jugador.
   _Debería:_ aparecer su ficha en una sala; su fila pasar a «en el plano» y el botón **Poner** cambiar por **Quitar**.
8. **Arrastrar con y sin «Revelar al entrar».** Con el interruptor **apagado**, arrastrá la ficha a una sala oculta:
   la ficha llega y la sala **sigue oculta**. Prendelo y arrastrala a otra sala oculta: se **revela** y queda marcada como visitada.
   _Debería:_ el contador «Reveladas N/M» subir.
9. **Tocar una casilla con un jugador elegido.** Tocá el nombre de un jugador en la lista y tocá una casilla del plano.
   _Debería:_ su ficha ir a esa casilla (o aparecer ahí si no tenía).
10. **Poner a todos** (con jugadores sin ficha): aparecen juntos cerca de la sala del grupo. Con dos en la misma casilla
    se reparten alrededor para verse.
11. **Quitar una ficha.** Tocá **Quitar** en un jugador: desaparece del plano y su fila vuelve a «sin ficha». Recargá y comprobá que sigue sin ficha.
12. **Una ficha en otra mazmorra.** Poné a un jugador en la «Cripta» y, en otra mazmorra con la misma partida, probá
    **Poner** al mismo jugador.
    _Debería (y es un límite conocido):_ el aviso «Ese jugador ya tiene una ficha en el plano.» Quitala en la Cripta y volvé a probar.
13. **Redimensionar un piso borra la niebla.** En una mazmorra de prueba, pintá algo, pasá a **Editar**, cambiá el ancho
    del piso y volvé a **Dirigir**.
    _Debería (y es un límite conocido, sin aviso):_ la niebla del piso desapareció y las fichas fuera de la grilla nueva también.
14. **Ana no ve nada.** En otra ventana entrá como `ana@wiki.local`.
    _Debería:_ «Página no encontrada» en la lista y en las mazmorras, aunque juegue la misma partida.
15. **Móvil.** Con el ancho de un teléfono, entrá a **Dirigir**.
    _Debería:_ verse el plano con el rayado, lo pintado y las fichas, sin herramientas ni botones.

## Pruebas

Lo que **se corrió** al cerrar la tarea de seed, e2e y documentación (2026-11-22, base local con el seed, sin resetearla):

- **Vitest** (`pnpm.cmd exec vitest run src/lib/dungeons src/components/dungeons src/server/actions/dungeon-tokens.test.ts src/server/actions/dungeon-play.test.ts src/server/queries/dungeon-play.test.ts`):
  38 archivos, **679 pruebas, todas verdes**. Cubren el pincel (1, 2 y 3 casillas, rectángulo en cualquier sentido,
  recorte a los bordes, `NaN`), `visibleGrid` con todos los casos (sala revelada sin pincel, con casillas tapadas, sala
  oculta con casillas mostradas, sin niebla, pasillos), el historial, la cola de guardados con vuelta atrás, los gestos,
  las fichas (primera casilla libre, colores, apilado, qué hace cada toque), las acciones y consultas con mocks y las
  vistas puras con `renderToStaticMarkup`.
- **Tipos y formato:** `pnpm.cmd typecheck` verde; `prettier --check` verde sobre lo tocado (guía, documentos y los dos e2e);
  `eslint` sin avisos en los dos e2e.
- **pgTAP:** `supabase/tests/dungeon_fog_tokens.test.sql`, **158 pruebas verdes**: solo el GM (Ana, Bruno, un anónimo y el GM
  de otro mundo no leen ni escriben), cascadas (partida, piso, mazmorra, participación, mundo), claves compuestas, largo y
  símbolos de `cells`, tamaño igual al del piso, borrado al achicar el piso (niebla y fichas fuera), ficha fuera del piso,
  tope de 40, una ficha por participación, avisos sin datos y `dungeon_move_token` (revela y visita de una vez; sala sin
  revelar; casilla sin sala; fuera del piso falla). Toda la suite (`pnpm.cmd db:test`): **94 archivos, 2475 pruebas, todas
  verdes**, con las filas del seed presentes. _Hizo falta un arreglo:_ la última prueba del archivo contaba **todas** las
  filas de la tabla y fallaba con las del seed; ahora cuenta solo las del mundo de la prueba.
- **e2e** (`pnpm e2e e2e/dungeons-fog.spec.ts`, 4 pruebas contra la app real, **verdes**):
  (a) el GM crea una mazmorra con dos salas, entra a Dirigir con «Los Lobos», elige el Pincel y **muestra** (arrastre, tamaño 3
  con un toque, rectángulo), **deshace** dos veces, revela una sala y **tapa** sobre ella, recarga y comprueba que quedó todo,
  **cancela y acepta «Borrar pincel»**, vuelve a pintar y comprueba que **«Ocultar piso» oculta las salas y borra el pincel**
  (también tras recargar). Lo que ven los jugadores se mide con el rayado del plano (`data-fog-hidden`): casillas
  visibles (0 → 4 → 13 → 22 con los tres trazos; 13 y 4 al deshacer; 20 al revelar la sala; 16 al tapar sobre ella; 0 al ocultar el piso);
  (b) en «Solo de Ana» (ver Datos de prueba), el GM pone una ficha con **Poner**, la arrastra **sin** «Revelar al entrar» (la
  sala sigue oculta) y **con** él (la sala se revela y queda visitada), la suelta fuera de toda sala, la **quita**, usa **«Poner a
  todos»**, elige al jugador y **toca una casilla**, recarga y comprueba la posición, y la quita otra vez; comprueba también
  que el interruptor «Revelar al entrar» es el mismo en las dos herramientas; la partida en curso vuelve a «Los Lobos»;
  (c) con el estado de ejemplo del seed: «Cripta de prueba» muestra **26 casillas visibles**, un pincel «Mostrar» y uno «Tapar»,
  a Lyra en la casilla (3, 2) y a Tork en la (7, 3), el Subsuelo sin niebla y la mazmorra del canario con **su** ficha suelta;
  (d) Ana (otra sesión, misma partida) recibe 404 en la lista y en las dos mazmorras, no ve fichas ni niebla y ninguna
  respuesta suya contiene `CANARIO-mazmorra`. Las pruebas que cambian cosas crean su mazmorra con nombre único y la borran
  al final; la que solo mira no toca el seed.
  También se corrieron **`e2e/dungeons-play.spec.ts` (5 pruebas) y `e2e/dungeons.spec.ts` (7 pruebas), todas verdes** con
  el seed nuevo. _Hizo falta un arreglo:_ el e2e de Dirigir 2a miraba el interruptor «Revelar al entrar» sin la herramienta
  Grupo, y desde que el panel muestra **uno solo** según la herramienta ese interruptor ya no está ahí (se movió esa
  comprobación a después de elegir Grupo).
- **Canario** (`e2e/canary.spec.ts`): **no se cambió**. Con el seed nuevo, **11 de 13 pruebas verdes** (entre ellas «control: el
  GM sí recibe los CANARIO», que ahora también recibe la ficha suelta de la mazmorra del canario, y la de Bruno con su 404 en
  las mazmorras). Las **2 que fallan** son las que ya fallaban en local antes de esta etapa (ver la guía 2a): la primera (Ana,
  «el secreto nunca viaja») se corta en el bestiario de «308 entradas», **antes** de llegar a sus comprobaciones de
  mazmorras, y la «DoD F5 móvil» agota el tiempo. Por eso las mazmorras de Ana quedan vigiladas, en esta etapa, por
  `e2e/dungeons-fog.spec.ts` (404, nada de niebla ni fichas y ningún `CANARIO-mazmorra` en las respuestas); la referencia
  completa es el CI sobre una base limpia.
- **No se corrió:** el CI sobre una **base limpia** (el seed completo recién cargado: acá solo se aplicó a mano el bloque nuevo
  y se comprobó, dentro de una transacción, que entra, que se puede borrar y volver a aplicar y que Ana no lee ninguna
  fila); una revisión **visual** del plano en el navegador (colores, rayado, tamaño de las fichas) ni la prueba **en el
  móvil**. Los pasos de «Qué probar a mano» se escribieron a partir del código y de los e2e y no se recorrieron uno por uno;
  la excepción es el de la **ficha en otra mazmorra**, que sí se comprobó en el navegador (la fila decía «sin ficha» y
  **Poner** dio el aviso «Ese jugador ya tiene una ficha en el plano.»). El de **redimensionar un piso** no se probó en la
  pantalla (lo cubre el pgTAP del disparador).
- **Cómo correrlo todo:** `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd exec vitest run src`, `pnpm.cmd db:test` y
  `pnpm.cmd e2e` (hace falta la base local con el seed). Los e2e no son del todo fiables en una base local que ya se usó:
  la referencia es el CI sobre una base limpia.

## Datos de prueba (seed)

El final de `supabase/seed.sql` trae, para la partida **«Los Lobos»** (la de Ana):

| Mazmorra            | Niebla y fichas                                                                                                                                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| «Cripta de prueba»  | **Planta baja** (20 × 14): pincel **Mostrar** sobre las casillas (11–13, 2–3), dentro de la Sala de los sarcófagos (que sigue sin revelar); pincel **Tapar** sobre (4–5, 4–5), dentro de la Entrada (que sí está revelada). En total **26 casillas visibles** (16 de la Entrada + 8 del Pasillo − 4 tapadas + 6 mostradas). Fichas: **Lyra** en (3, 2) y **Tork** en (7, 3). |
| Mazmorra del canario | Una ficha **suelta** (sin jugador) llamada «Ficha CANARIO-mazmorra» en (8, 6) del piso 1. No debe llegarle a ningún jugador: el canario y el e2e vigilan que `CANARIO-mazmorra` no salga en ninguna respuesta de Ana ni de Bruno. |

Ids nuevos: fichas `…d97` (Lyra), `…d98` (Tork), `…d99` (la del canario); la niebla se identifica por (partida, piso `…d81`).
Los ejemplos **no cambian lo que ven Ana y Bruno**: siguen sin ver nada de las mazmorras.

**Ojo con las pruebas e2e que ponen fichas.** Como una ficha es de una participación en toda la partida (ver Decisiones), el
seed ya ocupa a **Lyra y Tork de «Los Lobos»**. Por eso el e2e que pone y mueve fichas en una mazmorra nueva juega
**«Solo de Ana»** (la ficha de Lyra de esa otra partida, que no tiene ninguna) y la deja en «Los Lobos» al terminar.

## Menores diferidos

Mejoras chicas anotadas en la revisión de cada tarea; ninguna rompe nada hoy, pero conviene tenerlas a mano.

**Base (revisión de la migración)**

- **M1 — Carrera con el redimensionado.** Si alguien guarda niebla o mueve una ficha **a la vez** que se redimensiona el piso, el
  disparador de redimensionado y el guardado podrían cruzarse. Se arregla tomando el piso con `for share` al validar. Muy
  poco probable (un solo GM, un solo plano).
- **M2 — `dungeon_floors_after_resize` es `security definer` sin necesitarlo.** Podría ser `security invoker`; hoy es inocuo
  (el `execute` está revocado y solo corre como disparador).
- **M3 — Una ficha por participación y partida.** Ver Decisiones: poner a un jugador en otra mazmorra con la misma partida
  falla con un aviso poco claro. Mejora: que el servidor lo **mueva** (borrar y recrear la ficha en la mazmorra nueva) o que
  el panel diga en qué mazmorra está.
- **M4 — Redimensionar un piso borra su niebla de todas las partidas, sin aviso en el editor.** Agregar al formulario del
  piso («Pisos» en modo Editar) una línea que lo diga (y que las fichas fuera de la grilla nueva también se borran).
- **Prueba pendiente:** un pgTAP que compruebe que `authenticated` **no puede ejecutar** las funciones de disparador
  (`dungeon_fog_check_valid`, `dungeon_tokens_check_valid`, `dungeon_floors_after_resize`; ya tienen el `execute` revocado).

**Piezas puras y servidor**

- `getPlaythroughRoster` devuelve `{ entries, failed }` (antes `[]` ante un error: la pantalla no podía distinguir «no hay
  jugadores» de «no se pudo leer»; hoy la pantalla avisa «No se pudo leer la lista de jugadores.»). Es **solo para la
  página del GM** (lo dice su comentario): lista a todos los jugadores de la partida, así que si alguna vez se llama desde
  otro lado hay que **comprobar antes que quien mira es el GM**.
- `paintCells` lleva un `NaN` al borde (decisión de la revisión: una coordenada dudosa nunca deja un recorrido sin terminar).

**Pantalla**

- El editor **no avisa** (ver M4) y el panel de jugadores **no dice en qué mazmorra** está una ficha que no se ve (M3).
- Las fichas **no se arrastran con teclado** (como la ficha del grupo); la fila de cada jugador sí se elige con teclado.
- **Relleno** (cubo de pintura): no está (la spec de la 2b lo listaba entre las herramientas posibles).
- **Deshacer no sobrevive a recargar** y se pierde con «Ocultar piso»; cada deshacer es un guardado más.
- `dungeon-screen.tsx` creció con esta etapa; el modo «Dirigir» se sacó a `use-direct-mode.ts` y `direct-tools.tsx` para no pasar de
  ~400 líneas por archivo.

**Pruebas**

- El e2e de fichas no puede usar «Los Lobos» (ver Datos de prueba) y se limita a **un** jugador (Lyra de «Solo de Ana»):
  «Poner a todos» se prueba con un solo jugador sin ficha, y el reparto de **dos fichas en la misma casilla** y el orden de
  los colores están cubiertos por Vitest, no con jugadores reales en el navegador.
- El e2e espera un guardado más con un conteo de POST en vuelo; una recarga o navegación corta lo que estaba en vuelo
  sin avisar, así que el contador se vacía en cada navegación (ver `trackWrites`).
- Los e2e **no corren con fiabilidad en una base local compartida**: la referencia es el CI sobre una base limpia.

## Lo que queda para más adelante

**Etapa 3, vista para jugadores** (spec: `docs/superpowers/specs/2026-11-21-mazmorras-2-3-partida-y-jugadores-design.md`)

- Las funciones `get_player_dungeon` y `list_player_dungeons` (la **única** puerta para jugadores; devuelven un JSON ya
  recortado): salas reveladas, casillas visibles según `visibleGrid` (la fórmula de «visible», reproducida en SQL y probada con
  los **mismos casos** que `fog.test.ts`) y **solo las fichas que están sobre casillas visibles**.
- La pantalla de jugador con tiempo real sobre `dungeon_events` (hoy salen **uno por fila cambiada**: hay que hacer
  debounce; `dungeon_events.dungeon_id` puede ser nulo), el modo pantalla completa, el enmascarado de pines con enlace a
  páginas ocultas y el botón «Ver como jugadores».
- Esta etapa deja listas las piezas: `visibleGrid` / `isCellVisible` (`fog.ts`), las fichas con su color y su apilado, y la
  capa de niebla (`FogLayerView`) y `TokenMarks`, que se pueden reutilizar en la vista de jugador cambiando el rayado por
  negro opaco.

## Cómo seguir

Las decisiones de esta etapa están en [QUESTIONS](../QUESTIONS.md) (Z-41 a Z-46). La estructura de archivos, en
[STRUCTURE](../STRUCTURE.md) §3.1; la base, en [DATA_MODEL](../DATA_MODEL.md) §3.9e; los permisos, en
[PERMISSIONS](../PERMISSIONS.md) §3.10; la pantalla, en [DESIGN](../DESIGN.md) §3.2i.

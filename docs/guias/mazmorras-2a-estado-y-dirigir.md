# Guía Mazmorras 2a — Estado por partida y pantalla «Dirigir» (GM)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo: que el GM **dirija** una mazmorra durante la partida. Marca qué salas reveló, qué puertas abrió, qué pines
> ya resolvió y dónde está el grupo. Todo eso se guarda **por partida**, así el mismo mapa sirve para dos grupos
> distintos. Esta es la **etapa 2a** (primer PR de tres, después de la [etapa 1](mazmorras-1-editor.md)). La spec y el
> plan están en `docs/superpowers/specs/2026-11-21-mazmorras-2-3-partida-y-jugadores-design.md` y
> `docs/superpowers/plans/2026-11-21-mazmorras-2a-estado-y-dirigir.md`.
>
> En esta etapa **los jugadores todavía no ven nada**. Las tablas nuevas son solo del GM. Lo que Ana y Bruno reciben no
> cambió: siguen con 404 en las pantallas de mazmorras. La vista para jugadores es la etapa 3.
>
> **Los mapas no se tocaron.** Nada de esta etapa modifica `maps`, `map_fog` ni sus datos. Solo se agregaron tablas y
> una función propias de mazmorras.

## Qué hay

| Qué                                                                                                                         | Dónde                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Tablas de estado** — salas, puertas, pines y grupo, por partida; **avisos** `dungeon_events`; `dungeon_move_party`         | `supabase/migrations/20261126120000_dungeon_play_state.sql`                                                                 |
| **Columna nueva** `dungeon_pins.player_visible` (por defecto `false`)                                                       | la misma migración                                                                                                          |
| **Tipos y esquemas** del estado (`PlayState`, `RoomState`, `DoorState`, `PinState`, `Party`, `PlayContext`)                  | `src/lib/dungeons/play-types.ts`, `play-schema.ts`                                                                          |
| **Lógica pura del modo Dirigir** — aspecto de puertas, contadores, dónde cae un punto, cambios optimistas por id             | `src/lib/dungeons/play-view.ts`, `play-optimistic.ts`                                                                       |
| **Consultas** — `getPlayContext` (qué partida) y `getPlayState` (el estado de una mazmorra en esa partida)                   | `src/server/queries/dungeon-play.ts`                                                                                        |
| **Acciones del GM** — `setRoomState`, `setDoorState`, `setPinResolved`, `setParty`, `setFloorReveal` (y `savePin` con `player_visible`) | `src/server/actions/dungeon-play.ts`, `src/server/actions/dungeons.ts`                                                      |
| **Modo «Dirigir»** — barra, panel, ganchos, plano con estado                                                                | `src/components/dungeons/dungeon-screen.tsx`, `tool-bar.tsx`, `play-toolbar.tsx`, `play-panel.tsx`, `use-play-run.ts`, `use-play-tools.ts`, `grid-marks.tsx`, `dungeon-grid.tsx` |
| **Interruptor «Visible para jugadores»** en el formulario del pin                                                           | `src/components/dungeons/pin-form.tsx`, `pin-draft.ts`                                                                      |
| **Textos**                                                                                                                  | `src/i18n/es.ts` (`dungeons.play`, `dungeons.pinForm.playerVisible`, avisos de «Generar»)                                    |
| **Datos de prueba**                                                                                                         | `supabase/seed.sql` (final del archivo: «Mazmorras, etapa 2a»)                                                              |
| **Pruebas**                                                                                                                 | Vitest junto al código; pgTAP `supabase/tests/dungeon_play_state.test.sql`; e2e `e2e/dungeons-play.spec.ts`                  |

Cómo se ve por dentro, en pocas palabras:

- Hay **cuatro tablas de estado**. Todas llevan la **partida** (`playthrough_id`) y el mundo:
  - `dungeon_room_states`: por sala, `revealed` (revelada) y `visited` (visitada).
  - `dungeon_door_states`: por puerta, `state` = `revealed` o `open`. **Sin fila** = el estado de fábrica.
  - `dungeon_pin_states`: por pin, `resolved` (resuelto).
  - `dungeon_parties`: una fila por (partida, mazmorra) con `room_id`, la sala donde está el grupo (puede ser nula).
- `dungeon_events` guarda **avisos sin datos** (mundo, mazmorra, partida) para el tiempo real de la etapa 3. Los crea un
  disparador cada vez que cambia una fila de estado y se borran pasada una hora.
- `dungeon_move_party(partida, mazmorra, sala, revelar)` mueve al grupo y, si se pide, revela y marca visitada la sala
  **en una sola operación**.
- La pantalla es la misma de la etapa 1, con un modo más: **«Dirigir»**. Es excluyente con «Editar».
- La **partida** es siempre la **partida en curso** del GM (la de la barra de arriba), igual que la niebla de mapas. Sin
  partida en curso, o con «Ver como…», no se puede cambiar nada.

## Decisiones

Cada decisión dice **qué cuesta si estaba mal**. Las que cambian el significado de una columna también están en
[QUESTIONS](../QUESTIONS.md) (sección Z, de Z-33 en adelante).

- **El estado vive en tablas aparte, no en columnas de las salas.** Una fila por (partida, sala), (partida, puerta),
  (partida, pin) y (partida, mazmorra). _Si estaba mal:_ pasar a otro diseño obliga a migrar el estado que ya guardaste.
  A cambio, borrar una partida, una sala, una puerta o un pin limpia su estado solo (cascada) y el mismo mapa puede estar
  en dos estados a la vez.
- **Solo el GM lee y escribe el estado.** Política `*_gm` con `my_gm_world_ids()` en las cuatro tablas. Los jugadores
  leerán **una función** en la etapa 3, nunca las tablas. _Si estaba mal:_ la función de la etapa 3 es lo más delicado de
  todo el proyecto de mazmorras; un error ahí filtra salas ocultas. Por eso se hace en su propio PR, con pgTAP y canario.
- **La partida sale del servidor, no del navegador.** Las acciones calculan la partida en curso del GM; la entrada no
  puede traer otra. _Si estaba mal:_ un GM con dos pestañas en partidas distintas escribe en la que eligió en la barra,
  no en la que cree estar viendo. Es el mismo comportamiento que la niebla de mapas.
- **Una puerta sin fila está en su estado de fábrica.** Una puerta normal está cerrada y visible; una **secreta** está
  oculta. «Ocultar» una puerta **borra la fila**. _Si estaba mal:_ si se prefiere guardar siempre un valor explícito,
  hay que migrar y cambiar el significado de «sin fila».
- **«Visitada» no exige «revelada».** El GM pudo pasar por una sala sin mostrarla. _Si estaba mal:_ si la etapa 3 prefiere
  que una sala visitada sea siempre visible, se agrega una regla o una restricción nueva.
- **Dirigir y Editar son excluyentes.** Los cambios de estado no se mezclan con los del editor (las salas y los pines
  siguen siendo del editor). _Si estaba mal:_ si se quiere editar mientras se dirige, hay que repensar la barra y los
  gestos que hoy comparten el plano.
- **Se elige una herramienta antes de tocar.** Cuatro botones: **Revelar salas** (por defecto), **Puertas**, **Pines** y
  **Grupo**. Tocar una sala siempre la selecciona (su ficha aparece a la derecha); con la herramienta Revelar además la
  revela u oculta. Así **un toque nunca cambia dos cosas**. _Si estaba mal:_ un gesto «inteligente» (tocar sin elegir) es
  un cambio de pantalla, no de datos.
- **Cambios optimistas con vuelta atrás.** Lo que tocás se ve al instante; si la base lo rechaza, vuelve atrás y sale el
  aviso (`data-dungeon-error`). Mientras un cambio sobre **algo** sigue en vuelo, los toques nuevos sobre **eso mismo** se
  ignoran (no hay cola). _Si estaba mal:_ con conexión lenta puede parecer que un toque «no hizo nada»; una cola de
  cambios lo arreglaría a costa de más código.
- **Los contadores son del piso que estás viendo** («Reveladas 2/4 · Pines resueltos 1/5» cuenta solo las salas y pines
  de ese piso). _Si estaba mal:_ si se quiere el total de la mazmorra, la consulta del estado ya lo trae; es un cambio de
  la pantalla.
- **En el móvil, Dirigir solo muestra.** El botón existe y el plano dibuja el estado con sus contadores, pero no hay
  herramientas, ni interruptor, ni botones de piso. _Si estaba mal:_ habría que diseñar gestos táctiles para arrastrar
  la ficha y elegir herramientas.
- **La ficha del grupo se arrastra con el puntero; el teclado entra por las salas.** Con la herramienta Grupo,
  Enter o espacio sobre una sala lleva al grupo ahí. _Si estaba mal:_ falta un arrastre con teclado (mejora de
  accesibilidad pendiente).
- **Un aviso por fila cambiada, sin deduplicar.** «Revelar piso» con 9 salas crea 9 avisos. `dungeon_events.dungeon_id`
  **puede ser nulo** (cuando la sala ya se borró en cascada no se puede saber la mazmorra). _Si estaba mal:_ la etapa 3
  tiene que hacer **debounce** y filtrar por partida aunque el `dungeon_id` venga nulo; si molesta el volumen, se cambia
  el disparador a uno por sentencia.
- **«Revelar piso» no es atómico** (son consultas sueltas; si falla a mitad, queda lo escrito y se hace `refresh()` para
  releer). _Si estaba mal:_ una función SQL (`security invoker`) lo hace de una sola vez; es un cambio chico.
- **Se agregó `unique (id, world_id)` a puertas y pines** (la etapa 1 no lo tenía y las claves compuestas del estado lo
  necesitan). _Si estaba mal:_ es una restricción inocua; quitarla obliga a quitar también esas claves.
- **`player_visible` solo se guarda por ahora.** El GM puede marcar un pin como «Visible para jugadores» (por defecto no);
  hasta la etapa 3 ningún jugador lo usa. _Si estaba mal:_ cambiar el nombre o el significado de la columna es una
  migración sobre una tabla con datos.

### Dos reglas que se acordaron en la revisión

- **R1 — Generar borra el estado.** «Generar piso» y «Generar contenido» reemplazan las salas y los pines; por la
  cascada **se pierde lo revelado, lo visitado, las puertas abiertas, los pines resueltos y la posición del grupo en
  todas las partidas** (y «Visible para jugadores» de esa sala). Por eso el diálogo del piso y la confirmación de la
  sala lo dicen con esas palabras. _Si estaba mal:_ el GM puede perder lo revelado de una partida en curso. Queda a favor
  la cascada simple; copiar el estado sobre salas nuevas no tiene sentido porque las salas son otras.
- **R2 — «Revelar piso» solo revela salas.** Las puertas conservan su propio estado: una puerta secreta sigue oculta
  hasta que se revela, y una puerta normal se vuelve visible para los jugadores porque una sala vecina quedó revelada.
  «Ocultar piso» además **devuelve las puertas del piso a su estado de fábrica**. El panel lo explica y **no promete**
  «revela las puertas». _Si estaba mal:_ el GM abre las puertas una por una; un botón «Revelar puertas» después es barato.

## Qué probar a mano

Entrá como GM (`gm@wiki.local`, contraseña `wiki-local-1234`, en local). Hace falta una **partida en curso**: en la barra
de arriba, «Partida en curso» → «La guerra del norte · Los Lobos». En una base recién cargada con el seed existe la
«Cripta de prueba» con estado ya cargado.

1. **Ver el estado de ejemplo.** Menú → **Mazmorras** → «Cripta de prueba» → botón **Dirigir**.
   _Debería:_ aparecer a la derecha el panel «Dirigiendo» con «Partida: Los Lobos» y el texto
   «Reveladas 2/4 · Pines resueltos 1/5». En el plano, la Entrada y el Pasillo se ven con borde y tinte verde (reveladas),
   la Sala de los sarcófagos y el Tesoro con trama rayada (ocultas), la ficha del grupo (un círculo con personas) en la
   Entrada, la puerta entre Entrada y Pasillo con una raya verde fina (abierta) y el pin «Capitana Vesna» atenuado y
   tachado (resuelto). «El grupo está en «Entrada».»
2. **Revelar y ocultar una sala.** Con la herramienta **Revelar salas**, tocá la Sala de los sarcófagos.
   _Debería:_ revelarse al instante (borde verde, sin trama) y el contador pasar a «Reveladas 3/4». Tocala otra vez:
   vuelve a ocultarse. Recargá la página: el estado que dejaste sigue ahí.
   _(Dejá el seed como estaba: volvela a ocultar.)_
3. **Puertas.** Elegí **Puertas** y tocá el borde entre el Pasillo y los sarcófagos (tiene llave).
   _Debería:_ pasar de «cerrada» (trazo grueso) a «abierta» (raya verde fina) y, al tocar de nuevo, volver a «cerrada». Con una puerta **secreta** (la de la mazmorra del canario) el ciclo es oculta → revelada → abierta → oculta.
4. **Pines.** Elegí **Pines** y tocá «Esqueletos».
   _Debería:_ atenuarse y tacharse, y el contador pasar a «Pines resueltos 2/5». Tocalo de nuevo para deshacerlo.
5. **Mover al grupo.** Elegí **Grupo**. Arrastrá la ficha a otra sala, o tocá una sala.
   _Debería:_ la ficha saltar a esa sala y el panel decir «El grupo está en «…».». Con **«Revelar al entrar»** marcado (lo
   está por defecto) la sala queda además **revelada y con una marca de visitada** en una esquina. Desmarcalo y movelo
   a otra sala oculta: el grupo llega, pero la sala **sigue oculta**. Soltar la ficha fuera de toda sala la devuelve a
   donde estaba y no cambia nada. «Quitar al grupo» saca la ficha del plano.
6. **Revelar piso y Ocultar piso.** En el panel, «Revelar piso».
   _Debería:_ todas las salas del piso pasan a reveladas («Reveladas 4/4») y las puertas **no cambian**. «Ocultar piso»
   oculta todas las salas **y devuelve las puertas del piso a su estado de fábrica** (la puerta abierta del seed vuelve a
   cerrada). No toca los pines resueltos ni al grupo. _(Después de probar, restaurá el seed a mano o con un reset de tu
   base local.)_
7. **Cambio por piso.** En «Subsuelo» el contador cuenta solo ese piso. El panel dice «El grupo está en otro piso.» y no
   hay ficha en el plano.
8. **Una mazmorra nueva y su estado propio.** Creá una mazmorra, dibujá dos salas pegadas, una puerta y un pin (modo
   Editar), salí de Editar y entrá a **Dirigir**.
   _Debería:_ «Reveladas 0/2 · Pines resueltos 0/1», todas las salas con trama, sin ficha del grupo y el texto «El grupo
   todavía no está en el plano.». El estado de la Cripta **no** aparece acá: es otra mazmorra.
9. **Sin partida en curso.** En la barra elegí «Sin partida en curso» en «Partida en curso» y entrá a **Dirigir**.
   _Debería:_ en vez del panel, el aviso «Elegí una partida en curso para dirigir» con su ayuda. No se guarda nada.
   Con **«Ver como…»** activo, las acciones se rechazan con el aviso de «Ver como».
10. **Si la base rechaza un cambio.** (Se prueba con la red cortada desde las herramientas del navegador.) Tocá una sala.
    _Debería:_ revelarse un instante y volver atrás, con un aviso («No se pudo guardar. Probá de nuevo.») que se cierra con la cruz.
11. **«Visible para jugadores» en un pin.** Modo **Editar** → tocá una sala → el lápiz de un pin.
    _Debería:_ el formulario tiene el interruptor **«Visible para jugadores»**, apagado por defecto (en «Capitana Vesna»
    del seed viene encendido). Cambiarlo y guardar lo conserva al recargar. Hasta la etapa 3 es solo una marca.
12. **Generar avisa lo que se pierde.** Modo Editar → «Generar piso» en un piso con salas.
    _Debería:_ el diálogo muestra el aviso: reemplaza todo el contenido, **se pierde lo que ya revelaste y los pines
    resueltos de todas las partidas**. Lo mismo, en la confirmación de «Generar contenido» de una sala con contenido.
    Cancelá: no cambia nada.
13. **Ana no ve nada.** En otra ventana (o en una de incógnito) entrá como `ana@wiki.local`.
    _Debería:_ no tener «Mazmorras» en el menú y recibir «Página no encontrada» en la lista y en las dos mazmorras del
    seed, aunque juegue la misma partida en la que el GM dirige.
14. **Móvil.** Con el ancho de un teléfono, entrá a **Dirigir**.
    _Debería:_ verse el plano con el estado y los contadores, y la nota «Para cambiar el estado usá una pantalla más
    grande; acá solo se ve.». Sin herramientas ni botones de piso.

## Pruebas

- **Vitest** (`pnpm.cmd exec vitest run src`): esquemas (`play-schema`), lógica pura de Dirigir (`play-view`: aspecto de
  puertas, ciclo de estados, contadores, dónde cae un punto aunque el plano se haya movido por el scroll;
  `play-optimistic`: cambios por id con vuelta atrás y qué se descarta al llegar datos nuevos), consultas y acciones con
  mocks (zod primero, solo GM, «Ver como…», sin partida, 0 filas = fallo, errores traducidos) y las vistas puras: plano con
  estado, barra, panel, formulario de pin, diálogos de «Generar» (con sus textos de la regla R1).
- **pgTAP** (`pnpm.cmd db:test`, o `pnpm.cmd exec supabase test db supabase/tests/dungeon_play_state.test.sql`):
  `dungeon_play_state.test.sql`, 121 pruebas. `player_visible` (por defecto falso; solo el GM lo cambia); el GM lee,
  escribe y actualiza; Ana, Bruno, un anónimo y el GM de otro mundo no leen ni escriben nada; duplicados (`23505`);
  partida, sala, puerta, pin o mazmorra de otro mundo (`23503`); grupo con una sala de otra mazmorra (`23514`); columnas
  padre inmutables; avisos (se crean por cada tipo, Ana ve los de su partida y no los ajenos, nadie los inserta ni los
  borra, están en la publicación `supabase_realtime`, se barren a la hora); cascadas; `dungeon_move_party`.
- **e2e** (`pnpm e2e e2e/dungeons-play.spec.ts`, 5 pruebas contra la app real): (a) el GM crea una mazmorra con dos
  salas, una puerta y un pin, entra a Dirigir, mueve al grupo sin y con «Revelar al entrar» (esta vez **arrastrando** la
  ficha), revela y oculta una sala, usa «Revelar piso» y «Ocultar piso», abre y cierra la puerta (clic con el ratón en el
  borde), resuelve el pin, recarga y comprueba que todo quedó guardado, ve que «Ocultar piso» también cierra la puerta
  y quita al grupo; (b) con el estado de ejemplo del seed, la «Cripta de prueba» muestra «Reveladas 2/4 · Pines
  resueltos 1/5», el grupo en la Entrada y su puerta abierta, y la mazmorra del canario muestra **su propio** estado (esto
  prueba que `getPlayState` filtra por mazmorra y por partida con filas reales); (c) el interruptor «Visible para
  jugadores» se guarda y se quita; (d) «Generar piso» y «Generar contenido» avisan que se pierde el estado de las
  partidas; (e) Ana (otra sesión, misma partida) recibe 404 en la lista y en las dos mazmorras, no tiene la entrada del
  menú y ninguna respuesta que recibe contiene `CANARIO-mazmorra`. Las pruebas que cambian cosas crean su mazmorra con
  nombre único y la borran al final; las que solo miran no tocan el seed. Esperan los guardados por conteo de POST en
  vuelo, no por tiempo.
- **Canario** (`pnpm e2e e2e/canary.spec.ts`): sin cambios para Ana y Bruno (404 en las mazmorras, nada de
  `CANARIO-mazmorra` por red ni en el HTML). En local fallan igual que antes pruebas ajenas a mazmorras (el bestiario de 308 entradas,
  la «DoD F5 móvil» y a veces las tiradas); la referencia es el CI sobre una base limpia.
- **Cómo correrlo todo:** `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd exec vitest run src`, `pnpm.cmd db:test` y
  `pnpm.cmd e2e` (hace falta la base local con el seed).

## Datos de prueba (seed)

El final de `supabase/seed.sql` trae el estado de la partida **«Los Lobos»** (la de Ana):

| Mazmorra            | Estado                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| «Cripta de prueba»  | Entrada revelada y visitada, Pasillo revelado; puerta Entrada ↔ Pasillo **abierta**; pin «Capitana Vesna» **resuelto** y **visible para jugadores**; grupo en la Entrada. |
| Mazmorra del canario | «Sala CANARIO-mazmorra» revelada y visitada, con el grupo; la «Sala vecina…» **sin revelar** y con un pin marcado como visible; la puerta secreta sin estado (oculta).       |

Para la **etapa 3**, qué puede llegar a un jugador de la mazmorra del canario si se revela a «Los Lobos»:

- **Sí (es de una sala revelada):** el nombre de la mazmorra, el nombre de la sala `…d92` y su texto para leer en voz
  alta (`CANARIO-mazmorra-revelada`). Los marcadores `CANARIO-mazmorra` van a aparecer legítimamente; para vigilar fugas
  en la etapa 3 hay que buscar los que **nunca** deben salir.
- **Nunca:** las notas del GM de la sala `…d92` (`Notas del GM: CANARIO-mazmorra`), el pin `…d95` (no es visible para
  jugadores), todo lo de la sala oculta `…d93` (nombre, texto para leer, descripción y notas, con
  `CANARIO-mazmorra-oculta`), su pin `…d96` (marcado como visible, pero en una sala oculta) y la puerta secreta `…d94`.

Los ids nuevos de pines son `…d96`; los de las salas y puertas son los de la etapa 1.

## Lo que queda para más adelante

**Las otras etapas** (spec: `docs/superpowers/specs/2026-11-21-mazmorras-2-3-partida-y-jugadores-design.md`)

- **Etapa 2b, pincel de niebla:** `dungeon_fog` (una grilla de bits por piso y partida) y las herramientas de pincel
  (1, 2 o 3 casillas, rectángulo, relleno, deshacer) en Dirigir. Se borra si el piso cambia de tamaño.
- **Etapa 3, vista para jugadores:** las funciones `get_player_dungeon` y `list_player_dungeons` (la única puerta para
  jugadores; devuelven un JSON ya recortado), la pantalla de jugador con tiempo real sobre `dungeon_events`, el modo
  pantalla completa, el enmascarado de pines con enlace a páginas ocultas y el botón «Ver como jugadores».
  Cosas que esta etapa dejó listas: las marcas del plano y `applyOverrides`, `doorLook` y `playCounts` (`play-view.ts`,
  `play-optimistic.ts`) sirven para la vista de jugador, y `DungeonGridView` acepta la prop `play`. Ojo con los avisos:
  vienen **uno por fila** y `dungeon_id` puede ser nulo (ver Decisiones).

**Detalles menores que quedaron anotados** (mejoras chicas, ninguna rompe nada)

- **Base:** falta un test pgTAP de cascada hecho **como GM** (borrar una sala con el grupo adentro, o el mundo entero;
  se comprobó a mano y funciona). La prueba de cantidad de avisos usa `>= 9`, que es floja. Los avisos viejos se barren
  solo cuando hay escrituras nuevas.
- **Acciones:** `setFloorReveal` con `none` debería actualizar solo las filas que están en `revealed = true` (menos
  avisos); las funciones de ayuda `run`/`done` están repetidas en `dungeon-play.ts` porque un archivo `"use server"` no puede
  exportar funciones sincrónicas; el límite de 1000 filas de PostgREST es teórico (un piso tiene hasta 200 salas); hay un
  `roomId as string`; faltan tests de «más de 100 salas» y de los bordes de las tandas.
- **Pantalla:** `dungeon-screen.tsx` quedó en 471 líneas (se podría extraer un gancho `useDirect`); la ficha del grupo no
  se arrastra con teclado; el estado aria de una sala está repetido en la etiqueta; el ciclo `perform` de `use-play-run.ts`
  no tiene test propio (el repo no usa librería de DOM); los ganchos solo se probaron en el navegador.
- **Pruebas:** el e2e usa `page.mouse` para tocar una puerta porque su zona de toque es una línea sin ancho (Playwright
  no puede hacer `click()` sobre ella).

## Cómo seguir

Las decisiones de esta etapa están en [QUESTIONS](../QUESTIONS.md) (Z-33 a Z-40). La estructura de archivos, en
[STRUCTURE](../STRUCTURE.md) §3.1; la base, en [DATA_MODEL](../DATA_MODEL.md) §3.9c y §3.9d; los permisos, en
[PERMISSIONS](../PERMISSIONS.md) §3.10; la pantalla, en [DESIGN](../DESIGN.md) §3.2h.

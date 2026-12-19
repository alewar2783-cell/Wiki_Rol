# Guía Mazmorras 3 — Vista para jugadores (niebla en vivo y pantalla completa)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo: que los jugadores **vean el plano en una pantalla** (la TV de la mesa o su propio celular) y **solo lo que el
> GM les mostró**, **en vivo**. Es la **etapa 3**, el último de los tres PR (después de la
> [2a](mazmorras-2a-estado-y-dirigir.md) y la [2b](mazmorras-2b-pincel-y-fichas.md)). Spec:
> `docs/superpowers/specs/2026-11-21-mazmorras-2-3-partida-y-jugadores-design.md`; plan:
> `docs/superpowers/plans/2026-11-22-mazmorras-3-vista-jugadores.md`.
>
> **Los mapas no se tocaron.** Nada de esta etapa modifica `maps`, `map_fog` ni `map_fog_events`.

## Cómo se usa en la mesa

**Para el GM** (nada nuevo): dirigís como siempre desde **Mazmorras → la mazmorra → Dirigir** (revelar salas, pincel, fichas).
Lo que mostrás les llega a los jugadores **al instante, sin que recarguen**. Hace falta una **partida en curso**.

**Para los jugadores:**

1. **Entrá con la cuenta del jugador** (login obligatorio) en la TV o en el celular. En la TV conviene dejar la sesión
   abierta y elegir con **«Jugando como»** (barra de arriba) el personaje y la partida de esta mesa.
2. En el menú aparece **Mazmorras**, solo si ya hay algo para ver. Abrí la mazmorra.
3. Para la TV, tocá **«Pantalla completa»**: el plano se ajusta a toda la pantalla (las casillas crecen hasta 96 px), el panel
   de salas pasa a un costado (o abajo si la pantalla es vertical) y se esconden los menús del sitio. Se sale con **Esc** o
   con **«Salir de pantalla completa»**. Si el navegador no sabe hacerlo (por ejemplo, un iPhone), el botón no aparece y se
   usa la vista normal.
4. En el celular el panel de salas va **debajo** del plano.

### Qué ve el jugador

- El **plano oscuro**: lo que el GM no mostró es fondo, sin nada. Solo se dibujan las **casillas visibles** (la misma regla
  de «visible» de la 2b: lo pintado con **Mostrar**, o una sala revelada, menos lo pintado con **Tapar**).
- Las **salas reveladas**, con su **nombre** y el **texto para leer en voz alta**; la sala donde está el **grupo**, destacada.
- Las **puertas** que se ven (abiertas o cerradas; una secreta que el GM reveló se ve como puerta normal).
- Los **pines marcados «Visible para jugadores»** que caen en una casilla visible, con su etiqueta y su cantidad (los
  resueltos, atenuados y tachados). Los pines «sin lugar fijo» solo si su sala está revelada.
- Las **fichas** de los jugadores (círculos con iniciales y un color por jugador) sobre casillas visibles.
- Si la mazmorra tiene varios pisos, **pestañas** solo con los pisos donde hay algo visible o una ficha.

### Qué **no** ve nunca

La descripción de la mazmorra y de las salas, las **notas del GM**, el peligro y las medidas, las **notas** y los **destinos**
de los pines, los pines que no son visibles, las salas que no se revelaron (ni su nombre ni su texto), las fichas sobre
casillas que no se ven, ni nada de otra partida o de otro mundo. Una mazmorra donde no se mostró nada **no existe** para el
jugador: no está en la lista y su dirección da «Página no encontrada».

Una sala revelada pero **tapada en parte** con el pincel muestra igual su nombre y su texto (basta una casilla visible
para que se sepa que existe); las casillas tapadas se ven oscuras.

### Elegir la partida: «Jugando como»

La vista usa **la partida de tu personaje activo** («Jugando como»); sin personaje activo, la única partida que tengas, o la
más reciente. Con el GM en **«Ver como…»**, ve la mazmorra tal como la ve ese jugador (una vista previa; el GM sin «Ver
como…» sigue en el editor).

### Una niebla por partida, no por jugador

La niebla, las salas reveladas y las fichas son **de la partida**: **todos los jugadores de una partida ven lo mismo**. Para
que un jugador vea distinto de otro (por ejemplo, un explorador que va adelante) hace falta **otra partida** donde él juegue
solo. Es la misma regla que la niebla de los mapas.

## Qué hay

| Qué | Dónde |
| --- | --- |
| **Base**: `get_player_dungeon(mazmorra, partida, piso?)` y `list_player_dungeons(partida)` (`security definer`, `search_path` vacío, `execute` solo para `authenticated`) | `supabase/migrations/20261128120000_dungeon_player_view.sql` |
| **Tipos y parseo** del JSON de la vista (zod), cuentas puras (ajustar el zoom, ficha a casilla, salas y pines visibles) | `src/lib/dungeons/player-types.ts`, `player-parse.ts`, `player-view.ts`, `player-live.ts`; `src/components/dungeons/player-calc.ts` |
| **Servidor**: la partida del jugador, la mazmorra, la lista y la acción para volver a pedir | `src/server/queries/dungeon-player.ts`, `src/server/actions/dungeon-player.ts` |
| **Páginas**: la lista y la mazmorra sirven la vista de jugador a quien no es GM (o al GM en «Ver como…») | `src/app/w/[worldSlug]/mazmorras/page.tsx`, `…/[dungeonId]/page.tsx` |
| **Tiempo real**: suscripción a `dungeon_events` de la partida; vuelve a pedir al aviso, al recuperar el foco y al reconectar | `src/components/dungeons/use-player-dungeon-live.ts` |
| **Pantalla**: plano, panel de salas, pestañas de pisos, pantalla completa, lista | `src/components/dungeons/player-*.tsx`, `fullscreen-button.tsx`, `use-fullscreen.ts`, `use-element-size.ts` |
| **Menú**: «Mazmorras» para jugadores solo si `list_player_dungeons` no está vacía | `src/components/shell/` |
| **Textos** | `src/i18n/es.ts` (`dungeons.player`) |
| **Datos de prueba** | `supabase/seed.sql` (final: «Mazmorras, etapa 3») |
| **Pruebas** | Vitest junto al código; pgTAP `supabase/tests/dungeon_player_view.test.sql`; e2e `e2e/dungeons-player.spec.ts` (más los ajustes en `dungeons*.spec.ts` y `canary.spec.ts`) |

## Cómo se ve por dentro

- Los jugadores **nunca leen las tablas de mazmorras** (siguen siendo solo del GM). Las dos funciones comprueban quién llama
  (alguien con participación **activa** en esa partida, o el GM del mundo para la vista previa; el resto, error `42501` sin
  decir nada más) y devuelven un JSON ya recortado. Una mazmorra que no existe, que es de otro mundo o que no tiene nada
  visible responde `null` **igual en los tres casos**, para que nadie pueda sondear; la página responde 404.
- La función SQL **reproduce `visibleGrid`** (`src/lib/dungeons/fog.ts`) y el pgTAP usa los mismos casos que `fog.test.ts`.
- El servidor elige **una sola partida** (la decide siempre él, nunca el cliente), comprueba con zod la forma de lo que
  vuelve y que sea de la mazmorra y la partida pedidas; un error de lectura **no se disfraza** de «no hay nada».
- **Tiempo real**: cada cambio del GM crea un `dungeon_events` (sin datos, solo qué mazmorra cambió); el navegador del
  jugador, ante el aviso, vuelve a pedir la vista. Si el pedido falla, **se conserva lo que se veía** y la pantalla avisa
  «Sin conexión, mostrando lo último que se vio».
- Los textos del GM (nombres, texto para leer en voz alta, etiquetas) se dibujan **solo como texto**, nunca como HTML.

## Decisiones

Cada una dice **qué cuesta si estaba mal**. Las que cambian el significado de algo también están en
[QUESTIONS](../QUESTIONS.md) (sección Z, Z-47 en adelante).

- **Una sola puerta, dos funciones `security definer`, en vez de abrir lecturas por RLS a los jugadores.** Con RLS habría que
  vigilar columna por columna (notas, descripciones) y una política mal escrita filtraría el secreto. Con las funciones, lo
  que no se devuelve no puede llegar. *Cuesta:* la lógica de «visible» vive duplicada (TypeScript y SQL), y por eso los dos
  tienen los mismos casos de prueba.
- **Una niebla por partida, no por jugador.** Es lo que ya guardan 2a y 2b y lo que pide una mesa con una pantalla común.
  *Cuesta:* no se puede mostrar algo a un solo jugador sin otra partida.
- **Una sala revelada y tapada en parte manda su rectángulo, su nombre y su texto completos.** Mandar el recorte exacto
  complicaría el panel por poco. *Cuesta:* si el GM tapa justo la casilla con la que se «ve» el nombre de la sala, el nombre
  sigue en el panel mientras haya otra casilla visible.
- **Un pin «Visible para jugadores» en una casilla visible llega con su etiqueta y su cantidad**; las notas y el destino
  no llegan nunca. *Cuesta:* el GM tiene que pensar la etiqueta como texto que leen los jugadores.
- **Los pines con enlace a una página oculta no mandan el destino**, ni siquiera como «???» (como el jugador no puede abrir
  el enlace, no hace falta enmascararlo). *Cuesta:* nada que se vea; si algún día los pines se vuelven clicables hay que
  volver a pensarlo.
- **Pantalla completa con la API del navegador sobre el contenedor**, sin cambiar la dirección. *Cuesta:* no hay forma de
  abrir «en pantalla completa» desde un enlace (el navegador exige un toque); hay que tocar el botón una vez.
- **El piso (`position`) viaja como texto** («a0», «a1»…), igual que en la tabla. El primer parseo lo pedía como número y
  rechazaba toda respuesta real (corregido en esta misma etapa con un commit aparte).
- **Se dejó el seed así:** la mazmorra del canario ya no tiene **nada revelado** (antes tenía una sala revelada y el grupo), para que
  siga siendo invisible para los jugadores y su 404 siga siendo una prueba; la «Cripta de prueba» es la que ven los jugadores
  y lleva textos `CANARIO-mazmorra…` en todo lo que no se les entrega. *Cuesta:* el canario ya no prueba «sala revelada con
  una vecina oculta»; eso lo cubre el pgTAP, que arma sus propios datos.

## Qué probar a mano

1. Con el GM y con una cuenta de jugador en **dos navegadores** (o una ventana privada): el GM revela una sala y el jugador
   la ve aparecer **sin recargar**. El GM la vuelve a ocultar y desaparece.
2. El GM pinta con **Mostrar** una zona suelta y con **Tapar** un rincón de una sala revelada; mueve una ficha y el jugador la
   ve moverse; la lleva a una casilla que no se ve y la ficha desaparece de la pantalla del jugador.
3. **Pantalla completa** en una TV real o en otro navegador: botón, ajuste del plano, panel a un costado, salir con Esc.
   (Los e2e la prueban en el Chromium de Playwright; **una TV o un iPhone no se probaron**.)
4. Cortar la red del jugador y volver: sale «Sin conexión…» y, al volver, se actualiza solo.
5. Una mazmorra con **varios pisos**: las pestañas solo traen los pisos donde hay algo visible (o una ficha); un piso sin nada no aparece.
6. Mirar el HTML o las respuestas de red del jugador (herramientas del navegador): nada de las notas del GM, ni de salas
   ocultas, ni descripciones.
7. Un jugador de **otra partida** (en el seed, Bruno jugando a Kael en «Arena») no ve «Mazmorras» ni nada.

## Menores diferidos (de los planes y de las revisiones)

**De la etapa 3 y su plan**

- Las pruebas de la UI son de las **vistas puras** (`renderToStaticMarkup`); no hay pruebas con un lector de pantalla ni en
  una TV.
- Con un piso muy grande en una pantalla chica, el plano se desplaza en vez de achicarse más (la casilla mínima gana).
- Los avisos de tiempo real salen **uno por fila cambiada**: un cambio grande del GM (por ejemplo «Revelar piso») hace varias
  lecturas seguidas; la pantalla las ordena (la última que se pidió es la que vale), pero no hay debounce.
- El teclado y el lector de pantalla no recorren el plano (como en el editor, Z-09); sí el panel y las pestañas.

**De la 2b** (`.superpowers/sdd/2b/progress.md`), que siguen abiertos

- M1: una carrera entre redimensionar un piso y una escritura de niebla (falta un `for share`).
- M2: `after_resize` es `security definer` sin necesidad.
- M3: una ficha es de una participación en **toda** la partida; poner una en otra mazmorra la borra de la anterior, y el
  panel no dice en cuál estaba.
- M4: **redimensionar un piso borra su niebla pintada de todas las partidas** y el editor no avisa (ahora también afecta lo
  que ven los jugadores).
- Falta una prueba de que las funciones de disparador no tienen `EXECUTE` para quien no corresponde.
- `getPlaythroughRoster` es solo para la página del GM: si se llama desde otro lado hay que comprobar antes que quien mira
  es el GM.

## Lo que queda para más adelante

- Una niebla **por jugador** (hoy hace falta otra partida).
- Que el jugador pueda **tocar** una sala o un pin para ver más (hoy es solo lectura).
- Mostrar a los jugadores un **fondo** o la **escala** (no existen en la etapa 1).
- Teclado y lector de pantalla en el plano (Z-09).
- Probar la pantalla completa en una TV real y en iOS.

## Cómo seguir

Las decisiones de esta etapa están en [QUESTIONS](../QUESTIONS.md) (Z-47 a Z-51). La estructura de archivos, en
[STRUCTURE](../STRUCTURE.md) §3.1; la base, en [DATA_MODEL](../DATA_MODEL.md) §3.9f; los permisos, en
[PERMISSIONS](../PERMISSIONS.md) §3.10; la pantalla, en [DESIGN](../DESIGN.md) §3.2j.

# Guía F11d — Misiones y diario de misiones

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Cuarta y última parte de la F11 (SPECS QST-01 a QST-06). La spec y el plan están en
> `docs/superpowers/specs/2026-12-15-f11d-misiones-design.md` y `docs/superpowers/plans/2026-12-15-f11d-misiones.md`.

## Qué es (y qué no es)

Una **misión** es algo que los jugadores pueden hacer en una campaña: «Escoltar a la Capitana Vesna». Vos armás la
**biblioteca** de misiones de cada campaña y después decidís, **partida por partida**, en qué estado está cada una:

- **Oculta:** los jugadores no saben que existe. Es el estado de toda misión nueva.
- **Disponible, En curso, Completada, Fallida:** el jugador la ve en su diario con ese estado.
- **Descartada:** la sacás de la partida y el jugador deja de verla.

Lo que ve un jugador está en **«Misiones»** (el menú de la izquierda): su **diario de misiones**, con las misiones reveladas
de **todas** sus partidas, agrupadas por partida.

Lo que **todavía no** hay: **«Crear página»** desde una misión. Por ahora solo se puede **elegir una página que ya existe**.
Tampoco se revelan solas las páginas: la página de una misión sigue oculta hasta que la reveles vos.

## Cómo funciona (en tres ideas)

1. **Sin estado = oculta.** Una misión nueva no se muestra en ninguna partida. Al cambiarle el estado en una partida,
   empieza a verse **solo en esa**. Si la pasás a «Oculta» o «Descartada», el jugador deja de recibirla al instante.
2. **Los enlaces son una ayuda para vos.** Podés unir dos misiones con «Requiere» o «Desbloquea». Al jugador le llegan
   **solo si las dos misiones están reveladas en esa partida** (si no, se enteraría de que existe la otra).
3. **Las fechas sugeridas son solo para vos.** Los jugadores nunca las reciben.

## Cómo se usa (GM)

Entrá a **«Misiones»**. Arriba elegís la **campaña** y hay dos vistas:

### Biblioteca

- **«Nueva misión»:** título, página (la buscás entre las del mundo), requisitos, recompensas, fechas sugeridas (si el
  mundo tiene calendario) y expansión. Guardala y recién ahí podés agregar **enlaces**.
- Con las flechas la subís o bajás; con el lápiz la editás; con el tacho la borrás (se borran también sus enlaces y su
  estado en todas las partidas).

### Tablero

Elegí la **partida** y cambiás el estado de cada misión con el selector. Al pasar a **«En curso»** o **«Completada»** se
abre una propuesta de **evento para la línea de tiempo** de esa partida:

- **«Guardar el evento»** (o **«Actualizar el evento»** si ya había uno) y se cambia el estado.
- **«Saltear»** cambia el estado sin evento. Si no hay línea de tiempo con calendario, te lo avisa y podés cambiar el
  estado sin evento.
- El evento **nace oculto** como cualquier otro: para que lo vean los jugadores, elegí «Como la línea» en el formulario
  o revelalo después.
- Si el evento ya estaba guardado y falla el cambio de estado, volvé a intentar: **no se duplica**.

### Eventos predeterminados

El botón **«Eventos predeterminados»** (en el tablero y en la **Línea de tiempo**, solo para el GM) lista las misiones
**pendientes** de la partida (las que todavía no se completaron, fallaron ni descartaron). **«Lanzar»** pasa una oculta a
«Disponible» y una disponible a «En curso» (esta última propone el evento).

## Qué ven los jugadores

Su diario: las misiones **reveladas** de **sus** partidas, con estado, requisitos, recompensas y la página si la ven. Si la
página no se ve, aparece **«???»** y desde ahí pueden **«Solicitar información»** (le llega a tu bandeja con «Desde una
misión: …»). Nunca reciben: misiones ocultas o descartadas, de otras partidas, de una campaña o partida en la papelera,
fechas sugeridas, ni el título ni el id de una página que no ven. «Ver como…» sigue al jugador entero (las dos partidas de
Ana, no una sola) y ahí solo se mira.

## Qué probar

> **Estado (2026-12-15):** las pruebas automáticas pasan en la compu (base de datos, unitarias, build y los recorridos de
> navegador de misiones, partidas, línea de tiempo, calendario y canario). Falta tu prueba a mano.

### En tu compu, con el mundo de prueba

Cuentas: **GM** (`gm@wiki.local`), **Ana** (`ana@wiki.local`, jugá «Lyra · Los Lobos») y **Bruno** (`bruno@wiki.local`).
Usá una ventana privada para cada jugador. Con `pnpm db:reset` (**borra la base local**) el mundo de prueba trae tres
misiones en «La guerra del norte»: **«Escoltar a la Capitana Vesna»** (en curso en Los Lobos, con una página oculta),
**«Cartas para el norte»** (disponible solo en «Solo de Ana») y una oculta que se llama **«CANARIO-9d4f2a6e-mision»**. Ese
nombre raro es la marca que usa la prueba automática para ver si se filtra: ni Ana ni Bruno tienen que verlo nunca.

1. Como GM, «Misiones»: ves las tres en la biblioteca. En el tablero con «Los Lobos» solo «Escoltar…» tiene estado; con «Solo de Ana»,
   «Cartas…».
2. Como Ana: «Misiones» muestra dos grupos, «Los Lobos» (con «Escoltar…» y su página como «???») y «Solo de Ana» (con
   «Cartas…»). La oculta no está en ningún lado, y el enlace entre las dos no aparece.
3. Como Bruno: solo «Escoltar…» (juega Los Lobos). Nada de «Cartas…» ni de la oculta.
4. Como Ana, en «Escoltar…» tocá **«Solicitar información»** (elegí con qué personaje jugás arriba si te lo pide) y mandá un
   motivo. Como GM la ves en «Solicitudes» con «Desde una misión».
5. Como GM, en el tablero pasá «Cartas…» de «Solo de Ana» a **«Completada»**: propone un evento. Poné una fecha, «Como la
   línea» y **«Guardar el evento»**. Ana lo ve en la línea de tiempo y en su diario. Cambiá el estado de nuevo y fijate que
   el evento no se duplica.
6. Pasala a «Oculta»: Ana deja de verla al recargar.
7. Probá **«Eventos predeterminados»** y **«Lanzar»**.
8. Como GM, «Ver como…» «Lyra · Los Lobos»: ves los **dos** grupos de Ana.
9. Borrá lo que creaste.

### En el celular (375 px)

10. Como jugador, el diario se lee sin moverse para los costados.
11. Como GM, el tablero, el selector de estado y la propuesta del evento se usan con el dedo.

### En la web real, con tus datos

Primero tiene que estar mergeado el PR y aplicada la migración en la nube (con respaldo y `--dry-run` antes). Los datos de
prueba **no existen en la nube**: usá tu mundo. Con dos cuentas (la tuya de GM y una de jugador):

1. Creá dos o tres misiones en una campaña real, enlazá una con otra («Requiere») y elegí la página de una de ellas
   entre las que ya tenés (**«Crear página» desde la misión todavía no existe**).
2. Revelá una misión (pasala a «Disponible») en **una sola** partida y confirmá que solo la ven los jugadores de esa partida.
3. Con un jugador que juegue **dos** partidas, chequeá que ve las misiones de las dos, agrupadas.
4. Dejá la página de la misión oculta y, como jugador, pedí información desde el «???».
5. Completá una misión proponiendo el evento y mirá cómo queda en la línea de tiempo de esa partida.
6. Chequeá que el jugador **no** ve las misiones ocultas ni las fechas sugeridas.

## Límites y cosas que pueden llamar la atención

- Hasta **200 misiones** y **400 enlaces** por campaña.
- La página de una misión **no se revela sola**: si querés que el jugador la lea, revelala vos.
- El evento propuesto **nace oculto**: hay que elegir «Como la línea» o revelarlo.
- Si el mundo no tiene calendario, no se pueden poner fechas sugeridas, y sin línea de tiempo con calendario no hay
  dónde proponer el evento (podés cambiar el estado igual).
- Con «Ver como…» el tablero no se muestra: solo se mira el diario del jugador.
- Si una partida o campaña va a la papelera, sus misiones dejan de verse para los jugadores.

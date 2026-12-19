# Guía F9b — Niebla de guerra (tapar el mapa y revelarlo en vivo)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F9, segunda mitad): que el GM tape un mapa con una **niebla** para la partida en curso y la vaya
> revelando mientras el grupo explora, y que los jugadores de **esa** partida vean cómo se abre **en tiempo real**, sin recibir
> nunca la niebla de otra partida. La spec y el plan están en `docs/superpowers/specs/2026-11-12-f9b-niebla-de-guerra-design.md`
> y `docs/superpowers/plans/2026-11-12-f9b-niebla-de-guerra.md`. Con esto se cierra la F9 (la primera mitad es la
> [guía F9a](F9a-editor-imagenes.md)).

## Qué es (y qué no es)

La niebla es una **capa negra** que se dibuja encima del mapa. Donde está «oculta» el jugador ve negro; donde está «revelada»
ve el mapa. Hay **una niebla por mapa y por partida**: cada grupo explora zonas distintas, así que lo que revelás a *Los Lobos*
no se les revela a *Arena*.

Es **solo visual** (decisión S-05, riesgo aceptado F-12 de PERMISSIONS): la niebla se dibuja en el navegador. Quien sepa abrir
las herramientas del navegador (DevTools) podría sacarla de en medio, y los pines tapados siguen viajando al navegador (solo
dejan de dibujarse). Sirve para jugar, no es una caja fuerte. Lo que sí está blindado es que **un jugador nunca recibe la
máscara de otra partida** (lo vigila la base de datos y lo prueba el canario).

## Qué hay

| Qué | Dónde |
|---|---|
| **Piezas puras** — la máscara (crear, empaquetar a base64, pincel, rectángulo, elipse, llenar, consultar una celda, pines visibles, pasar a imagen), historial de deshacer, esquema Zod de la acción, elección de la partida | `src/lib/fog/mask.ts`, `history.ts`, `schema.ts`, `choose.ts` |
| **Tablas `map_fog` y `map_fog_events`**, políticas, disparadores (reglas de medidas, avisos, borrar la niebla si cambia el tamaño del mapa) | `supabase/migrations/20261121120000_map_fog.sql` |
| **Consulta** — qué niebla ve quien mira un mapa | `src/server/queries/map-fog.ts` (`getFogForViewer`); `loadMapEmbed` (bloque «Mapa») devuelve también la niebla |
| **Acciones** — activar, guardar, desactivar y volver a pedir | `src/server/actions/map-fog.ts` (`enableFog`, `saveFog`, `disableFog`, `fetchFog`) |
| **Capa del visor** (Leaflet), estado puro y aviso en vivo | `src/components/maps/fog-layer.tsx`, `fog-state.ts`, `use-fog-live.ts` |
| **Modo «Niebla» del GM** — pintor, herramientas, panel, editor y sincronía | `src/components/maps/fog-painter.tsx`, `fog-tools.ts`, `fog-panel.tsx`, `use-fog-editor.ts`, `fog-sync.ts`, `use-media-query.ts`; integración en `map-canvas.tsx`, `map-screen.tsx`, `map-embed.tsx` y `map-canvas.css` |
| **Textos** | `src/i18n/es.ts` (sección `maps.fog`) |
| **Semilla, e2e y pgTAP** (con el canario) | `supabase/seed.sql` (bloque F9b), `e2e/fog.spec.ts`, `supabase/tests/map_fog.test.sql` |

## Cómo funciona

### La máscara: una grilla de bits

En vez de guardar «formas reveladas» o una imagen en Storage, la niebla es una **grilla de bits de baja resolución**: el mapa
se divide en celdas y cada celda es **1 bit** (`1` = revelada, `0` = oculta).

- El lado mayor de la grilla tiene **como máximo 512 celdas**. Cada celda mide `cell = ceil(max(ancho, alto) / 512)` píxeles
  de la imagen del mapa. Ejemplo: un mapa de 1 000 × 700 px tiene celdas de 2 px y una grilla de 500 × 350.
- Una grilla de 512 × 512 pesa 32 KB; guardada como texto **base64** (una forma de escribir bytes con letras y números), unos
  44 KB. Ese tope **no depende de cuántos trazos hagas**: pintar mil veces pesa igual que pintar una.
- Va en una columna de texto de la base (`map_fog.mask`): no usa Storage, así que no deja archivos huérfanos, y se guarda entera
  en una sola escritura.
- Costo: la **precisión es de una celda** (unos 16 px en un mapa de 8 000 px). Es un recurso de ambiente, no de precisión. El
  borde se ve suave porque la grilla se estira con suavizado.

### La base de datos

- **`map_fog`** (clave: mapa + partida): la grilla (`cols`, `rows`, `cell`) y la máscara. Solo el GM escribe. Leen el GM y quien
  juega **en esa partida**, y solo si ve el mapa. La base vigila que la longitud de la máscara sea exacta, que sea base64 y que
  la grilla corresponda al tamaño del mapa.
- **`map_fog_events`** (avisos): una fila **sin datos** («la niebla de este mapa y esta partida cambió») que crea un disparador
  en cada alta, cambio o baja de `map_fog`. **Nunca lleva la máscara.** Se borran solos a la hora.
- Si **cambia el ancho o el alto** de la imagen del mapa, se **borra su niebla** (de todas las partidas): la grilla ya no
  corresponde. El GM la activa de nuevo. (Un «Aplicar» del editor de la F9a no cambia las medidas, así que no la borra.)

### Tiempo real

Funciona igual que el registro de dados (F5): los jugadores se suscriben a los **avisos** de `map_fog_events` con
`postgres_changes` (Supabase Realtime, que ya filtra por RLS: a un jugador de otra partida no le llega ni el aviso). Cuando
llega un aviso, el navegador **vuelve a pedir la niebla** al servidor, que le responde solo con lo que esa persona puede ver.
Como red de seguridad, también la vuelve a pedir **al recuperar el foco de la pestaña** y **al reconectarse** el canal. Si la
reconsulta falla, se **conserva la máscara que ya se veía** (un error no deja el mapa entero a la vista).

### Qué partida ve cada quien

- **GM:** la **partida en curso** de la barra superior. Si no hay ninguna, el panel de niebla lo dice y no hay herramientas.
- **GM con «Ver como…»:** la niebla de la partida de esa participación, **opaca y sin herramientas** (y el botón «Niebla»
  desaparece).
- **Jugador con una participación activa («Jugando como»):** **solo la niebla de esa partida**. Si esa partida no tiene niebla
  en ese mapa, ve el mapa entero; **nunca** se le muestra la de otra partida.
- **Jugador sin participación activa:** la única niebla que tenga en ese mapa o, si hay varias, la más reciente.
- El bloque «Mapa» de una página dibuja la niebla de quien mira, igual que el visor.

### Cómo se dibuja

- Una **capa propia de Leaflet** (la librería de mapas) por encima de los pines, en su propio plano (`pane`) con `z-index`
  **640**: por encima de los pines (600) y por **debajo** de los tooltips y popups (650 y 700), así la etiqueta de un pin visible
  no queda tapada. Deja pasar los clics.
- Es un `<canvas>` del tamaño de la grilla, negro donde la celda está oculta, estirado sobre la imagen con suavizado y un
  desenfoque leve (1 px).
- **Pines tapados:** para los jugadores, un pin cuyo centro cae en una celda oculta **no se dibuja** (se filtra en el navegador
  con la misma máscara). El GM los ve todos; con «Ver como jugador» los ve como los ve el jugador.

### El modo «Niebla» del GM (solo escritorio)

- Botón **«Niebla»** junto a «Editar» (se vuelve «Listo» mientras está activo). Aparece para el GM en **pantallas de 768 px o
  más** (desde `md`): por debajo no hay botón. Tampoco aparece con «Ver como…».
- Mientras está activo, el mapa **no se arrastra**: el puntero pinta (la rueda sigue acercando y alejando).
- **Herramientas:** pincel, rectángulo y elipse, cada uno **para revelar o para ocultar**; **tamaño del pincel** (de una celda
  hasta un quinto del lado mayor; por defecto el 3 %); **«Revelar todo»**, **«Ocultar todo»**, **«Deshacer»**, interruptor
  **«Ver como jugador»** y **«Desactivar niebla»** (pide confirmar).
- **Deshacer:** instantáneas de la máscara en memoria, **hasta 20** por sesión de edición (solo hacia atrás: no hay rehacer).
- **Guardado:** cada trazo se ve al instante; se guarda **400 ms después del último trazo** (así se juntan varios). Gana la
  **última escritura** (hay un solo GM por mundo).
- **Aspecto:** los jugadores ven **negro opaco**; el GM la ve **atenuada** (alfa ≈ 0,55) para saber qué hay debajo.

## Cómo se usa (paso a paso, para el GM)

1. Elegí la **partida en curso** en la barra superior (la niebla es de esa partida).
2. Abrí un mapa en escritorio y pulsá **«Niebla»**. Se abre el panel «Herramientas de la niebla».
3. Pulsá **«Activar niebla»**: todo el mapa queda oculto para los jugadores de esa partida (vos lo ves atenuado).
4. Elegí **pincel para revelar** (o rectángulo o elipse) y arrastrá sobre el mapa: la zona se abre. Los jugadores la ven abrirse
   sin recargar.
5. Si te pasaste, **«Deshacer»** (hasta 20 pasos), o usá la herramienta **para ocultar**. Con **«Revelar todo»** u **«Ocultar
   todo»** abrís o cerrás todo de un golpe.
6. Para comprobar lo que ve el grupo, prendé **«Ver como jugador»**: la niebla se pone opaca y los pines tapados desaparecen.
7. Pulsá **«Listo»** para volver a mover el mapa. La niebla queda guardada.
8. Para quitarla del todo, **«Desactivar niebla»**: el mapa vuelve a verse entero para esa partida y se pierde lo revelado.

## Límites

- **Solo visual** (S-05): se puede quitar con DevTools; los pines tapados no se dibujan pero su posición llega al navegador.
- **Precisión de una celda** (≈ 16 px en un mapa de 8 000 px).
- **Solo escritorio** para editar (por debajo de 768 px de ancho no hay botón). Los jugadores la ven bien en el móvil.
- **No se revela sola** cuando movés fichas o personajes en el mapa: la revelás vos.
- **Una partida por vez:** no se revela a varias partidas a la vez ni se copia la niebla de una partida a otra.
- **Un solo GM** edita a la vez (última escritura gana).
- **Cambiar el tamaño de la imagen del mapa borra la niebla** (hay que activarla de nuevo).
- **Cerrar la pestaña dentro de los 400 ms** posteriores al último trazo puede perder ese último trazo.

## Qué probar a mano en Vercel y en el móvil

> Estado: el e2e de la niebla (`e2e/fog.spec.ts`, 5 pruebas) **no se pudo correr en local** y pasó por primera vez en el CI del
> PR 55 (en verde). Lo que **no está verificado en un navegador real** es lo visual y lo fino: cómo se ve, la fluidez del
> pincel y el comportamiento en un móvil de verdad. Esta lista es para hacerlo con calma. Usá un mundo con una partida en curso
> (por ejemplo *Los Lobos*) y un mapa con 2 o 3 pines, y las cuentas de siempre (GM, Ana y Bruno).

### Como GM, en escritorio

1. **Activar:** abrí el mapa, pulsá **«Niebla»** y luego **«Activar niebla»**. Debe decir «Niebla activada para <partida>» y el
   mapa verse **oscurecido** (atenuado, se adivina lo que hay debajo). El botón «Niebla» pasa a «Listo».
2. **Pintar:** con **«Pincel para revelar»**, arrastrá sobre una zona: se abre mientras arrastrás, con el borde suave. El mapa
   **no se mueve** al arrastrar; la rueda sí acerca y aleja.
3. **Tamaño del pincel:** probá el deslizador (de chico a grande); el chico no debe quedar sin efecto.
4. **Formas:** probá **rectángulo** y **elipse** (para revelar y para ocultar) arrastrando de una esquina a la otra.
5. **Ocultar:** con **«Pincel para ocultar»** volvé a tapar un pedazo.
6. **Deshacer:** pulsá **«Deshacer»** después de un trazo: vuelve al estado anterior. Está apagado si no hay nada que deshacer.
   Tras **recargar** vuelve a estar apagado (el historial de deshacer vive solo en memoria, en esa sesión de edición).
7. **Revelar todo / Ocultar todo:** abre o cierra todo el mapa de una vez (y se puede deshacer).
8. **Ver como jugador:** el interruptor pone la niebla **opaca** y los pines tapados **desaparecen**; al apagarlo vuelve la vista
   de GM.
9. **Guardado:** pintá, esperá un segundo y **recargá**: la niebla sigue como la dejaste.
10. **Desactivar:** pulsá **«Desactivar niebla»**, confirmá: el mapa vuelve a verse entero.
11. **Sin partida en curso:** en la barra superior dejá «sin partida»: el botón «Niebla» muestra solo un mensaje («No hay una
    partida en curso…») y **ninguna herramienta**. Volvé a elegir tu partida al terminar.
12. **Debajo de `md`:** achicá la ventana por debajo de 768 px (o abrí desde el móvil como GM): **no hay botón «Niebla»**.
13. **«Ver como…»:** con «Ver como» una participación, no hay botón; ves la niebla de esa partida, opaca.

### Como jugador (Ana), sobre todo en el móvil

14. **Ver la niebla:** con la partida del GM activada, abrí el mapa en el móvil: ves **negro total** donde está oculto y el mapa
    donde el GM reveló. El **pin tapado no aparece**; el pin en la zona revelada sí.
15. **En vivo, sin recargar:** dejá el mapa abierto en el móvil y pedile al GM que revele una zona con el pincel: debe **abrirse
    sola**, sin recargar, en un par de segundos. Probá también con «Revelar todo» y «Ocultar todo». Si la pestaña estuvo en
    segundo plano, al volver debe ponerse al día.
16. **Sin herramientas:** Ana no ve el botón «Niebla» ni ningún control.
17. **Bloque «Mapa» en una página:** en una página con un bloque «Mapa» (revelada a la partida), Ana ve la misma niebla dentro
    del bloque y también se abre en vivo.
18. **Volver a un mapa tras ir a otra página:** abrí el mapa, navegá a otra página con un enlace (por ejemplo desde un pin) y
    volvé atrás **sin recargar**: la niebla sigue dibujada y los cambios del GM siguen llegando.
19. **Partidas aisladas:** Ana (*Los Lobos*) solo ve la niebla de *Los Lobos*; Bruno jugando en *Arena* ve la de *Arena* y
    nunca la de *Los Lobos*. Si cambiás la participación activa de un jugador a otra partida sin niebla en ese mapa, ve el mapa
    entero (no la de la otra partida).
20. **Si el GM desactiva la niebla:** los jugadores ven el mapa entero sin recargar.

### Rendimiento y casos raros (marcar como **no verificado en navegador real**)

21. **Pincel en un mapa grande (8 000 px):** pintá trazos largos y rápidos. Cada movimiento vuelve a generar la imagen de la
    niebla (≤ 512 × 512), así que **no está medido** si se siente fluido en un portátil flojo; anotá si hay tirones.
22. **Móvil de gama baja (Android):** abrí un mapa con niebla y mirá si hace zoom y se desplaza con fluidez.
23. **Cambiar el tamaño de la imagen del mapa** (reemplazar la base por otra con otras medidas): la niebla se borra y el GM
    tiene que activarla de nuevo.
24. **Almacenamiento y auditoría:** cada guardado deja una versión en el historial con la máscara completa (hasta unos 88 KB
    por versión, sin retención automática). Mirá el uso de la base en Supabase si pintás mucho (el plan gratuito tiene 500 MB).

## Pruebas

- **Vitest** (`src/lib/fog`, `src/components/maps/fog-*`, `src/server/queries|actions/map-fog`): máscara (empaquetado ida y
  vuelta, pincel en los bordes, rectángulo y elipse recortados al mapa, llenar y vaciar, celda por píxel, pines en el borde),
  historial (tope de 20), esquema de la acción, elección de partida, acciones con mocks (no GM, 0 filas), sincronía del editor
  (que no revierta los trazos propios) y vistas puras del panel. Al cerrar la fase: 1 716 pruebas en verde.
- **pgTAP** (`supabase/tests/map_fog.test.sql`, 51 pruebas): lectura (jugador de la partida sí, de otra partida no, mapa oculto
  no, GM sí), escritura solo GM (`42501`, también con medidas malas), claves foráneas y cascadas, reglas de longitud, base64 y
  medidas, avisos (alta, cambio y baja, sin la máscara, y un jugador de otra partida no los lee) y el borrado al cambiar el
  tamaño del mapa. Al cerrar la fase: 1 943 pruebas en verde.
- **e2e** (`e2e/fog.spec.ts`, 5 pruebas): el GM activa y pinta, Ana la ve y la sigue en directo («Revelar todo», «Ocultar todo»
  y «Desactivar» sin recargar) y no ve el pin tapado; el bloque «Mapa» de una página; deshacer, también tras recargar; el
  **canario** (la niebla de *Arena* con `CANARIO-niebla-de-Arena` nunca llega a Ana, y sí a Bruno jugando como «Kael · Arena», como
  control; y el GM sin partida en curso ve solo un mensaje); y el patrón `Activity` (al volver a la pantalla del mapa, la
  niebla sigue y sigue llegando en directo).

## Decisiones y detalles que conviene recordar

- **El aviso lleva solo «algo cambió».** Se descartó el `broadcast` que decía STRUCTURE §5: la tabla de avisos ya estaba probada
  con el roll log, la RLS decide qué aviso le llega a cada quien y no depende de que el navegador del GM mande nada.
- **Capa a `z-index` 640, no 650** (como decía el diseño): así los tooltips (650) y popups (700) de Leaflet quedan por encima
  de la niebla.
- **El botón «Niebla» se muestra al GM salvo en «Ver como…»**, también sin partida en curso (para poder mostrar el mensaje).
- **Con partida activa, solo la suya:** para un jugador con participación activa, la niebla de otra partida nunca se elige, ni
  como respaldo.
- **Los avisos exponen el `map_id` de mapas ocultos** a los jugadores de esa partida (igual que `roll_events` expone la partida).
  Aceptado: es solo un id, sin nombre ni datos.
- **Pines:** su posición sigue viajando al navegador aunque no se dibujen (parte del riesgo aceptado S-05).
- **El detalle de la «celda del borde»:** un pin justo en el borde derecho o inferior del mapa se cuenta dentro de la última
  celda (no «fuera de la niebla»).
- **El canario en la semilla** (`supabase/seed.sql`): una niebla de *Arena* en el mapa visible cuya máscara empieza con el
  base64 de `CANARIO-niebla-de-Arena`; tiene 3 bits revelados (las celdas de los 3 pines del mapa) para que Bruno siga viendo
  sus pines en las pruebas de la F8b.

## Lo que queda para más adelante

- **Auditoría que guarda la máscara completa** en cada versión (≈ 44 KB × 2 por guardado, hasta unos 88 KB), **sin retención**
  (el peor caso son unos 90 MB cada 1 000 guardados). Idea: excluir la máscara de la auditoría o limitar cuántas versiones se
  guardan.
- **Último trazo perdido** si se cierra la pestaña dentro de los 400 ms posteriores (no hay un guardado al cerrar).
- **La niebla no se revela sola** por el movimiento de fichas o personajes.
- **Precisión de una celda** (≈ 16 px en 8 000 px); si hiciera falta más, habría que aumentar la grilla o dividirla por zonas.
- **Edición desde el móvil** (hoy solo se mira).
- **Revelar a varias partidas a la vez y copiar la niebla** de una partida a otra.
- **Archivos huérfanos y panel de uso** (heredado de la F8 y la F9a): esta fase no usa Storage, pero el problema de limpiar lo
  que queda al reemplazar imágenes sigue abierto.
- **Detalles menores diferidos** (de la revisión final): cada aviso hace que se vuelvan a pedir todas las filas de niebla del
  mapa (más transferencia que la necesaria), un pedido que llega fuera de orden puede descartarse, y la página del mapa no
  tiene `try/catch` propio en la lectura (la acción `fetchFog` sí).
- **QUESTIONS M-05 y M-06 siguen valiendo:** «Ver como…» todavía no cubre los pines y capas de los mapas (la niebla sí lo respeta).

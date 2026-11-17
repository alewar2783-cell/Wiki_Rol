# Mazmorras, etapa 1 — Editor del GM

Fecha: 2026-11-17. Estado: aprobado el diseño en el chat; falta revisar este documento.

Función nueva pedida por el usuario (no está en el ROADMAP original). Se hace en **tres etapas**, cada una con su spec,
plan y PR: **1) editor del GM** (este documento), **2) estado por partida** (salas visitadas, pines resueltos) y
**3) vista para jugadores** con revelado. Las etapas 2 y 3 no se diseñan acá.

## Objetivo

Que el GM dibuje **mazmorras vistas desde arriba** sobre una grilla de casillas: salas y pasillos rectangulares, puertas
entre salas pegadas, varios pisos unidos por escaleras y **pines** que dicen qué hay en cada sala. Al tocar una sala se
abre su **ficha** con sus datos, sus textos y la lista de lo que contiene. Un **generador** arma un piso al azar para
retocarlo. En esta etapa **solo el GM** ve y edita las mazmorras: a los jugadores no les llega ningún dato.

## Decisiones tomadas (con el usuario, 2026-11-17)

- **Dónde vive:** en la Wiki. Una sección **«Mazmorras»** en el menú del mundo (lista + una pantalla por mazmorra) y un
  bloque **«Mazmorra»** para incrustarla en una página.
- **Salas:** rectángulos de varias casillas (1×1, 2×3…), dibujados arrastrando. **Sin escala:** largo, ancho y alto de
  la sala se escriben a mano en su ficha.
- **Conexiones:** **puertas** en el borde entre dos salas pegadas (normal, con llave, secreta) y **pasillos**, que son
  salas de tipo «pasillo».
- **Pisos:** una mazmorra tiene uno o más pisos, cada uno con su grilla; un pin de **escalera** lleva a otro piso.
- **Pines:** enemigo, loot, trampa, acertijo, NPC, objeto, nota y escalera. Van en una casilla exacta o «en la sala»
  sin lugar fijo. Llevan etiqueta, cantidad, notas y un enlace opcional a una página de la wiki.
- **Ficha de sala (campos fijos):** nombre, tipo de sala, nivel de peligro, iluminación, largo, ancho, alto, texto para
  leer en voz alta, descripción y notas del GM. Los totales (enemigos, loot…) se calculan de sus pines.
- **Generador desde el principio**, con confirmación porque reemplaza el contenido del piso.
- **Uso:** herramienta del GM ahora; los jugadores la verán en la etapa 3.

## Decisiones técnicas (mías, a revisar)

- **Sin librerías nuevas:** la grilla es un `<svg>` propio dentro de un contenedor con desplazamiento; botones de
  acercar y alejar cambian el tamaño de la casilla (16 a 48 px). Tope **60×60** casillas por piso.
- **Solo GM por RLS, sin columnas de visibilidad:** las cinco tablas se leen y escriben únicamente si el mundo está en
  `my_gm_world_ids()`. La visibilidad en cadena (como en mapas) se agrega en la etapa 3, cuando haga falta.
- **Puerta = borde de una casilla:** se guarda como `(x, y, side)` con `side` `'n'` (borde de arriba de la casilla) o
  `'w'` (borde izquierdo). Así cada borde tiene una sola forma de escribirse.
- **Posición de un pin relativa a su sala** (`dx`, `dy` desde la esquina superior izquierda): mover la sala no obliga a
  tocar sus pines.
- **Pasillos pegados se ven unidos:** entre dos salas de tipo «pasillo» que se tocan no se dibuja pared ni hace falta
  puerta.
- **La base hace cumplir la geometría** aunque el navegador mande otra cosa: sala dentro de la grilla, salas sin
  superponerse (restricción de exclusión), puerta solo entre dos salas distintas, pin dentro de su sala.
- **Generador puro y con semilla:** una función sin base de datos ni azar global; la misma semilla da el mismo piso.
  El piso se reemplaza en **una sola operación atómica** en la base.
- **Borrado definitivo con confirmación** (mazmorra, piso, sala): no hay papelera de mazmorras.
- **Edición pensada para escritorio** (≥ `md`), como mapas; en pantallas chicas se ve y se abren las fichas.

## Modelo de datos

Todas las tablas llevan `world_id`, claves foráneas compuestas `(id, world_id)`, `created_at`/`updated_at` y auditoría
(`audit_row`), como el resto del proyecto.

**`dungeons`** — `id`, `world_id`, `name` (1–120), `description` (≤ 2000), `page_id` (opcional, a `pages`;
`on delete set null`).

**`dungeon_floors`** — `id`, `world_id`, `dungeon_id` (cascada), `name` (1–60), `position` (texto fraccionario,
`collate "C"`; orden de los pisos), `cols`, `rows` (1–60).

**`dungeon_rooms`** — `id`, `world_id`, `floor_id` (cascada), `x`, `y`, `w`, `h` (casillas; `w`, `h` ≥ 1), `name`
(≤ 80, puede ir vacío: se muestra «Sala»), `room_type` (`entrance`, `corridor`, `chamber`, `treasure`, `boss`, `rest`,
`other`; por defecto `chamber`), `danger` (`safe`, `low`, `medium`, `high`, `deadly`; por defecto `safe`), `light`
(`dark`, `dim`, `lit`; por defecto `dim`), `length_text`, `width_text`, `height_text` (≤ 20 cada uno, texto libre como
«6 m»), `read_aloud`, `description`, `gm_notes` (≤ 4000 cada uno).

**`dungeon_doors`** — `id`, `world_id`, `floor_id` (cascada), `x`, `y`, `side` (`n` | `w`), `kind` (`normal`, `locked`,
`secret`); única por `(floor_id, x, y, side)`.

**`dungeon_pins`** — `id`, `world_id`, `room_id` (cascada), `dx`, `dy` (los dos o ninguno; dentro de la sala), `kind`
(`enemy`, `loot`, `trap`, `puzzle`, `npc`, `object`, `note`, `stairs`), `label` (≤ 80), `quantity` (1–999, por defecto
1), `notes` (≤ 2000), `target_page_id` (opcional, del mismo mundo; `on delete set null`), `target_floor_id` (opcional,
solo si `kind = 'stairs'`, de la misma mazmorra; `on delete set null`).

**Reglas en la base**

- Una sala cae entera dentro de la grilla de su piso; dos salas del mismo piso no se superponen.
- Achicar la grilla de un piso falla si deja salas afuera.
- Una puerta separa **dos salas distintas** (las casillas a cada lado del borde pertenecen a salas diferentes). Al
  mover, redimensionar o borrar una sala se borran las puertas del piso que dejaron de cumplirlo.
- Un pin con posición cae dentro de su sala; si la sala se achica, los pines que quedan afuera pasan a «sin lugar fijo».
- Límites: **20 pisos** por mazmorra, **200 salas** y **400 puertas** por piso, **40 pines** por sala.
- `replace_floor_content(p_floor_id, p_rooms jsonb, p_doors jsonb)`: borra salas, puertas y pines del piso e inserta
  lo nuevo en una transacción; solo el GM.

## Permisos

- **Lectura y escritura:** solo el GM del mundo, en las cinco tablas y en `replace_floor_content`. Un jugador o alguien
  de afuera no lee ninguna fila; la lista, la pantalla y el bloque responden como si no existiera (404 o «Mazmorra no
  disponible»).
- **Bloque `dungeon_embed`:** solo el GM lo inserta; se suma a la regla de la base que ya protege `audio`, `map_embed` e
  `image` (con sus mismas excepciones de copia y deshacer).
- **Enlace de un pin a una página:** el GM ve todas las páginas de su mundo, así que no hay enmascarado en esta etapa.
  Hace falta en la etapa 3.

## Pantallas

- **Menú del mundo:** entrada «Mazmorras», solo para el GM en esta etapa.
- **Lista** `/w/<mundo>/mazmorras`: tarjetas con nombre, cantidad de pisos y de salas; «Nueva mazmorra» (nombre y tamaño
  del primer piso).
- **Mazmorra** `/w/<mundo>/mazmorras/<id>?piso=<floorId>`:
  - **Barra de pisos:** pestañas con cada piso; agregar, renombrar, reordenar, cambiar tamaño y borrar piso.
  - **Grilla:** casillas vacías tenues; cada sala es un rectángulo con su nombre, coloreado por **nivel de peligro**
    (colores del tema) y con un ícono chico de su **tipo**; paredes en los bordes entre salas, puertas dibujadas sobre
    el borde (la secreta, punteada); pines como íconos en su casilla; una fila de íconos de **resumen** por sala
    (enemigos, loot, trampas… con su cantidad).
  - **Ficha de sala** (panel lateral al tocar una sala): los campos fijos, la lista de pines agrupada por tipo con
    totales, y el botón para abrir la página enlazada de cada pin (con la vista previa de menciones al pasar el ratón).
  - **Modo edición** (escritorio), con herramientas:
    - *Seleccionar*: tocar una sala abre su ficha; arrastrarla la mueve; la manija de su esquina la redimensiona.
    - *Sala*: arrastrar un rectángulo crea una sala; lo mismo con «pasillo» preseleccionado crea un pasillo.
    - *Puerta*: tocar el borde entre dos salas pone una puerta; tocar una puerta cambia su tipo o la borra.
    - *Pin*: tocar una casilla de una sala abre el formulario del pin (tipo, etiqueta, cantidad, notas, página o piso
      destino); en la ficha también se agregan pines «sin lugar fijo».
    - *Borrar*: tocar una sala, puerta o pin lo borra (la sala, con confirmación si tiene pines).
    Un movimiento que la base rechaza (superposición, fuera de la grilla) vuelve a su lugar con un aviso.
  - **Generar piso:** diálogo con cantidad de salas (3–30) y semilla (un número, con botón «al azar»); avisa que
    reemplaza el contenido del piso. Crea salas, pasillos que las unen y puertas donde un pasillo toca una sala.
  - **Ajustes de la mazmorra:** nombre, descripción, página asociada y borrar (pide escribir el nombre).
- **Bloque «Mazmorra»** (`{ dungeon_id }`; menú «/»): el GM elige una mazmorra; la página dibuja el primer piso en solo
  lectura (alto fijo) con el botón «Abrir mazmorra». Quien no puede verla lee «Mazmorra no disponible».

## Generador

`generateFloor({ cols, rows, roomCount, seed })` devuelve `{ rooms, doors }`:

1. Coloca hasta `roomCount` salas de 2×2 a 6×5 casillas en lugares al azar, dejando al menos una casilla libre entre
   ellas; si tras varios intentos no entra una sala, sigue con las que hay.
2. Ordena las salas por posición y une cada una con la siguiente con un camino en «L» de una casilla de ancho; las
   casillas libres del camino pasan a ser pasillo.
3. Agrupa las casillas de pasillo en rectángulos (salas de tipo `corridor`).
4. Pone una puerta normal en cada borde donde el camino pasa de una sala a un pasillo, o entre dos salas pegadas.
5. La primera sala es `entrance` y la última `boss`; el resto, `chamber`.

El resultado siempre cumple las reglas de la base (sin superposición, dentro de la grilla, puertas válidas).

## Textos nuevos

`src/i18n/es.ts`: sección `dungeons` (lista, pantalla, herramientas, ficha, tipos de sala, peligro, iluminación, tipos
de pin, tipos de puerta, generador, errores) y el nombre del bloque en el catálogo.

## Pruebas

- **Vitest:** geometría (superposición, sala dentro de la grilla, borde canónico de una puerta, validez de una puerta,
  qué paredes se dibujan, resumen de pines por sala), esquemas zod, generador (misma semilla = mismo piso; nunca
  produce superposición ni puertas inválidas con 200 semillas), acciones del servidor (con mocks), vistas puras.
- **pgTAP:** el GM lee y escribe; un jugador y alguien de afuera no leen ni escriben nada; cada regla de la base
  (superposición, fuera de la grilla, puerta inválida, limpieza de puertas al mover una sala, pin fuera de la sala,
  límites, achicar la grilla, `replace_floor_content`); un jugador no inserta el bloque `dungeon_embed`.
- **e2e:** el GM crea una mazmorra, dibuja dos salas pegadas, pone una puerta y un pin enlazado a una página, abre la
  ficha y ve el resumen, agrega un piso con una escalera, genera un piso con una semilla fija y lo ve poblado; Ana no ve
  la entrada «Mazmorras» y recibe 404 al abrir la dirección.
- **Canario:** el seed suma una mazmorra con textos «CANARIO-mazmorra…» en nombre de sala, notas y pin; Ana y Bruno nunca
  los reciben (red ni HTML).

## Documentación

ROADMAP (sección nueva «Mazmorras»), DATA_MODEL, PERMISSIONS, DESIGN, STRUCTURE, QUESTIONS (decisiones) y una guía
`docs/guias/mazmorras-1-editor.md` con qué probar a mano.

## Fuera de esta etapa

- Estado por partida (etapa 2) y vista para jugadores con revelado y visibilidad (etapa 3).
- Salas con forma libre (L, T), escala automática de medidas, niebla dibujada a mano, que los jugadores editen algo.
- Imagen de fondo bajo la grilla, exportar la mazmorra como imagen, copiar o duplicar mazmorras y pisos.
- Editar desde el móvil.

## Riesgos

- **Interacciones de arrastre en SVG** (crear, mover, redimensionar): es lo más delicado de probar; la geometría va en
  funciones puras con pruebas y el e2e cubre los gestos principales.
- **Restricción de exclusión para la superposición:** necesita la extensión `btree_gist`; si no se puede activar, se
  reemplaza por un disparador que bloquea la fila del piso y compara rectángulos.
- **El generador en grillas chicas:** puede colocar menos salas de las pedidas; se informa cuántas colocó.
- **Etapa 3:** agregar visibilidad después obliga a una migración sobre tablas con datos; se acepta a cambio de no
  cargar esta etapa con columnas que nadie usa todavía.
